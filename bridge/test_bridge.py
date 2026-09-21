#!/usr/bin/env python3
"""
==============================================================================
DEVLOGIC SYSTEMS - WILDFIRE HARDWARE BRIDGE UNIT & PROTOCOL TESTS
Software / Protocol Tests (Does NOT represent physical LoRa validation)
==============================================================================

Tests:
    1. Framing parser: GATEWAY_PACKET prefix handling.
    2. JSON decoding & schema validation.
    3. Missing field detection (gateway_id, node_id).
    4. Physical sensor range validation.
    5. Expected gateway ID filtering.
    6. HTTP client status code handling:
       - 201 Created (normal ingestion)
       - 200 OK (idempotent duplicate ACK)
       - 401 Unauthorized (invalid key, permanent, no retry)
       - 403 Forbidden (unregistered gateway/node, permanent, no retry)
       - 400 Bad Request (malformed, permanent, no retry)
       - 500 / Network Error (transient, verified retry loop)
==============================================================================
"""

import unittest
from unittest.mock import patch, MagicMock
import json

from bridge import (
    parse_gateway_line,
    validate_packet,
    post_telemetry,
    format_supabase_row,
    post_to_supabase,
    validate_startup_config,
    FRAME_PREFIX
)


class TestGatewayPacketParser(unittest.TestCase):
    """Tests for parse_gateway_line()."""

    def test_valid_gateway_packet(self):
        sample_line = (
            'GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","gateway_received_ms":123456,'
            '"rssi":-71,"snr":8.5,"payload":{"node_id":"NODE-DEMO-01","temperature":31.4,'
            '"humidity":48.2,"smoke_adc":1834,"flame_raw":723,"flame_alert":false,'
            '"timestamp_ms":123450,"sequence":42}}'
        )
        packet = parse_gateway_line(sample_line)
        self.assertIsNotNone(packet)
        self.assertEqual(packet["gateway_id"], "GW-DEMO-01")
        self.assertEqual(packet["gateway_received_ms"], 123456)
        self.assertEqual(packet["rssi"], -71)
        self.assertEqual(packet["snr"], 8.5)
        self.assertIn("payload", packet)
        payload = packet["payload"]
        self.assertEqual(payload["node_id"], "NODE-DEMO-01")
        self.assertEqual(payload["temperature"], 31.4)
        self.assertEqual(payload["humidity"], 48.2)
        self.assertEqual(payload["smoke_adc"], 1834)
        self.assertEqual(payload["flame_raw"], 723)
        self.assertFalse(payload["flame_alert"])
        self.assertEqual(payload["sequence"], 42)

    def test_ignore_debug_and_info_lines(self):
        self.assertIsNone(parse_gateway_line("[INFO] Starting Wildfire LoRa Gateway"))
        self.assertIsNone(parse_gateway_line("[DEBUG] RSSI: -85 dBm"))
        self.assertIsNone(parse_gateway_line("GATEWAY_READY"))
        self.assertIsNone(parse_gateway_line(""))
        self.assertIsNone(parse_gateway_line("   \n\r"))

    def test_malformed_json(self):
        self.assertIsNone(parse_gateway_line("GATEWAY_PACKET:{invalid_json:true}"))
        self.assertIsNone(parse_gateway_line("GATEWAY_PACKET:"))

    def test_missing_gateway_id(self):
        line = 'GATEWAY_PACKET:{"rssi":-70,"payload":{"node_id":"NODE-DEMO-01"}}'
        self.assertIsNone(parse_gateway_line(line))

    def test_missing_payload_or_node_id(self):
        line_no_payload = 'GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01"}'
        self.assertIsNone(parse_gateway_line(line_no_payload))

        line_no_node = 'GATEWAY_PACKET:{"gateway_id":"GW-DEMO-01","payload":{"temp":25}}'
        self.assertIsNone(parse_gateway_line(line_no_node))


class TestPacketValidation(unittest.TestCase):
    """Tests for validate_packet()."""

    def setUp(self):
        self.valid_packet = {
            "gateway_id": "GW-DEMO-01",
            "gateway_received_ms": 100000,
            "rssi": -72,
            "snr": 8.0,
            "payload": {
                "node_id": "NODE-DEMO-01",
                "temperature": 28.5,
                "humidity": 44.0,
                "smoke_adc": 1390,
                "flame_raw": 215,
                "flame_alert": False,
                "timestamp_ms": 99500,
                "sequence": 10
            }
        }

    def test_valid_packet(self):
        is_valid, err = validate_packet(self.valid_packet, expected_gateway_id="GW-DEMO-01")
        self.assertTrue(is_valid)
        self.assertIsNone(err)

    def test_gateway_id_mismatch(self):
        is_valid, err = validate_packet(self.valid_packet, expected_gateway_id="GW-OTHER-99")
        self.assertFalse(is_valid)
        self.assertIn("Gateway ID mismatch", err)

    def test_temperature_out_of_bounds(self):
        packet = dict(self.valid_packet)
        packet["payload"] = dict(self.valid_packet["payload"])
        packet["payload"]["temperature"] = 150.0  # Above 100C
        is_valid, err = validate_packet(packet)
        self.assertFalse(is_valid)
        self.assertIn("Temperature", err)

    def test_humidity_out_of_bounds(self):
        packet = dict(self.valid_packet)
        packet["payload"] = dict(self.valid_packet["payload"])
        packet["payload"]["humidity"] = 110.0  # Above 100%
        is_valid, err = validate_packet(packet)
        self.assertFalse(is_valid)
        self.assertIn("Humidity", err)

    def test_smoke_adc_out_of_bounds(self):
        packet = dict(self.valid_packet)
        packet["payload"] = dict(self.valid_packet["payload"])
        packet["payload"]["smoke_adc"] = 5000  # Above 12-bit (4095)
        is_valid, err = validate_packet(packet)
        self.assertFalse(is_valid)
        self.assertIn("Smoke ADC", err)

    def test_missing_required_fields_rejected(self):
        # Missing temperature
        p1 = dict(self.valid_packet)
        p1["payload"] = dict(self.valid_packet["payload"])
        del p1["payload"]["temperature"]
        is_valid, err = validate_packet(p1)
        self.assertFalse(is_valid)
        self.assertIn("temperature", err)

        # Missing humidity
        p2 = dict(self.valid_packet)
        p2["payload"] = dict(self.valid_packet["payload"])
        del p2["payload"]["humidity"]
        is_valid, err = validate_packet(p2)
        self.assertFalse(is_valid)
        self.assertIn("humidity", err)

        # Missing sequence
        p3 = dict(self.valid_packet)
        p3["payload"] = dict(self.valid_packet["payload"])
        del p3["payload"]["sequence"]
        is_valid, err = validate_packet(p3)
        self.assertFalse(is_valid)
        self.assertIn("sequence", err)

    def test_sequence_must_be_non_negative_integer(self):
        # Negative sequence
        p1 = dict(self.valid_packet)
        p1["payload"] = dict(self.valid_packet["payload"])
        p1["payload"]["sequence"] = -5
        is_valid, err = validate_packet(p1)
        self.assertFalse(is_valid)
        self.assertIn("negative", err)

        # Float sequence
        p2 = dict(self.valid_packet)
        p2["payload"] = dict(self.valid_packet["payload"])
        p2["payload"]["sequence"] = 12.34
        is_valid, err = validate_packet(p2)
        self.assertFalse(is_valid)
        self.assertIn("non-integer", err)

    def test_rssi_and_snr_validation(self):
        # Missing RSSI
        p1 = dict(self.valid_packet)
        del p1["rssi"]
        is_valid, err = validate_packet(p1)
        self.assertFalse(is_valid)
        self.assertIn("rssi", err)

        # RSSI out of range (> 0 dBm)
        p2 = dict(self.valid_packet)
        p2["rssi"] = 10.0
        is_valid, err = validate_packet(p2)
        self.assertFalse(is_valid)
        self.assertIn("RSSI", err)

        # SNR out of range (> 30 dB)
        p3 = dict(self.valid_packet)
        p3["snr"] = 45.0
        is_valid, err = validate_packet(p3)
        self.assertFalse(is_valid)
        self.assertIn("SNR", err)


class TestStartupConfig(unittest.TestCase):
    """Tests for validate_startup_config() security and validation guards."""

    def test_valid_supabase_direct_config(self):
        mode = validate_startup_config(
            port="COM3",
            supabase_url="https://abc-wildfire.supabase.co",
            supabase_key="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid-key",
            expected_gateway_id="GW-DEMO-01"
        )
        self.assertEqual(mode, "SUPABASE_DIRECT")

    def test_valid_localhost_config(self):
        mode = validate_startup_config(
            port="COM3",
            api_url="http://localhost:3000/api/telemetry",
            api_key="valid-secret-key-123",
            expected_gateway_id="GW-DEMO-01"
        )
        self.assertEqual(mode, "API_GATEWAY")

    def test_valid_https_remote_config(self):
        mode = validate_startup_config(
            port="COM3",
            api_url="https://api.wildfire-detection.org/api/telemetry",
            api_key="valid-secret-key-123",
            expected_gateway_id="GW-DEMO-01"
        )
        self.assertEqual(mode, "API_GATEWAY")

    def test_valid_lan_http_config(self):
        mode = validate_startup_config(
            port="COM3",
            api_url="http://192.168.1.100:3000/api/telemetry",
            api_key="valid-secret-key-123",
            expected_gateway_id="GW-DEMO-01"
        )
        self.assertEqual(mode, "API_GATEWAY")

    def test_invalid_supabase_url_scheme(self):
        with self.assertRaises(ValueError) as ctx:
            validate_startup_config(
                port="COM3",
                supabase_url="ftp://abc-wildfire.supabase.co",
                supabase_key="valid-key-here",
                expected_gateway_id="GW-DEMO-01"
            )
        self.assertIn("Invalid SUPABASE_URL scheme", str(ctx.exception))

    def test_missing_config_raises_error(self):
        with self.assertRaises(ValueError):
            validate_startup_config(
                port="",
                api_url="http://localhost:3000/api/telemetry",
                api_key="valid-secret-key-123",
                expected_gateway_id="GW-DEMO-01"
            )

        with self.assertRaises(ValueError):
            validate_startup_config(
                port="COM3",
                api_url="http://localhost:3000/api/telemetry",
                api_key="",
                expected_gateway_id="GW-DEMO-01"
            )

        with self.assertRaises(ValueError):
            validate_startup_config(
                port="COM3",
                api_url="http://localhost:3000/api/telemetry",
                api_key="replace_with_secure_gateway_token_here",
                expected_gateway_id="GW-DEMO-01"
            )

        # Neither Supabase nor API Gateway provided
        with self.assertRaises(ValueError) as ctx:
            validate_startup_config(
                port="COM3",
                expected_gateway_id="GW-DEMO-01"
            )
        self.assertIn("Missing ingestion credentials", str(ctx.exception))

    def test_insecure_remote_http_rejected(self):
        with self.assertRaises(ValueError) as ctx:
            validate_startup_config(
                port="COM3",
                api_url="http://api.wildfire-remote.org/api/telemetry",
                api_key="valid-secret-key-123",
                expected_gateway_id="GW-DEMO-01"
            )
        self.assertIn("Insecure remote endpoint", str(ctx.exception))


class TestHttpDelivery(unittest.TestCase):
    """Tests for post_telemetry()."""

    def setUp(self):
        self.packet = {
            "gateway_id": "GW-DEMO-01",
            "gateway_received_ms": 100000,
            "rssi": -72,
            "snr": 8.0,
            "payload": {
                "node_id": "NODE-DEMO-01",
                "temperature": 28.5,
                "humidity": 44.0,
                "smoke_adc": 1390,
                "flame_raw": 215,
                "flame_alert": False,
                "timestamp_ms": 99500,
                "sequence": 10
            }
        }

    @patch("requests.post")
    def test_http_201_success(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 201
        mock_resp.text = json.dumps({"success": True})
        mock_post.return_value = mock_resp

        success, status, text = post_telemetry(
            self.packet,
            api_url="http://localhost:3000/api/telemetry",
            api_key="test-key",
            timeout=5.0,
            max_retries=1
        )
        self.assertTrue(success)
        self.assertEqual(status, 201)
        self.assertEqual(mock_post.call_count, 1)

    @patch("requests.post")
    def test_http_200_idempotent_duplicate(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.text = json.dumps({"success": True, "duplicate": True})
        mock_post.return_value = mock_resp

        success, status, text = post_telemetry(
            self.packet,
            api_url="http://localhost:3000/api/telemetry",
            api_key="test-key",
            timeout=5.0,
            max_retries=1
        )
        self.assertTrue(success)
        self.assertEqual(status, 200)
        self.assertEqual(mock_post.call_count, 1)

    @patch("requests.post")
    def test_http_401_unauthorized_no_retry(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 401
        mock_resp.text = "Unauthorized: Invalid gateway key"
        mock_post.return_value = mock_resp

        success, status, text = post_telemetry(
            self.packet,
            api_url="http://localhost:3000/api/telemetry",
            api_key="wrong-key",
            timeout=5.0,
            max_retries=3
        )
        self.assertFalse(success)
        self.assertEqual(status, 401)
        # Permanent client error must NOT be retried
        self.assertEqual(mock_post.call_count, 1)

    @patch("requests.post")
    def test_http_403_forbidden_no_retry(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 403
        mock_resp.text = "Forbidden: Gateway not registered"
        mock_post.return_value = mock_resp

        success, status, text = post_telemetry(
            self.packet,
            api_url="http://localhost:3000/api/telemetry",
            api_key="test-key",
            timeout=5.0,
            max_retries=3
        )
        self.assertFalse(success)
        self.assertEqual(status, 403)
        self.assertEqual(mock_post.call_count, 1)

    @patch("time.sleep", return_value=None)
    @patch("requests.post")
    def test_http_500_transient_retry(self, mock_post, mock_sleep):
        # Fail twice with 500, succeed on 3rd attempt with 201
        resp_500 = MagicMock()
        resp_500.status_code = 500
        resp_500.text = "Internal Server Error"

        resp_201 = MagicMock()
        resp_201.status_code = 201
        resp_201.text = json.dumps({"success": True})

        mock_post.side_effect = [resp_500, resp_500, resp_201]

        success, status, text = post_telemetry(
            self.packet,
            api_url="http://localhost:3000/api/telemetry",
            api_key="test-key",
            timeout=5.0,
            max_retries=3,
            backoff=0.01
        )
        self.assertTrue(success)
        self.assertEqual(status, 201)
        self.assertEqual(mock_post.call_count, 3)


class TestDirectSupabaseRowFormatting(unittest.TestCase):
    """Tests for format_supabase_row()."""

    def setUp(self):
        self.packet = {
            "gateway_id": "GW-DEMO-01",
            "gateway_received_ms": 100000,
            "rssi": -72.5,
            "snr": 8.0,
            "payload": {
                "node_id": "NODE-DEMO-01",
                "temperature": 28.5,
                "humidity": 44.0,
                "smoke_adc": 1390,
                "flame_raw": 215,
                "flame_alert": False,
                "timestamp_ms": 99500,
                "sequence": 10
            }
        }

    def test_format_supabase_row_fields(self):
        row = format_supabase_row(self.packet)
        self.assertEqual(row["node_id"], "NODE-DEMO-01")
        self.assertEqual(row["gateway_id"], "GW-DEMO-01")
        self.assertEqual(row["temperature"], 28.5)
        self.assertEqual(row["humidity"], 44.0)
        self.assertEqual(row["smoke_adc"], 1390)
        self.assertEqual(row["flame_raw"], 215)
        self.assertFalse(row["flame_detected"])
        self.assertEqual(row["rssi"], -72.5)
        self.assertEqual(row["snr"], 8.0)
        self.assertNotIn("battery_voltage", row)  # Strict no-battery fabrication (telemetry schema has no battery)
        self.assertEqual(row["packet_sequence"], 10)

    def test_flame_threshold_overrides_alert(self):
        p = dict(self.packet)
        p["payload"] = dict(self.packet["payload"])
        p["payload"]["flame_raw"] = 80
        p["payload"]["flame_alert"] = False

        row = format_supabase_row(p)
        self.assertTrue(row["flame_detected"])
        self.assertEqual(row["flame_raw"], 80)


class TestDirectSupabaseHttpDelivery(unittest.TestCase):
    """Tests for post_to_supabase()."""

    def setUp(self):
        self.packet = {
            "gateway_id": "GW-DEMO-01",
            "gateway_received_ms": 100000,
            "rssi": -72.5,
            "snr": 8.0,
            "payload": {
                "node_id": "NODE-DEMO-01",
                "temperature": 28.5,
                "humidity": 44.0,
                "smoke_adc": 1390,
                "flame_raw": 215,
                "flame_alert": False,
                "timestamp_ms": 99500,
                "sequence": 10
            }
        }
        self.sb_url = "https://demo-wildfire.supabase.co"
        self.sb_key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anon-token"

    @patch("requests.post")
    def test_supabase_201_success(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 201
        mock_resp.text = ""
        mock_post.return_value = mock_resp

        success, status, text = post_to_supabase(
            self.packet,
            supabase_url=self.sb_url,
            supabase_key=self.sb_key,
            timeout=5.0,
            max_retries=1
        )
        self.assertTrue(success)
        self.assertEqual(status, 201)
        self.assertEqual(mock_post.call_count, 1)

        called_url, called_kwargs = mock_post.call_args
        self.assertEqual(called_url[0], "https://demo-wildfire.supabase.co/rest/v1/telemetry")
        headers = called_kwargs["headers"]
        self.assertEqual(headers["apikey"], self.sb_key)
        self.assertEqual(headers["Authorization"], f"Bearer {self.sb_key}")
        self.assertIn("resolution=ignore-duplicates", headers.get("Prefer", ""))

    @patch("requests.post")
    def test_supabase_permanent_rejection(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 401
        mock_resp.text = "JWT expired or invalid"
        mock_post.return_value = mock_resp

        success, status, text = post_to_supabase(
            self.packet,
            supabase_url=self.sb_url,
            supabase_key=self.sb_key,
            timeout=5.0,
            max_retries=3
        )
        self.assertFalse(success)
        self.assertEqual(status, 401)
        self.assertEqual(mock_post.call_count, 1)

    @patch("time.sleep", return_value=None)
    @patch("requests.post")
    def test_supabase_transient_retry(self, mock_post, mock_sleep):
        resp_502 = MagicMock()
        resp_502.status_code = 502
        resp_502.text = "Bad Gateway"

        resp_201 = MagicMock()
        resp_201.status_code = 201
        resp_201.text = ""

        mock_post.side_effect = [resp_502, resp_201]

        success, status, text = post_to_supabase(
            self.packet,
            supabase_url=self.sb_url,
            supabase_key=self.sb_key,
            timeout=5.0,
            max_retries=3,
            backoff=0.01
        )
        self.assertTrue(success)
        self.assertEqual(status, 201)
        self.assertEqual(mock_post.call_count, 2)


if __name__ == "__main__":
    unittest.main()
