'use client';

import React, { useState } from 'react';
import { 
  Cpu, 
  BatteryCharging, 
  Sun, 
  AlertOctagon, 
  ShieldAlert, 
  Radio, 
  Layers, 
  Check, 
  Settings, 
  Zap, 
  Activity,
  Code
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

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];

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
    <div className="space-y-6">
      {/* Critical Hardware Power Routing & Destruction Warning Banner */}
      <div className="rounded-xl border border-rose-500/60 bg-rose-950/40 p-4 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-rose-600/30 text-rose-400 border border-rose-500/40 mt-0.5">
            <AlertOctagon className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-rose-200 font-mono flex items-center gap-2">
              <span>HARDWARE SAFETY REQUIREMENT // POWER BUS VOLTAGE ISOLATION</span>
            </h3>
            <p className="text-xs text-rose-200/90 mt-1 leading-relaxed">
              <strong>5.0V Boosted Rail (MT3608):</strong> Feeds ESP32 <code className="bg-rose-900/60 px-1 py-0.5 rounded text-white">VIN</code> and MQ-2 sensor heater coil only.
              <br />
              <strong>3.3V Low-Dropout Rail (ESP32 LDO):</strong> Feeds DHT22, IR Flame Photodiode, and SX1278 Ra-02 LoRa module.
              <br />
              <span className="text-rose-300 font-bold underline decoration-rose-500">
                CRITICAL: Applying 5.0V to the SX1278 Ra-02 transceiver will permanently destroy its Semtech RF silicon.
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Schematic & Power Bus Architecture Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Power Bus Loop & Pinout Table (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Autonomous Solar Power Harvest Loop
                </h3>
              </div>
              <span className="text-[10px] text-emerald-400 font-mono">100% Off-Grid Topology</span>
            </div>

            {/* Power Flow Visual Diagram */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-center text-xs font-mono mb-4">
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-amber-400 font-bold mb-1">
                  <Sun className="w-3.5 h-3.5" />
                  <span>6W Solar</span>
                </div>
                <div className="text-[11px] text-slate-300">5.0V - 6.0V</div>
                <div className="text-[9px] text-slate-500 mt-1">Monocrystalline</div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-cyan-400 font-bold mb-1">
                  <BatteryCharging className="w-3.5 h-3.5" />
                  <span>TP4056</span>
                </div>
                <div className="text-[11px] text-slate-300">Li-ion Charger</div>
                <div className="text-[9px] text-slate-500 mt-1">CC/CV Protection</div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-emerald-400 font-bold mb-1">
                  <Layers className="w-3.5 h-3.5" />
                  <span>18650 Cell</span>
                </div>
                <div className="text-[11px] text-slate-300">3.7V Nominal</div>
                <div className="text-[9px] text-slate-500 mt-1">2600 mAh Pack</div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 text-purple-400 font-bold mb-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>MT3608 Boost</span>
                </div>
                <div className="text-[11px] text-slate-300">5.0V Boosted</div>
                <div className="text-[9px] text-slate-500 mt-1">VIN & MQ-2 Coil</div>
              </div>
            </div>

            {/* Complete Pinout Specifications Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Subsystem / Component</th>
                    <th className="py-2.5 px-3">Pin Label</th>
                    <th className="py-2.5 px-3">Target ESP32 Pin</th>
                    <th className="py-2.5 px-3">Bus Type / Signal</th>
                    <th className="py-2.5 px-3">Voltage Rail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  <tr className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-semibold text-white">DHT22 (Temp/Hum)</td>
                    <td className="py-2 px-3 text-amber-400 font-bold">out</td>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GPIO 27</td>
                    <td className="py-2 px-3">1-Wire Digital Bus</td>
                    <td className="py-2 px-3 text-cyan-400">3.3V LDO</td>
                  </tr>
                  <tr className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-semibold text-white">MQ-2 (Smoke/Gas)</td>
                    <td className="py-2 px-3 text-amber-400 font-bold">AO</td>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GPIO 34</td>
                    <td className="py-2 px-3">Analog (ADC1_CH6)</td>
                    <td className="py-2 px-3 text-rose-400 font-bold">5.0V Coil / 3.3V Sig</td>
                  </tr>
                  <tr className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-semibold text-white">IR Photodiode (Flame)</td>
                    <td className="py-2 px-3 text-amber-400 font-bold">AO</td>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GPIO 35</td>
                    <td className="py-2 px-3">Analog (ADC1_CH7)</td>
                    <td className="py-2 px-3 text-cyan-400">3.3V LDO</td>
                  </tr>
                  <tr className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-semibold text-white">SX1278 Ra-02 LoRa</td>
                    <td className="py-2 px-3 text-amber-400 font-bold">SCK, MISO, MOSI</td>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GPIO 18, 19, 23</td>
                    <td className="py-2 px-3">Hardware SPI Bus</td>
                    <td className="py-2 px-3 text-cyan-400 font-bold">3.3V ONLY</td>
                  </tr>
                  <tr className="hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-semibold text-white">SX1278 Ra-02 LoRa</td>
                    <td className="py-2 px-3 text-amber-400 font-bold">NSS, RST, DIO0</td>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GPIO 5, 14, 2</td>
                    <td className="py-2 px-3">Control & Interrupt</td>
                    <td className="py-2 px-3 text-cyan-400 font-bold">3.3V ONLY</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Baselines & Calibration Parameters */}
            <div className="mt-4 p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono">
              <div className="text-slate-400 font-bold mb-1 uppercase tracking-wider text-[10px]">
                Sensor Baseline Calibration Matrix:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
                <div>
                  <span className="text-orange-400 font-semibold">• MQ-2 Smoke Sensor:</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Clean Forest Air reads <strong>~1375–1400 ADC</strong>. Warning threshold set to <strong>&gt;1600 ADC</strong>, Critical combustion <strong>&gt;2200 ADC</strong>.
                  </p>
                </div>
                <div>
                  <span className="text-rose-400 font-semibold">• IR Optical Flame Photodiode:</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Ambient daylight reads <strong>~200–240 ADC</strong>. Open flame radiation drops reading below 100 ADC (<strong>flameRaw &lt; 100</strong>).
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Embedded C++ Firmware Code Viewer */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 text-emerald-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Edge Node Transmitter C++ Firmware (ESP32)
                </h3>
              </div>
              <button
                id="btn-copy-edge-firmware"
                onClick={handleCopyFirmware}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 transition-colors border border-slate-700"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : null}
                <span>{copiedCode ? 'COPIED!' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="p-3 bg-slate-950 rounded-lg text-emerald-400 font-mono text-xs overflow-x-auto max-h-56 border border-slate-800">
              <code>{TRANSMITTER_NODE_INO}</code>
            </pre>
          </div>
        </div>

        {/* Right Column: Deployed Edge Fleet Inventory & Node Thresholds (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                  Edge Fleet Inventory ({nodes.length} Nodes)
                </h3>
              </div>
            </div>

            <div className="space-y-3">
              {nodes.map((n) => {
                const isSel = n.id === selectedNodeId;
                return (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border transition-all ${
                      isSel 
                        ? 'bg-slate-800/80 border-amber-500 ring-1 ring-amber-500/30' 
                        : 'bg-slate-950/60 border-slate-800 hover:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSelectedNodeId(n.id)}
                          className="font-bold text-white font-mono text-sm hover:underline text-left"
                        >
                          {n.name}
                        </button>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700 text-amber-400">
                          {n.nodeKey}
                        </span>
                      </div>
                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                        n.status === 'CRITICAL' ? 'bg-rose-600 text-white animate-pulse' :
                        n.status === 'WARNING' ? 'bg-amber-600 text-white' :
                        'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      }`}>
                        {n.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs font-mono text-slate-400 mt-2">
                      <div>Sector: {n.sector}</div>
                      <div>Firmware: {n.firmwareVersion}</div>
                      <div className="flex items-center gap-1 text-emerald-400">
                        <BatteryCharging className="w-3 h-3" />
                        <span>
                          {n.batteryPercentage !== null ? `${n.batteryPercentage}%` : 'N/A'}
                          {n.batteryVoltage !== null ? ` (${n.batteryVoltage.toFixed(2)}V)` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-amber-400">
                        <Sun className="w-3 h-3" />
                        <span>
                          Solar: {n.solarCurrentMa !== undefined && n.solarCurrentMa !== null ? `+${n.solarCurrentMa} mA` : 'N/A'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-500">
                      <span>LoRa 433 MHz • SF10 • BW 125kHz</span>
                      <button
                        id={`btn-edit-thresholds-${n.id}`}
                        onClick={() => setEditingNode(n)}
                        className="text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold"
                      >
                        <Settings className="w-3 h-3" />
                        <span>Configure</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Node Threshold Configuration Modal / Inline Form */}
          {editingNode && (
            <div className="bg-slate-900 border border-amber-500/60 rounded-xl p-4 shadow-lg ring-1 ring-amber-500/40">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">
                  Configure Thresholds: {editingNode.name}
                </h4>
                <button
                  onClick={() => setEditingNode(null)}
                  className="text-slate-400 hover:text-white text-xs font-mono"
                >
                  ✕ Close
                </button>
              </div>

              <form onSubmit={handleSaveThresholds} className="space-y-3 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1">Node Display Name</label>
                  <input
                    type="text"
                    value={editingNode.name}
                    onChange={(e) => setEditingNode({ ...editingNode, name: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Sector / Zone Designation</label>
                  <input
                    type="text"
                    value={editingNode.sector}
                    onChange={(e) => setEditingNode({ ...editingNode, sector: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white focus:outline-none focus:border-amber-500"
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
                          <label className="block text-slate-400 mb-1">Smoke Warn ADC</label>
                          <input
                            type="number"
                            value={th.smokeWarningAdc}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, smokeWarningAdc: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Smoke Crit ADC</label>
                          <input
                            type="number"
                            value={th.smokeCriticalAdc}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, smokeCriticalAdc: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-slate-400 mb-1">Flame ADC Threshold</label>
                          <input
                            type="number"
                            value={th.flameAdcThreshold}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, flameAdcThreshold: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Temp Warn (°C)</label>
                          <input
                            type="number"
                            value={th.tempWarningCelsius}
                            onChange={(e) => setEditingNode({
                              ...editingNode,
                              thresholds: { ...th, tempWarningCelsius: parseInt(e.target.value, 10) }
                            })}
                            className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                          />
                        </div>
                      </div>
                    </>
                  );
                })()}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingNode(null)}
                    className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-amber-600 text-white font-bold hover:bg-amber-500 shadow"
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
