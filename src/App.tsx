import React, { useState, useEffect, useRef } from "react";
import {
  Cpu,
  Database,
  Terminal as TerminalIcon,
  Download,
  Copy,
  Check,
  Settings,
  HelpCircle,
  AlertTriangle,
  Play,
  RotateCcw,
  MessageSquare,
  Sparkles,
  RefreshCw,
  Clock,
  ExternalLink,
  ChevronDown,
  FileText
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  generateSetupScript,
  generateStartupScript,
  generateDBMindConf,
  generatePrometheusYml,
  generateManualInstallGuide,
  DeploymentConfig
} from "./utils/scriptTemplates";

export default function App() {
  // Config state
  const [config, setConfig] = useState<DeploymentConfig>({
    architecture: "x86_64",
    dbHost: "192.168.10.153",
    dbPort: 26000,
    dbName: "postgres",
    dbUser: "dbmind_monitor",
    dbPass: "openEuler@1234",
    installDir: "/home/omm/openGauss-DBMind",
    webHost: "0.0.0.0",
    webPort: 8080,
    promPort: 9090,
    opPort: 9187,
    nodePort: 9100,
    cmdPort: 9180,
    reprocessPort: 8181
  });

  const [activeTab, setActiveTab] = useState<"script" | "startup" | "conf" | "prometheus" | "manual">("script");
  const [copiedMap, setCopiedMap] = useState<Record<string, boolean>>({});
  const [showAdvancedPorts, setShowAdvancedPorts] = useState(false);

  // Triggering visual success confirmation for copying
  const copyToClipboard = (text: string, tabId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMap(prev => ({ ...prev, [tabId]: true }));
    setTimeout(() => {
      setCopiedMap(prev => ({ ...prev, [tabId]: false }));
    }, 2000);
  };

  const activeContent = (): string => {
    switch (activeTab) {
      case "script":
        return generateSetupScript(config);
      case "startup":
        return generateStartupScript(config);
      case "conf":
        return generateDBMindConf(config);
      case "prometheus":
        return generatePrometheusYml(config);
      case "manual":
        return generateManualInstallGuide(config);
    }
  };

  const downloadFile = () => {
    const content = activeContent();
    let filename = "";
    switch (activeTab) {
      case "script":
        filename = "deploy_dbmind.sh";
        break;
      case "startup":
        filename = "start_dbmind.sh";
        break;
      case "conf":
        filename = "dbmind.conf";
        break;
      case "prometheus":
        filename = "prometheus.yml";
        break;
      case "manual":
        filename = "INSTALL_GUIDE.md";
        break;
    }

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div id="root-container" className="min-h-screen bg-[#0c0d0e] text-[#e0e2e5] flex flex-col font-sans">
      {/* Top Professional HUD Navigation */}
      <header id="hud-header" className="bg-[#16181d] border-b border-[#2d2f33] px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-500 rounded p-1.5 text-black font-bold flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-display font-semibold tracking-tight text-white flex items-center gap-2">
              openGauss <span className="text-emerald-400">DBMind</span> Deployer
              <span className="text-[10px] bg-[#25282e] text-emerald-400 border border-[#3d4149] px-2 py-0.5 rounded font-mono uppercase tracking-wide">v5.0.0</span>
            </h1>
            <p className="text-[11px] text-slate-400 font-medium font-mono">Interactive openGauss Autonomic Deployment Workbench</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="bg-[#25282e] px-3 py-1.5 rounded border border-[#3d4149] flex items-center gap-2 text-xs text-[#e0e2e5] font-mono">
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-ping"></span>
            <span className="opacity-60 font-medium text-[10px] uppercase tracking-wider">Detected:</span>
            <span>{config.architecture === "aarch64" ? "aarch64 (ARM)" : "x86_64 (AMD64)"}</span>
          </div>
          
          <button
            onClick={downloadFile}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs tracking-wider transition-colors font-mono cursor-pointer"
          >
            GENERATE SCRIPT
          </button>
        </div>
      </header>

      {/* Main Orchestration Desktop */}
      <main className="flex-grow grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 overflow-hidden">
        {/* Left Side: Parameters Configurator Panel (grid span 4) */}
        <section id="configurator-panel" className="lg:col-span-4 bg-[#111317] rounded-lg border border-[#2d2f33] flex flex-col shadow-xl overflow-y-auto max-h-[calc(100vh-140px)]">
          <div className="p-4 border-b border-[#2d2f33] flex items-center gap-2 bg-[#16181d]">
            <Settings className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Installation Parameters</span>
          </div>

          <div className="p-4 space-y-5">
            {/* Target Architecture Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider">Target Architecture</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, architecture: "x86_64" }))}
                  className={`py-2 px-3 rounded text-xs font-bold transition-colors outline-none cursor-pointer ${
                    config.architecture === "x86_64"
                      ? "bg-emerald-500/10 border border-emerald-500 text-emerald-400"
                      : "bg-[#1c1f24] border border-[#2d2f33] text-slate-500 hover:text-slate-300"
                  }`}
                >
                  x86_64
                </button>

                <button
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, architecture: "aarch64" }))}
                  className={`py-2 px-3 rounded text-xs font-bold transition-colors outline-none cursor-pointer ${
                    config.architecture === "aarch64"
                      ? "bg-emerald-500/10 border border-emerald-500 text-emerald-400"
                      : "bg-[#1c1f24] border border-[#2d2f33] text-slate-500 hover:text-slate-300"
                  }`}
                >
                  aarch64
                </button>
              </div>
            </div>

            {/* openGauss Database parameters */}
            <div id="db-params-card" className="bg-[#16181d]/60 border border-[#2d2f33] rounded p-4 space-y-4">
              <div className="flex items-center gap-2 text-white border-b border-[#2d2f33] pb-2 font-mono text-xs uppercase tracking-wider text-slate-300">
                <Database className="w-4 h-4 text-emerald-400" />
                <span>Primary DB Host</span>
              </div>

              <div className="space-y-3">
                {/* Host IP */}
                <div>
                  <label htmlFor="dbHost-input" className="block text-xs font-medium text-slate-400 uppercase mb-1">Database IP Address</label>
                  <input
                    id="dbHost-input"
                    type="text"
                    value={config.dbHost}
                    onChange={e => setConfig(prev => ({ ...prev, dbHost: e.target.value }))}
                    className="w-full bg-[#090a0c] border border-[#2d2f33] text-gray-100 px-3 py-2 rounded text-sm font-mono focus:border-emerald-500 outline-none"
                    placeholder="e.g. 192.168.10.153"
                  />
                </div>

                {/* Ports */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="dbPort-input" className="block text-xs font-medium text-slate-400 uppercase mb-1">Database Port</label>
                    <input
                      id="dbPort-input"
                      type="number"
                      value={config.dbPort}
                      onChange={e => setConfig(prev => ({ ...prev, dbPort: Number(e.target.value) }))}
                      className="w-full bg-[#090a0c] border border-[#2d2f33] text-gray-100 px-3 py-2 rounded text-sm font-mono focus:border-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="dbName-input" className="block text-xs font-medium text-slate-400 uppercase mb-1">DB Name</label>
                    <input
                      id="dbName-input"
                      type="text"
                      value={config.dbName}
                      onChange={e => setConfig(prev => ({ ...prev, dbName: e.target.value }))}
                      className="w-full bg-[#090a0c] border border-[#2d2f33] text-gray-100 px-3 py-2 rounded text-sm font-mono focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>

                {/* User Credentials */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="dbUser-input" className="block text-xs font-medium text-slate-400 uppercase mb-1">Telemetry User</label>
                    <input
                      id="dbUser-input"
                      type="text"
                      value={config.dbUser}
                      onChange={e => setConfig(prev => ({ ...prev, dbUser: e.target.value }))}
                      className="w-full bg-[#090a0c] border border-[#2d2f33] text-gray-100 px-3 py-2 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="dbPass-input" className="block text-xs font-medium text-slate-400 uppercase mb-1">User Password</label>
                    <input
                      id="dbPass-input"
                      type="text"
                      value={config.dbPass}
                      onChange={e => setConfig(prev => ({ ...prev, dbPass: e.target.value }))}
                      className="w-full bg-[#090a0c] border border-[#2d2f33] text-gray-100 px-3 py-2 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Install path */}
            <div>
              <label htmlFor="installDir-input" className="block text-xs font-medium text-slate-400 uppercase mb-1.5">Deployment Path</label>
              <input
                id="installDir-input"
                type="text"
                value={config.installDir}
                onChange={e => setConfig(prev => ({ ...prev, installDir: e.target.value }))}
                className="w-full bg-[#090a0c] border border-[#2d2f33] text-slate-300 px-3 py-2 rounded text-xs font-mono outline-none focus:border-emerald-500"
              />
              <span className="text-[10px] text-slate-500 block mt-1">Recommended for system user <code className="font-mono text-emerald-400">omm</code> context.</span>
            </div>

            {/* Advanced Host & Ports bindings */}
            <div className="border-t border-[#2d2f33] pt-4">
              <button
                type="button"
                onClick={() => setShowAdvancedPorts(!showAdvancedPorts)}
                className="flex items-center justify-between w-full text-[10px] font-bold text-slate-400 hover:text-white uppercase tracking-wider outline-none cursor-pointer"
              >
                <span>Advanced Port Assignments</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvancedPorts ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {showAdvancedPorts && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-2 gap-3 mt-3 pt-1">
                      <div>
                        <label htmlFor="webPort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">Web UI Port</label>
                        <input
                          id="webPort-input"
                          type="number"
                          value={config.webPort}
                          onChange={e => setConfig(prev => ({ ...prev, webPort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="promPort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">Prometheus Port</label>
                        <input
                          id="promPort-input"
                          type="number"
                          value={config.promPort}
                          onChange={e => setConfig(prev => ({ ...prev, promPort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="opPort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">gauss Exp Port</label>
                        <input
                          id="opPort-input"
                          type="number"
                          value={config.opPort}
                          onChange={e => setConfig(prev => ({ ...prev, opPort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="nodePort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">node Exp Port</label>
                        <input
                          id="nodePort-input"
                          type="number"
                          value={config.nodePort}
                          onChange={e => setConfig(prev => ({ ...prev, nodePort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="cmdPort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">cmd Exp Port</label>
                        <input
                          id="cmdPort-input"
                          type="number"
                          value={config.cmdPort}
                          onChange={e => setConfig(prev => ({ ...prev, cmdPort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="reprocessPort-input" className="text-[10px] text-slate-500 block mb-1 uppercase font-semibold">Reproc Port</label>
                        <input
                          id="reprocessPort-input"
                          type="number"
                          value={config.reprocessPort}
                          onChange={e => setConfig(prev => ({ ...prev, reprocessPort: Number(e.target.value) }))}
                          className="w-full bg-[#0c1424] border border-[#2d2f33] text-gray-100 px-3 py-1.5 rounded text-xs font-mono focus:border-emerald-500 outline-none"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* Right Side: Script Workbench (grid span 8) */}
        <section id="script-workbench" className="lg:col-span-8 flex flex-col gap-5 max-h-[calc(100vh-140px)]">
          {/* File Tab Selector */}
          <div className="bg-[#111317] rounded-lg border border-[#2d2f33] p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-lg">
            <div className="flex flex-wrap gap-1">
              {(["script", "startup", "conf", "prometheus", "manual"] as const).map(tabKey => {
                const labelMap = {
                  script: "deploy_dbmind.sh",
                  startup: "start_dbmind.sh",
                  conf: "dbmind.conf",
                  prometheus: "prometheus.yml",
                  manual: "Manual Guide"
                };
                return (
                  <button
                    key={tabKey}
                    onClick={() => setActiveTab(tabKey)}
                    className={`px-3 py-1.5 rounded text-xs font-mono font-bold transition-all ${
                      activeTab === tabKey
                        ? "bg-emerald-500/10 border border-emerald-500 text-emerald-400"
                        : "border border-transparent text-slate-500 hover:text-slate-300 hover:bg-[#1c1f24]"
                    }`}
                  >
                    {labelMap[tabKey]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => copyToClipboard(activeContent(), activeTab)}
                className="bg-[#1c1f24] hover:bg-[#25282e] border border-[#2d2f33] text-slate-300 px-3 py-1.5 rounded font-mono text-xs flex items-center gap-1.5 transition-colors outline-none cursor-pointer"
              >
                {copiedMap[activeTab] ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400 font-bold">COPIED!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-400" />
                    <span>COPY</span>
                  </>
                )}
              </button>

              <button
                onClick={downloadFile}
                className="bg-emerald-600 hover:bg-emerald-500 font-mono text-white font-bold px-3 py-1.5 rounded text-xs flex items-center gap-1.5 transition-colors outline-none cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>DOWNLOAD</span>
              </button>
            </div>
          </div>

          {/* Dynamic Script Display Area */}
          <div className="bg-[#090a0c] border border-[#2d2f33] rounded-lg flex-1 flex flex-col overflow-hidden relative group">
            <div className="flex items-center justify-between px-4 py-2 border-b border-[#2d2f33] bg-[#111317]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">Generated File: {
                  activeTab === "script" ? "deploy_dbmind.sh" : activeTab === "startup" ? "start_dbmind.sh" : activeTab === "conf" ? "dbmind.conf" : activeTab === "prometheus" ? "prometheus.yml" : "INSTALL_GUIDE.md"
                }</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest bg-[#1c1f24] px-2 py-0.5 rounded border border-[#2d2f33] font-bold">
                {activeTab === "script" || activeTab === "startup" ? "Bash Execution" : activeTab === "manual" ? "MD Guide" : "Config File"}
              </span>
            </div>

            <div className="flex-grow overflow-auto p-6 text-[13px] font-mono leading-relaxed bg-[#090a0c]">
              <pre className="text-[#e0e2e5] block max-w-full">
                <code>{activeContent()}</code>
              </pre>
            </div>
          </div>
        </section>
      </main>

      {/* Sleek Status Footer */}
      <footer id="hud-footer" className="bg-[#111317] border-t border-[#2d2f33] px-6 py-3 flex items-center justify-between text-slate-500 font-mono text-[10px] uppercase tracking-wider shrink-0">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            System Ready
          </span>
          <span className="opacity-40">|</span>
          <span>Target IP: {config.dbHost}</span>
          <span className="opacity-40">|</span>
          <span>Target Port: {config.dbPort}</span>
        </div>
        <div>
          <span>openGauss DBMind Deployer Workspace</span>
        </div>
      </footer>
    </div>
  );
}
