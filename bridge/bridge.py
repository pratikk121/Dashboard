#!/usr/bin/env python3
"""
==============================================================================
DEVLOGIC SYSTEMS - WILDFIRE LORA USB SERIAL BRIDGE
Real Hardware Ingestion Path (Phase 3 Production)
==============================================================================

Architecture:
    ESP32 Sensor Node -> SX1278 LoRa -> ESP32 Gateway -> USB Serial
    -> Python Bridge (this script) -> HTTPS POST -> Next.js /api/telemetry -> Supabase

Responsibilities:
    1. Read framing-delimited LoRa packets from USB Serial UART (115200 baud).
    2. Extract and validate GATEWAY_PACKET JSON payloads.
    3. Authenticate with the Next.js API using a pre-shared gateway credential.
    4. Forward telemetry over HTTPS with bounded retry for transient network faults.
    5. Safely survive serial disconnects, network drops, and malformed frames.

Security:
    - NEVER touches Supabase directly.
    - NEVER possesses or transmits Supabase secret keys or service role tokens.
    - NEVER logs authentication tokens or raw secrets.
==============================================================================
"""

import sys
import os
import time
import json
import logging
import argparse
import re
import urllib.parse
import ipaddress
from typing import Optional, Tuple, Dict, Any

# Optional dotenv support for environment variable loading
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    import serial
except ImportError:
    serial = None

try:
    import requests
except ImportError:
    requests = None


# Configure structured logger
class SafeFormatter(logging.Formatter):
    """Custom formatter ensuring sensitive credentials are never leaked in logs."""
    def format(self, record: logging.LogRecord) -> str:
        msg = super().format(record)
        # Scrub Bearer tokens if inadvertently present in message
        if "Bearer " in msg:
            import re
            msg = re.sub(r"Bearer\s+[\w\.-]+", "Bearer [REDACTED]", msg)
        return msg


logger = logging.getLogger("WildfireBridge")
logger.setLevel(logging.INFO)
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(SafeFormatter("[%(asctime)s] [%(levelname)s] %(message)s", datefmt="%Y-%m-%d %H:%M:%S"))
logger.addHandler(handler)


def is_local_or_lan_host(host: str) -> bool:
    """Checks if a hostname/IP represents localhost or a private RFC 1918 LAN address."""
    h = host.strip().lower()
    if h in ("localhost", "127.0.0.1", "::1", "0.0.0.0") or h.endswith(".local"):
        return True
    try:
        ip = ipaddress.ip_address(h)
        return ip.is_private or ip.is_loopback
    except ValueError:
        return False


def validate_startup_config(port: str, api_url: str, api_key: str, expected_gateway_id: str) -> None:
    """
    Validates bridge configuration at startup to fail fast on missing, insecure, or placeholder parameters.
    """
    if not port or not str(port).strip():
        raise ValueError("Missing required configuration: SERIAL_PORT must be specified.")
    if not api_url or not str(api_url).strip():
        raise ValueError("Missing required configuration: TELEMETRY_API_URL must be specified.")
    
    clean_key = str(api_key or "").strip()
    if not clean_key or clean_key in ("replace_with_secure_gateway_token_here", "wfc-live-hw-token-alpha"):
        raise ValueError(
            "Missing or unconfigured GATEWAY_API_KEY. You must provide a configured pre-shared token."
        )
    
    if not expected_gateway_id or not str(expected_gateway_id).strip():
        raise ValueError("Missing required configuration: EXPECTED_GATEWAY_ID must be specified.")

    # URL Scheme Security: Remote endpoints must use HTTPS; HTTP is strictly for localhost/LAN
    parsed_url = urllib.parse.urlparse(api_url)
    scheme = parsed_url.scheme.lower()
    hostname = parsed_url.hostname or ""

    if scheme not in ("http", "https"):
        raise ValueError(f"Invalid URL scheme '{scheme}' in TELEMETRY_API_URL. Must be 'https://' (or 'http://' for localhost/LAN).")

    if scheme == "http" and not is_local_or_lan_host(hostname):
        raise ValueError(
            f"Insecure remote endpoint: '{api_url}'. Plain HTTP is only permitted for localhost or private LAN addresses (RFC 1918). "
            f"Remote production deployments must use HTTPS."
        )


FRAME_PREFIX = "GATEWAY_PACKET:"


def parse_gateway_line(raw_line: str) -> Optional[Dict[str, Any]]:
    """
    Parses a single line from the ESP32 Gateway USB Serial interface.
    
    Expected framing format:
        GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":123456,"rssi":-71,"snr":8.5,"payload":{...}}
    
    Returns:
        Parsed packet dictionary if valid, or None if line is not a valid gateway packet.
    """
    cleaned = raw_line.strip()
    if not cleaned:
        return None

    if not cleaned.startswith(FRAME_PREFIX):
        # Ignore debug, banner, or diagnostic lines (e.g. [INFO], [DEBUG])
        logger.debug(f"Non-telemetry serial line ignored: {cleaned[:80]}")
        return None

    json_str = cleaned[len(FRAME_PREFIX):].strip()
    if not json_str:
        logger.warning("Received empty GATEWAY_PACKET frame.")
        return None

    try:
        data = json.loads(json_str)
    except json.JSONDecodeError as err:
        logger.warning(f"Malformed JSON in GATEWAY_PACKET frame: {err} | Raw: {json_str[:120]}")
        return None

    if not isinstance(data, dict):
        logger.warning("Packet payload is not a JSON object.")
        return None

    # Validate top-level gateway fields
    if "gateway_id" not in data or not data["gateway_id"]:
        logger.warning("Packet missing required 'gateway_id'.")
        return None

    if "payload" not in data or not isinstance(data["payload"], dict):
        logger.warning("Packet missing required nested 'payload' dictionary.")
        return None

    payload = data["payload"]
    node_id = payload.get("node_id") or payload.get("nodeId")
    if not node_id:
        logger.warning("Nested payload missing required 'node_id'.")
        return None

    return data


def validate_packet(packet: Dict[str, Any], expected_gateway_id: Optional[str] = None) -> Tuple[bool, Optional[str]]:
    """
    Validates gateway packet consistency and physical sensor value boundaries.
    Enforces that NO required field is silently defaulted.
    """
    gw_id = str(packet.get("gateway_id", "")).strip()
    if not gw_id:
        return False, "Missing gateway_id in packet"
    if expected_gateway_id and gw_id != expected_gateway_id:
        return False, f"Gateway ID mismatch: received '{gw_id}', expected '{expected_gateway_id}'"

    # RSSI & SNR validation
    rssi = packet.get("rssi")
    if rssi is None or not isinstance(rssi, (int, float)) or isinstance(rssi, bool):
        return False, f"Missing or non-numeric metadata: rssi ({rssi})"
    if not (-150.0 <= float(rssi) <= 0.0):
        return False, f"LoRa RSSI {rssi} dBm out of reasonable radio range (-150 dBm to 0 dBm)"

    snr = packet.get("snr")
    if snr is None or not isinstance(snr, (int, float)) or isinstance(snr, bool):
        return False, f"Missing or non-numeric metadata: snr ({snr})"
    if not (-30.0 <= float(snr) <= 30.0):
        return False, f"LoRa SNR {snr} dB out of reasonable radio range (-30 dB to +30 dB)"

    payload = packet.get("payload")
    if not isinstance(payload, dict):
        return False, "Missing or invalid payload dictionary in packet"

    node_id = str(payload.get("node_id") or payload.get("nodeId") or "").strip()
    if not node_id:
        return False, "Missing node_id in payload"
    if not re.match(r"^[A-Za-z0-9_-]+$", node_id):
        return False, f"Invalid node_id format: '{node_id}'"

    # Temperature (Required)
    raw_temp = payload.get("temperature") if "temperature" in payload else payload.get("temp")
    if raw_temp is None or isinstance(raw_temp, bool) or not isinstance(raw_temp, (int, float)):
        return False, "Missing or non-numeric required field: temperature"
    temp = float(raw_temp)
    if temp < -50.0 or temp > 100.0:
        return False, f"Temperature {temp}C out of physical range (-50C to 100C)"

    # Humidity (Required)
    raw_hum = payload.get("humidity") if "humidity" in payload else payload.get("hum")
    if raw_hum is None or isinstance(raw_hum, bool) or not isinstance(raw_hum, (int, float)):
        return False, "Missing or non-numeric required field: humidity"
    hum = float(raw_hum)
    if hum < 0.0 or hum > 100.0:
        return False, f"Humidity {hum}% out of physical range (0% to 100%)"

    # Smoke ADC (Required 12-bit integer)
    raw_smoke = payload.get("smoke_adc") if "smoke_adc" in payload else payload.get("smokeAdc")
    if raw_smoke is None or isinstance(raw_smoke, bool) or not isinstance(raw_smoke, int):
        return False, "Missing or non-integer required field: smoke_adc"
    if raw_smoke < 0 or raw_smoke > 4095:
        return False, f"Smoke ADC {raw_smoke} out of 12-bit range (0 to 4095)"

    # Flame ADC (Required 12-bit integer)
    raw_flame = payload.get("flame_raw") if "flame_raw" in payload else payload.get("flameRaw")
    if raw_flame is None or isinstance(raw_flame, bool) or not isinstance(raw_flame, int):
        return False, "Missing or non-integer required field: flame_raw"
    if raw_flame < 0 or raw_flame > 4095:
        return False, f"Flame ADC {raw_flame} out of 12-bit range (0 to 4095)"

    # Packet sequence (Required non-negative integer)
    raw_seq = payload.get("sequence") if "sequence" in payload else payload.get("packetSequence")
    if raw_seq is None or isinstance(raw_seq, bool) or not isinstance(raw_seq, int):
        return False, "Missing or non-integer required field: sequence"
    if raw_seq < 0:
        return False, f"Packet sequence cannot be negative: {raw_seq}"

    return True, None


def post_telemetry(
    packet: Dict[str, Any],
    api_url: str,
    api_key: str,
    timeout: float = 10.0,
    max_retries: int = 3,
    backoff: float = 2.0
) -> Tuple[bool, int, str]:
    """
    Transmits an authenticated gateway telemetry packet to the Next.js API endpoint.
    
    Handles:
        - 201 Created: Normal successful ingestion
        - 200 OK: Idempotent duplicate packet accepted without duplicate row
        - 400 Bad Request: Permanent client/payload error (no retry)
        - 401 Unauthorized: Permanent authentication error (no retry)
        - 403 Forbidden: Permanent registration error (no retry)
        - 5xx / Network Timeout: Transient error (retried with exponential backoff)
    """
    if requests is None:
        raise RuntimeError("The 'requests' module is required. Install it using: pip install requests")

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
        "X-Gateway-ID": str(packet.get("gateway_id", "")),
    }

    payload_info = packet.get("payload", {})
    node_id = payload_info.get("node_id") or payload_info.get("nodeId")
    seq = payload_info.get("sequence") or payload_info.get("packetSequence")

    attempt = 0
    while attempt < max_retries:
        attempt += 1
        try:
            resp = requests.post(api_url, json=packet, headers=headers, timeout=timeout)
            status = resp.status_code

            # Success responses (201 Created or 200 OK idempotent duplicate)
            if status in (200, 201):
                msg = f"[HTTP] status={status} {'(Duplicate ACK)' if status == 200 else 'Created'} | node={node_id} seq={seq}"
                logger.info(msg)
                return True, status, resp.text

            # Permanent rejection responses (client error - do not retry)
            if status in (400, 401, 403, 404, 409, 422):
                logger.error(f"[HTTP] Permanent rejection [{status}]: {resp.text.strip()} | node={node_id} seq={seq}")
                return False, status, resp.text

            # Transient server error (HTTP 5xx)
            logger.warning(f"[HTTP] Transient server error [{status}] on attempt {attempt}/{max_retries}: {resp.text.strip()}")

        except requests.exceptions.Timeout:
            logger.warning(f"[HTTP] Request timed out on attempt {attempt}/{max_retries} connecting to {api_url}")
        except requests.exceptions.ConnectionError as conn_err:
            logger.warning(f"[HTTP] Network connection error on attempt {attempt}/{max_retries}: {conn_err}")
        except requests.exceptions.RequestException as req_err:
            logger.warning(f"[HTTP] Request exception on attempt {attempt}/{max_retries}: {req_err}")

        if attempt < max_retries:
            sleep_time = backoff * attempt
            logger.info(f"Retrying in {sleep_time:.1f}s...")
            time.sleep(sleep_time)

    logger.error(f"[HTTP] Failed to deliver packet for node={node_id} seq={seq} after {max_retries} attempts.")
    return False, 0, "Network delivery failed after retries"


def run_bridge(
    port: str,
    baud: int,
    api_url: str,
    api_key: str,
    expected_gateway_id: Optional[str] = None,
    timeout: float = 10.0,
    max_retries: int = 3,
    backoff: float = 2.0
) -> None:
    """
    Main supervisor loop reading USB Serial and dispatching packets to the Next.js API.
    Re-establishes serial connectivity upon USB disconnect.
    """
    # Enforce startup configuration validation (fail-fast on missing/insecure parameters)
    validate_startup_config(
        port=port,
        api_url=api_url,
        api_key=api_key,
        expected_gateway_id=expected_gateway_id or "GW-DEMO-01"
    )

    if serial is None:
        logger.error("pyserial is required to run the hardware serial bridge. Install with: pip install pyserial")
        sys.exit(1)

    logger.info("=" * 65)
    logger.info("Devlogic Systems - Wildfire LoRa Hardware Bridge Started")
    logger.info(f"Serial Port:           {port} @ {baud} baud")
    logger.info(f"Target API Endpoint:   {api_url}")
    logger.info(f"Expected Gateway ID:   {expected_gateway_id or '[Any Registered Gateway]'}")
    logger.info("=" * 65)

    while True:
        try:
            logger.info(f"Opening serial connection to {port}...")
            with serial.Serial(port, baud, timeout=2.0) as ser:
                logger.info(f"Serial connected: {port}. Awaiting GATEWAY_PACKET frames...")

                while True:
                    raw_bytes = ser.readline()
                    if not raw_bytes:
                        continue

                    try:
                        line = raw_bytes.decode("utf-8", errors="replace").strip()
                    except Exception:
                        continue

                    if not line:
                        continue

                    packet = parse_gateway_line(line)
                    if not packet:
                        continue

                    # Validate packet
                    is_valid, validation_err = validate_packet(packet, expected_gateway_id)
                    if not is_valid:
                        logger.warning(f"[REJECTED] Invalid packet: {validation_err}")
                        continue

                    payload = packet["payload"]
                    logger.info(
                        f"[RX] gw={packet.get('gateway_id')} node={payload.get('node_id')} "
                        f"seq={payload.get('sequence')} rssi={packet.get('rssi')}dBm snr={packet.get('snr')}dB "
                        f"temp={payload.get('temperature')}C hum={payload.get('humidity')}% "
                        f"smoke={payload.get('smoke_adc')} flame={payload.get('flame_raw')} "
                        f"alert={payload.get('flame_alert')}"
                    )

                    # Dispatch HTTP POST to Next.js API
                    post_telemetry(
                        packet=packet,
                        api_url=api_url,
                        api_key=api_key,
                        timeout=timeout,
                        max_retries=max_retries,
                        backoff=backoff
                    )

        except serial.SerialException as ser_err:
            logger.error(f"Serial port {port} unavailable: {ser_err}. Reconnecting in 5.0 seconds...")
            time.sleep(5.0)
        except KeyboardInterrupt:
            logger.info("Bridge terminated by operator (Ctrl+C). Clean shutdown.")
            break
        except Exception as ex:
            logger.error(f"Unexpected supervisor error: {ex}. Retrying in 3.0 seconds...")
            time.sleep(3.0)


def main():
    parser = argparse.ArgumentParser(
        description="Devlogic Systems - Wildfire LoRa USB Serial Bridge",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter
    )
    parser.add_argument(
        "--port",
        default=os.getenv("SERIAL_PORT", "COM3"),
        help="USB Serial Port (e.g. COM3, COM4 on Windows; /dev/ttyUSB0 on Linux)"
    )
    parser.add_argument(
        "--baud",
        type=int,
        default=int(os.getenv("SERIAL_BAUD", "115200")),
        help="Serial UART baud rate"
    )
    parser.add_argument(
        "--url",
        default=os.getenv("TELEMETRY_API_URL", "http://localhost:3000/api/telemetry"),
        help="Next.js telemetry API endpoint URL"
    )
    parser.add_argument(
        "--api-key",
        default=os.getenv("GATEWAY_API_KEY", ""),
        help="Pre-shared Gateway API Key"
    )
    parser.add_argument(
        "--expected-gw",
        default=os.getenv("EXPECTED_GATEWAY_ID", "GW-DEMO-01"),
        help="Expected hardware gateway ID"
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=float(os.getenv("HTTP_TIMEOUT_SECONDS", "10.0")),
        help="HTTP request timeout in seconds"
    )
    parser.add_argument(
        "--max-retries",
        type=int,
        default=int(os.getenv("MAX_RETRIES", "3")),
        help="Max retries for transient HTTP failures"
    )
    parser.add_argument(
        "--backoff",
        type=float,
        default=float(os.getenv("RETRY_BACKOFF_SECONDS", "2.0")),
        help="Exponential backoff factor in seconds"
    )

    args = parser.parse_args()

    try:
        validate_startup_config(
            port=args.port,
            api_url=args.url,
            api_key=args.api_key,
            expected_gateway_id=args.expected_gw
        )
    except ValueError as val_err:
        logger.error(f"[STARTUP FAILED] {val_err}")
        sys.exit(1)

    run_bridge(
        port=args.port,
        baud=args.baud,
        api_url=args.url,
        api_key=args.api_key,
        expected_gateway_id=args.expected_gw,
        timeout=args.timeout,
        max_retries=args.max_retries,
        backoff=args.backoff
    )


if __name__ == "__main__":
    main()
