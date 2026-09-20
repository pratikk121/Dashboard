'use client';

import React, { useState } from 'react';
import { 
  Cpu, 
  BatteryCharging, 
  Sun, 
  AlertOctagon, 
  Check, 
  Settings, 
  Zap, 
  Code,
  Layers,
  Info
} from 'lucide-react';
import { EdgeNode } from '@/lib/types';
import { TRANSMITTER_NODE_INO } from '@/lib/hardware_firmware';

interface FleetHardwareProps {
  nodes: EdgeNode[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  onUpdateNode: (node: Partial<EdgeNode> & { id: string }) => void;
}

export function FleetHardware({
  nodes,
  selectedNodeId,
  setSelectedNodeId,
  onUpdateNode,
}: FleetHardwareProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [editingNode, setEditingNode] = useState<EdgeNode | null>(null);

  const handleCopyFirmware = () => {
    navigator.clipboard.writeText(TRANSMITTER_NODE_INO);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNode) return;
    onUpdateNode({
      id: editingNode.id,
      name: editingNode.name,
      sector: editingNode.sector,
      thresholds: editingNode.thresholds,
    });
    setEditingNode(null);
  };

  return (
    <div className="space-y-4">
      {/* Critical Hardware Power Routing & Voltage Isolation Banner */}
      <div className="rounded-md border border-red-200 bg-red-50 p-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="p-1.5 rounded bg-red-100 text-red-700 mt-0.5 shrink-0">
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-red-900 flex items-center gap-2">
              <span>Hardware Safety Specification: Power Bus Voltage Isolation</span>
            </h3>
            <p className="text-xs text-red-800 mt-1 leading-relaxed">
              <strong>5.0V Boosted Rail (MT3608):</strong> Feeds ESP32 <code className="bg-red-100 px-1 py-0.5 rounded font-mono text-red-900 font-semibold">VIN</code> and MQ-2 heater coil only.
              <br />
              <strong>3.3V Low-Dropout Rail (ESP32 LDO):</strong> Feeds DHT22, IR Flame Photodiode, and SX1278 Ra-02 LoRa module.
              <br />
              <span className="font-semibold underline decoration-red-400">
                CRITICAL: Applying 5.0V to the SX1278 Ra-02 transceiver will permanently destroy its Semtech RF silicon.
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Schematic & Power Bus Architecture Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Power Bus Loop & Pinout Table (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Autonomous Solar Power Harvest Loop
                </h3>
              </div>
              <span className="text-[11px] text-emerald-700 font-medium">100% Off-Grid Topology</span>
            </div>

            {/* Power Flow Visual Diagram */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-center text-xs mb-4">
              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-amber-700 font-semibold mb-1">
                  <Sun className="w-3.5 h-3.5 text-amber-600" />
                  <span>6W Solar</span>
                </div>
                <div className="text-[11px] text-slate-800 font-mono">5.0V - 6.0V</div>
                <div className="text-[10px] text-slate-500 mt-1">Monocrystalline</div>
              </div>

              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-blue-700 font-semibold mb-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-blue-600" />
                  <span>TP4056</span>
                </div>
                <div className="text-[11px] text-slate-800">Li-ion Charger</div>
                <div className="text-[10px] text-slate-500 mt-1">CC/CV Protection</div>
              </div>

              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-emerald-700 font-semibold mb-1">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>18650 Cell</span>
                </div>
                <div className="text-[11px] text-slate-800 font-mono">3.7V Nominal</div>
                <div className="text-[10px] text-slate-500 mt-1">2600 mAh Pack</div>
              </div>

              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-purple-700 font-semibold mb-1">
                  <Zap className="w-3.5 h-3.5 text-purple-600" />
                  <span>MT3608 Boost</span>
                </div>
                <div className="text-[11px] text-slate-800 font-mono">5.0V Boosted</div>
                <div className="text-[10px] text-slate-500 mt-1">VIN &amp; MQ-2 Coil</div>
              </div>
            </div>

            {/* Complete Pinout Specifications Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Subsystem / Component</th>
                    <th className="py-2.5 px-3 font-semibold">Pin Label</th>
                    <th className="py-2.5 px-3 font-semibold">Target ESP32 Pin</th>
                    <th className="py-2.5 px-3 font-semibold">Bus Type / Signal</th>
                    <th className="py-2.5 px-3 font-semibold">Voltage Rail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">DHT22 (Temp/Hum)</td>
                    <td className="py-2 px-3 font-mono text-slate-800">OUT</td>
                    <td className="py-2 px-3 font-mono text-slate-900 font-semibold">GPIO 27</td>
                    <td className="py-2 px-3 text-slate-600">1-Wire Digital Bus</td>
                    <td className="py-2 px-3 text-slate-700">3.3V LDO</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">MQ-2 (Smoke/Gas)</td>
                    <td className="py-2 px-3 font-mono text-slate-800">AO</td>
                    <td className="py-2 px-3 font-mono text-slate-900 font-semibold">GPIO 34</td>
                    <td className="py-2 px-3 text-slate-600">Analog (ADC1_CH6)</td>
                    <td className="py-2 px-3 text-red-700 font-semibold">5.0V Coil / 3.3V Sig</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">IR Photodiode (Flame)</td>
                    <td className="py-2 px-3 font-mono text-slate-800">AO</td>
                    <td className="py-2 px-3 font-mono text-slate-900 font-semibold">GPIO 35</td>
                    <td className="py-2 px-3 text-slate-600">Analog (ADC1_CH7)</td>
                    <td className="py-2 px-3 text-slate-700">3.3V LDO</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">SX1278 Ra-02 LoRa</td>
                    <td className="py-2 px-3 font-mono text-slate-800">SCK, MISO, MOSI</td>
                    <td className="py-2 px-3 font-mono text-slate-900 font-semibold">GPIO 18, 19, 23</td>
                    <td className="py-2 px-3 text-slate-600">Hardware SPI Bus</td>
                    <td className="py-2 px-3 text-slate-900 font-semibold">3.3V ONLY</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">SX1278 Ra-02 LoRa</td>
                    <td className="py-2 px-3 font-mono text-slate-800">NSS, RST, DIO0</td>
                    <td className="py-2 px-3 font-mono text-slate-900 font-semibold">GPIO 5, 14, 2</td>
                    <td className="py-2 px-3 text-slate-600">Control &amp; Interrupt</td>
                    <td className="py-2 px-3 text-slate-900 font-semibold">3.3V ONLY</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Baselines & Calibration Parameters */}
            <div className="mt-4 p-3 rounded bg-slate-50 border border-slate-200 text-xs">
              <div className="text-slate-700 font-semibold mb-1 uppercase tracking-wider text-[11px]">
                Sensor Baseline Calibration Matrix:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600">
                <div>
                  <span className="text-slate-900 font-medium">• MQ-2 Smoke Sensor:</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Clean Forest Air reads <strong className="text-slate-700 font-mono">~1375–1400 ADC</strong>. Warning threshold set to <strong className="text-amber-700 font-mono">&gt;1600 ADC</strong>, Critical combustion <strong className="text-red-700 font-mono">&gt;2200 ADC</strong>.
                  </p>
                </div>
                <div>
                  <span className="text-slate-900 font-medium">• IR Optical Flame Photodiode:</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ambient daylight reads <strong className="text-slate-700 font-mono">~200–240 ADC</strong>. Open flame radiation drops reading below 100 ADC (<strong className="text-red-700 font-mono">flameRaw &lt; 100</strong>).
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Embedded C++ Firmware Code Viewer */}
          <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 text-slate-700" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Transmitter C++ Firmware (ESP32 / SX1278)
                </h3>
              </div>
              <button
                id="btn-copy-edge-firmware"
                onClick={handleCopyFirmware}
                className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-300"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : null}
                <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="p-3 bg-slate-900 rounded text-slate-200 font-mono text-xs overflow-x-auto max-h-60 border border-slate-800">
              <code>{TRANSMITTER_NODE_INO}</code>
            </pre>
          </div>
        </div>

        {/* Right Column: Deployed Edge Fleet Inventory & Node Thresholds (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3 border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-slate-700" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Node Hardware Inventory ({nodes.length} Nodes)
                </h3>
              </div>
            </div>

            <div className="space-y-2.5">
              {nodes.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded">
                  <p>No edge sensor nodes registered.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Register nodes in the Device Directory to configure thresholds and inspect hardware.
                  </p>
                </div>
              ) : (
                nodes.map((n) => {
                  const isSel = n.id === selectedNodeId;
                  return (
                    <div
                      key={n.id}
                      className={`p-3 rounded border transition-colors ${
                        isSel 
                          ? 'bg-slate-50 border-slate-400 shadow-xs' 
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedNodeId(n.id)}
                            className="font-semibold text-slate-900 text-xs hover:underline text-left"
                          >
                            {n.name}
                          </button>
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                            {n.id}
                          </span>
                        </div>
                        <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                          n.status === 'CRITICAL' ? 'bg-red-50 text-red-700 border-red-200 animate-pulse' :
                          n.status === 'WARNING' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                          n.status === 'ONLINE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                          'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {n.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 mt-2">
                        <div>Sector: <strong className="text-slate-800 font-normal">{n.sector}</strong></div>
                        <div className="font-mono text-[11px]">GW: {n.gatewayId || 'None'}</div>
                        <div className="flex items-center gap-1">
                          <BatteryCharging className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-mono">
                            {n.batteryPercentage !== null ? `${n.batteryPercentage}%` : 'N/A'}
                            {n.batteryVoltage !== null ? ` (${n.batteryVoltage.toFixed(2)}V)` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                          <span className="font-mono text-[11px]">
                            {n.solarCurrentMa !== undefined && n.solarCurrentMa !== null ? `+${n.solarCurrentMa} mA` : 'Solar Auto'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <span>LoRa 433 MHz • SF10 • BW 125kHz</span>
                        <button
                          id={`btn-edit-thresholds-${n.id}`}
                          onClick={() => setEditingNode(n)}
                          className="text-slate-700 hover:text-slate-900 flex items-center gap-1 font-medium"
                        >
                          <Settings className="w-3 h-3 text-slate-500" />
                          <span>Configure</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Node Threshold Configuration Modal / Inline Form */}
          {editingNode && (
            <div className="bg-white border border-slate-300 rounded-md p-4 shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Configure Thresholds: {editingNode.name}
                </h4>
                <button
                  onClick={() => setEditingNode(null)}
                  className="text-slate-400 hover:text-slate-700 text-xs"
                >
                  ✕ Close
                </button>
              </div>

              <form onSubmit={handleSaveThresholds} className="space-y-3 text-xs text-slate-700">
                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Node Display Name</label>
                  <input
                    type="text"
                    value={editingNode.name}
                    onChange={(e) => setEditingNode({ ...editingNode, name: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1 font-medium">Sector / Zone Designation</label>
                  <input
                    type="text"
                    value={editingNode.sector}
                    onChange={(e) => setEditingNode({ ...editingNode, sector: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 focus:outline-none focus:border-slate-400"
                  />
                </div>

                {(() => {
                  const th = editingNode.thresholds || {
                    smokeBaselineAdc: 1385,
                    smokeWarningAdc: 1600,
                    smokeCriticalAdc: 2200,
                    flameAdcThreshold: 100,
                    tempWarningCelsius: 45,
                    tempCriticalCelsius: 55,
                  };
                  return (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-slate-700 mb-1 font-medium">Smoke Warn ADC</label>
                          <input
                            type="number"
                            value={th.smokeWarningAdc}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, smokeWarningAdc: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 mb-1 font-medium">Smoke Crit ADC</label>
                          <input
                            type="number"
                            value={th.smokeCriticalAdc}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, smokeCriticalAdc: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-slate-700 mb-1 font-medium">Flame ADC Threshold</label>
                          <input
                            type="number"
                            value={th.flameAdcThreshold}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, flameAdcThreshold: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 mb-1 font-medium">Temp Warn (°C)</label>
                          <input
                            type="number"
                            value={th.tempWarningCelsius}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, tempWarningCelsius: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-white border border-slate-300 rounded p-2 text-slate-900 font-mono"
                          />
                        </div>
                      </div>
                    </>
                  );
                })()}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 text-slate-700 border border-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 shadow-xs"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
