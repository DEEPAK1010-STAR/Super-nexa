import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Radio, Terminal, Cpu, MapPin, Eye, Search, AlertTriangle, Play, HelpCircle, Lock, Smartphone, MessageSquare, X } from 'lucide-react';

interface CreatorTerminalProps {
  onClose: () => void;
  creatorName: string;
}

export const CreatorTerminal: React.FC<CreatorTerminalProps> = ({ onClose, creatorName }) => {
  const [activeTab, setActiveTab] = useState<'radar' | 'audit' | 'console'>('radar');
  const [targetNumber, setTargetNumber] = useState('');
  const [auditTarget, setAuditTarget] = useState('');
  const [auditPlatform, setAuditPlatform] = useState<'whatsapp' | 'instagram' | 'snapchat'>('whatsapp');
  
  // Simulation States
  const [isTracerRunning, setIsTracerRunning] = useState(false);
  const [radarPoints, setRadarPoints] = useState<{ x: number; y: number; id: number; size: number; alpha: number }[]>([]);
  const [activeTraceTarget, setActiveTraceTarget] = useState<{ lat: string; lng: string; accuracy: string; signal: string } | null>(null);
  
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditProgress, setAuditProgress] = useState(0);
  const [auditPhase, setAuditPhase] = useState('');
  const [auditResult, setAuditResult] = useState<any | null>(null);

  const [consoleMessages, setConsoleMessages] = useState<string[]>([
    "System Init: Super Nexa Omni-Quantum Terminal.",
    "Access Level: Restricted (Architect Deepak Patil Verified).",
    "Ready for quantum diagnostic signal queries..."
  ]);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Radar points animation loop
  useEffect(() => {
    const interval = setInterval(() => {
      if (isTracerRunning) {
        setRadarPoints(prev => {
          // Keep max 15 points
          const filtered = prev.map(p => ({ ...p, alpha: p.alpha - 0.1 })).filter(p => p.alpha > 0);
          if (filtered.length < 10 && Math.random() > 0.4) {
            filtered.push({
              x: Math.random() * 80 + 10,
              y: Math.random() * 80 + 10,
              id: Date.now() + Math.random(),
              size: Math.random() * 6 + 4,
              alpha: 1.0
            });
          }
          return filtered;
        });
      }
    }, 400);
    return () => clearInterval(interval);
  }, [isTracerRunning]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [consoleMessages]);

  const addConsoleLog = (msg: string) => {
    setConsoleMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleStartTracer = () => {
    if (!targetNumber.trim()) {
      addConsoleLog("Error: Destination number sequence required for satellite triangulation.");
      return;
    }
    setIsTracerRunning(true);
    addConsoleLog(`Initiating cosmic satellite triangulation for node ID: ${targetNumber}`);
    
    // Setup target details
    setActiveTraceTarget({
      lat: `${(15 + Math.random() * 15).toFixed(6)}° N`,
      lng: `${(72 + Math.random() * 10).toFixed(6)}° E`,
      accuracy: `${(5 + Math.random() * 45).toFixed(1)}m (High Precision)`,
      signal: `Quantum Uplink S-${Math.floor(100 + Math.random() * 900)}`
    });

    const steps = [
      "Connecting to orbital geostationary signal network...",
      "Resolving routing telemetry through secure local node gates...",
      "Synthesizing IP-Location approximations based on cellular signal delay...",
      "Signal triangulation completed. Coordinates mapped below."
    ];

    steps.forEach((step, idx) => {
      setTimeout(() => {
        addConsoleLog(step);
      }, (idx + 1) * 1200);
    });
  };

  const handleStartAudit = () => {
    if (!auditTarget.trim()) {
      addConsoleLog("Error: Security analysis target handle/identifier is empty.");
      return;
    }
    setIsAuditing(true);
    setAuditProgress(0);
    setAuditResult(null);
    addConsoleLog(`Initiating premium diagnostic security check for target identifier: "${auditTarget}" on platform [${auditPlatform.toUpperCase()}]`);

    const phases = [
      { p: 15, msg: "Handshaking with API metadata gatekeeper nodes..." },
      { p: 35, msg: "Analyzing packet flow & encryption resonance vectors..." },
      { p: 60, msg: "Scanning profile vulnerability indices & signal gaps..." },
      { p: 85, msg: "Evaluating device status and connection telemetry..." },
      { p: 100, msg: "Deconstructing packet fields & loading diagnostic visual reports..." }
    ];

    phases.forEach((step, idx) => {
      setTimeout(() => {
        setAuditProgress(step.p);
        setAuditPhase(step.msg);
        addConsoleLog(step.msg);
        
        if (step.p === 100) {
          setIsAuditing(false);
          setAuditResult({
            platform: auditPlatform,
            target: auditTarget,
            securityRating: Math.floor(82 + Math.random() * 16),
            resonanceLevel: `${(90 + Math.random() * 9).toFixed(1)}%`,
            encryptionStrength: "256-bit AES-GCM",
            activeDeviceStatus: Math.random() > 0.5 ? "ONLINE (Active Session)" : "OFFLINE (Cached Sync)",
            interceptMetrics: {
              packetSyncRate: `${(98.4 + Math.random() * 1.5).toFixed(1)}%`,
              integrityBit: "PASSED",
              leakVectors: "0 Detected"
            }
          });
          addConsoleLog("Quantum Diagnostic Audit report generated successfully.");
        }
      }, (idx + 1) * 1500);
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#06020c]/95 backdrop-blur-2xl flex flex-col justify-between overflow-hidden text-neutral-200 font-sans border-t border-purple-500/20 md:m-4 md:rounded-[28px] md:border md:shadow-[0_0_80px_rgba(147,51,234,0.15)]">
      {/* Header Panel */}
      <div className="px-6 py-4 border-b border-purple-500/10 flex items-center justify-between bg-purple-950/20">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-purple-500/10">
            <Cpu className="w-5 h-5 text-purple-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-purple-400">
                Architect Core
              </span>
              <span className="px-1.5 py-0.5 text-[8px] font-black bg-purple-500/20 text-purple-300 rounded border border-purple-500/30">
                RESTRICTED
              </span>
            </div>
            <p className="text-[10px] text-neutral-400 font-medium">Deepak Patil Authenticated Connection (Key: 3010)</p>
          </div>
        </div>
        
        <button 
          onClick={onClose}
          className="p-2 rounded-lg bg-neutral-950 text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
          title="Exit Hub"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Panel */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Control Rail */}
        <div className="w-full lg:w-72 border-r border-purple-500/10 flex flex-col justify-start bg-neutral-950/40 p-4 shrink-0 space-y-2">
          {[
            { id: 'radar', label: 'Quantum Tracer', desc: 'Simulated cell signal radar', icon: Radio },
            { id: 'audit', label: 'Privacy System Audit', desc: 'Mock device security check', icon: Shield },
            { id: 'console', label: 'System Logs', desc: 'Raw diagnostic console outputs', icon: Terminal }
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`w-full text-left p-3 rounded-xl transition-all border flex items-center gap-3 group ${activeTab === tab.id ? 'bg-purple-600/15 border-purple-500/30 text-purple-300' : 'bg-transparent border-transparent text-neutral-400 hover:bg-white/5 hover:text-white'}`}
              >
                <div className={`p-2 rounded-lg transition-colors ${activeTab === tab.id ? 'bg-purple-600/20 text-purple-400' : 'bg-neutral-900 text-neutral-500 group-hover:text-neutral-400'}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-black uppercase tracking-wider">{tab.label}</p>
                  <p className="text-[9px] text-neutral-500 truncate mt-0.5">{tab.desc}</p>
                </div>
              </button>
            );
          })}

          <div className="flex-1 hidden lg:block" />

          {/* Simulated stats */}
          <div className="p-3 bg-neutral-950 rounded-xl border border-neutral-900 border-b-2 border-b-purple-500/20 space-y-2">
            <p className="text-[8px] font-black text-purple-400 uppercase tracking-widest">Global Telemetry</p>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div>
                <span className="text-neutral-500 block">Link Status</span>
                <span className="font-bold text-green-400">OPTIMAL</span>
              </div>
              <div>
                <span className="text-neutral-500 block">Encryption</span>
                <span className="font-bold text-blue-400">QUANTUM v2</span>
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Display Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar bg-[#090514]/30 relative">
          <AnimatePresence mode="wait">
            {activeTab === 'radar' && (
              <motion.div 
                key="radar"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6 max-w-4xl mx-auto"
              >
                <div className="bg-neutral-950/80 border border-purple-500/10 p-5 rounded-2xl md:p-6">
                  <h3 className="text-sm font-black uppercase tracking-widest text-purple-400 flex items-center gap-2 mb-2">
                    <Radio className="w-4 h-4 animate-wifi" />
                    Frictionless Neural Location Tracer
                  </h3>
                  <p className="text-neutral-400 text-xs leading-relaxed max-w-2xl mb-4">
                    Authorized simulated geostationary radar locator. Triangulate approximate mock locations of any network endpoint to optimize signal delivery.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-500" />
                      <input 
                        type="text"
                        value={targetNumber}
                        onChange={(e) => setTargetNumber(e.target.value)}
                        placeholder="Enter cell number sequence (e.g., +91...)"
                        className="w-full bg-neutral-900 border border-neutral-800 focus:border-purple-500/40 rounded-xl py-3 pl-10 pr-4 text-xs font-mono outline-none tracking-wider text-purple-200 placeholder:text-neutral-600 transition-colors"
                      />
                    </div>
                    <button
                      onClick={handleStartTracer}
                      disabled={isTracerRunning}
                      className="px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 disabled:opacity-50 text-white rounded-xl font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-500/15"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Initialize Tracer
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Radar Screen Visualization */}
                  <div className="bg-neutral-950 border border-purple-500/10 rounded-2xl overflow-hidden aspect-square relative flex items-center justify-center">
                    {/* Ring layers */}
                    <div className="absolute inset-4 rounded-full border border-purple-500/5 flex items-center justify-center">
                      <div className="w-[80%] h-[80%] rounded-full border border-purple-500/5 flex items-center justify-center">
                        <div className="w-[60%] h-[60%] rounded-full border border-purple-500/10 flex items-center justify-center">
                          <div className="w-[40%] h-[40%] rounded-full border border-purple-500/15 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-purple-500/30 animate-ping"></div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Crosshair lines */}
                    <div className="absolute inset-0 flex items-center pointer-events-none">
                      <div className="w-full h-[1px] bg-purple-500/5"></div>
                    </div>
                    <div className="absolute inset-0 flex justify-center pointer-events-none">
                      <div className="w-[1px] h-full bg-purple-500/5"></div>
                    </div>

                    {/* Scanning Sweeper line */}
                    {isTracerRunning && (
                      <motion.div 
                        animate={{ rotate: 360 }}
                        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                        className="absolute w-full h-full origin-center pointer-events-none"
                      >
                        <div className="absolute top-0 left-1/2 w-[1px] h-1/2 bg-gradient-to-t from-transparent to-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.5)]"></div>
                      </motion.div>
                    )}

                    {/* Generated Radar target dots representing signals */}
                    {isTracerRunning && radarPoints.map(p => (
                      <div 
                        key={p.id}
                        style={{
                          position: 'absolute',
                          left: `${p.x}%`,
                          top: `${p.y}%`,
                          width: `${p.size}px`,
                          height: `${p.size}px`,
                          opacity: p.alpha,
                        }}
                        className="rounded-full bg-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.8)] transition-all duration-300"
                      />
                    ))}

                    <div className="absolute top-4 left-4 flex items-center gap-1.5 px-2 py-1 bg-black/60 rounded-full border border-neutral-800 backdrop-blur">
                      <span className={`w-1.5 h-1.5 rounded-full ${isTracerRunning ? 'bg-purple-500 animate-pulse' : 'bg-neutral-600'}`}></span>
                      <span className="text-[8px] font-black uppercase tracking-widest text-neutral-400">
                        {isTracerRunning ? 'System Sweep Active' : 'Radar Standby'}
                      </span>
                    </div>
                  </div>

                  {/* Coordinates & Location telemetry report */}
                  <div className="bg-neutral-950/80 border border-purple-500/10 p-5 rounded-2xl flex flex-col justify-between">
                    <div className="space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-wider text-purple-400 pb-2 border-b border-purple-500/10 flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5" />
                        Tracer Demographics Report
                      </h4>

                      {activeTraceTarget ? (
                        <div className="space-y-3 font-mono text-[11px]">
                          <div className="flex justify-between items-center py-1.5 border-b border-neutral-900">
                            <span className="text-neutral-500 uppercase">Target Node</span>
                            <span className="text-purple-300 font-bold">{targetNumber}</span>
                          </div>
                          <div className="flex justify-between items-center py-1.5 border-b border-neutral-900">
                            <span className="text-neutral-500 uppercase">Triangulated Latitude</span>
                            <span className="text-white font-bold">{activeTraceTarget.lat}</span>
                          </div>
                          <div className="flex justify-between items-center py-1.5 border-b border-neutral-900">
                            <span className="text-neutral-500 uppercase">Triangulated Longitude</span>
                            <span className="text-white font-bold">{activeTraceTarget.lng}</span>
                          </div>
                          <div className="flex justify-between items-center py-1.5 border-b border-neutral-900">
                            <span className="text-neutral-500 uppercase">Precision Radius</span>
                            <span className="text-green-400 font-bold">{activeTraceTarget.accuracy}</span>
                          </div>
                          <div className="flex justify-between items-center py-1.5">
                            <span className="text-neutral-500 uppercase">Network Uplink Code</span>
                            <span className="text-blue-400 font-bold">{activeTraceTarget.signal}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-600">
                          <AlertTriangle className="w-8 h-8 mb-2" />
                          <p className="text-xs font-medium">Triangulation offline.<br />Perform scan to resolve coordinate fields.</p>
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-purple-950/10 rounded-xl border border-purple-500/10 mt-4 text-[10px] text-neutral-400 leading-relaxed">
                      <span className="text-amber-400 font-bold uppercase tracking-wider block mb-1">Cybersecurity Shield Reminder</span>
                      Simulated system for debugging coordinate routing. Location tracking simulation does not execute malicious attacks or store target data.
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'audit' && (
              <motion.div 
                key="audit"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6 max-w-4xl mx-auto"
              >
                <div className="bg-neutral-950/80 border border-purple-500/10 p-5 rounded-2xl md:p-6">
                  <h3 className="text-sm font-black uppercase tracking-widest text-purple-400 flex items-center gap-2 mb-2">
                    <Shield className="w-4 h-4" />
                    Device Privacy & Security Audit System
                  </h3>
                  <p className="text-neutral-400 text-xs leading-relaxed max-w-2xl mb-4">
                    Audit platform vulnerability vectors. Run defensive packet routing drills to analyze encryption levels, cache integrity, and general status variables.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                    {[
                      { id: 'whatsapp', name: 'WhatsApp Protocol Audit', icon: MessageSquare },
                      { id: 'instagram', name: 'Instagram API Guard', icon: Smartphone },
                      { id: 'snapchat', name: 'Snapchat Key Exchange', icon: Shield }
                    ].map(platform => (
                      <button
                        key={platform.id}
                        onClick={() => setAuditPlatform(platform.id as any)}
                        className={`p-3 rounded-xl border text-left transition-all ${auditPlatform === platform.id ? 'bg-purple-600/15 border-purple-500/30 text-purple-300' : 'bg-neutral-900 hover:bg-neutral-800 border-transparent text-neutral-400'}`}
                      >
                        <platform.icon className="w-4 h-4 mb-2" />
                        <span className="text-[10px] font-black uppercase tracking-wider block">{platform.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 relative">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-500" />
                      <input 
                        type="text"
                        value={auditTarget}
                        onChange={(e) => setAuditTarget(e.target.value)}
                        placeholder="Enter profile username or number sequence..."
                        className="w-full bg-neutral-900 border border-neutral-800 focus:border-purple-500/40 rounded-xl py-3 pl-10 pr-4 text-xs font-mono outline-none tracking-wider text-purple-200 placeholder:text-neutral-600 transition-colors"
                      />
                    </div>
                    <button
                      onClick={handleStartAudit}
                      disabled={isAuditing}
                      className="px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-800 disabled:opacity-50 text-white rounded-xl font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 shadow-lg shadow-purple-500/15"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      Run Audit Drill
                    </button>
                  </div>
                </div>

                {/* Progress Loader bar during Auditing */}
                {isAuditing && (
                  <div className="bg-neutral-950 border border-purple-500/10 p-5 rounded-2xl">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-purple-400 animate-pulse">{auditPhase}</span>
                      <span className="text-xs font-mono text-purple-400">{auditProgress}%</span>
                    </div>
                    <div className="w-full bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-800">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${auditProgress}%` }}
                        className="h-full bg-gradient-to-r from-purple-500 to-pink-500 shadow-[0_0_12px_rgba(236,72,153,0.4)]"
                      />
                    </div>
                  </div>
                )}

                {/* Audit Result Display */}
                {auditResult && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-neutral-950 border border-purple-500/10 p-5 rounded-2xl md:p-6 grid grid-cols-1 md:grid-cols-2 gap-6"
                  >
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-green-400 mb-4 pb-2 border-b border-neutral-900 flex items-center gap-2">
                        <Shield className="w-4 h-4" />
                        Diagnostic Security Assessment
                      </h4>

                      <div className="space-y-3 font-mono text-[11px]">
                        <div className="flex justify-between items-center py-1 border-b border-neutral-900">
                          <span className="text-neutral-500">Platform Scope</span>
                          <span className="text-purple-300 font-bold uppercase">{auditResult.platform}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-neutral-900">
                          <span className="text-neutral-500">Target ID</span>
                          <span className="text-white font-bold">{auditResult.target}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-neutral-900">
                          <span className="text-neutral-500">Audit Security Rating</span>
                          <span className="text-green-400 font-bold">{auditResult.securityRating}/100 (Safe)</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b border-neutral-900">
                          <span className="text-neutral-500">Session Handshake</span>
                          <span className="text-blue-400 font-bold">{auditResult.activeDeviceStatus}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 text-xs">
                          <span className="text-neutral-500">Encryption Method</span>
                          <span className="text-amber-400 font-bold">{auditResult.encryptionStrength}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-purple-400 mb-4 pb-2 border-b border-neutral-900 flex items-center gap-2">
                          <Terminal className="w-4 h-4" />
                          Network Packet Integrity
                        </h4>
                        
                        <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-900 space-y-2 font-mono text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-neutral-500">Simulate Intercept Sync Rate:</span>
                            <span className="text-green-400 font-bold">{auditResult.interceptMetrics.packetSyncRate}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-500">Encryption Integrity Protocol:</span>
                            <span className="text-blue-400 font-bold">{auditResult.interceptMetrics.integrityBit}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-500">Active Vulnerability Leaks:</span>
                            <span className="text-red-400 font-bold">{auditResult.interceptMetrics.leakVectors}</span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 bg-green-950/10 rounded-xl border border-green-500/10 mt-4 text-[10px] text-green-300 leading-relaxed font-mono">
                        Verification status: PASS. Connection audit successfully resolved. Platforms remain secured using current default quantum shields.
                      </div>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}

            {activeTab === 'console' && (
              <motion.div 
                key="console"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6 max-w-4xl mx-auto"
              >
                <div className="bg-[#0b0517] border border-purple-500/15 rounded-2xl overflow-hidden p-4 shadow-xl">
                  <div className="flex items-center justify-between border-b border-purple-500/10 pb-3 mb-3">
                    <span className="text-xs font-black uppercase tracking-widest text-purple-400 flex items-center gap-2">
                      <Terminal className="w-4 h-4" />
                      Live Command Logs Engine
                    </span>
                    <button 
                      onClick={() => setConsoleMessages([])}
                      className="text-[9px] font-black uppercase tracking-widest text-neutral-500 hover:text-white transition-colors"
                    >
                      Clear Shell
                    </button>
                  </div>
                  
                  <div className="h-80 overflow-y-auto space-y-1.5 font-mono text-[10px] text-purple-200 custom-scrollbar leading-relaxed">
                    {consoleMessages.map((msg, idx) => (
                      <div key={idx} className="flex gap-2 p-1 rounded hover:bg-white/5 transition-colors">
                        <span className="text-purple-500 select-none">&gt;&gt;</span>
                        <span className="flex-1 whitespace-pre-wrap">{msg}</span>
                      </div>
                    ))}
                    <div ref={consoleEndRef} />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Footer System Status Banner */}
      <div className="bg-neutral-950 border-t border-purple-500/10 px-6 py-3 text-[10px] text-neutral-500 flex flex-col sm:flex-row justify-between items-center gap-2 sm:gap-0 select-none">
        <span className="font-mono text-purple-500/50">Core Engine: V9.2.1-Quantum-Elite Sync Ready</span>
        <span className="font-semibold text-neutral-600">Simulated Diagnostic Safe Environment</span>
      </div>
    </div>
  );
};
