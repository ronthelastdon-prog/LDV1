import React, { useState, useEffect } from "react";
import { ASSETS, AssetSymbol } from "../types";
import { getCurrentESTDate, formatESTTime } from "../utils/time";
import { Clock, Layers, Volume2 } from "lucide-react";
import { requestNotificationPermission } from "../utils/audio";

interface HeaderProps {
  activeAsset: AssetSymbol;
  setActiveAsset: (asset: AssetSymbol) => void;
  metricsStatus: "connected" | "connecting" | "disconnected";
}

export default function Header({
  activeAsset,
  setActiveAsset,
  metricsStatus,
}: HeaderProps) {
  const [estTime, setEstTime] = useState<string>("");
  const [notifyState, setNotifyState] = useState<string>("default");

  useEffect(() => {
    const updateTime = () => {
      setEstTime(formatESTTime(getCurrentESTDate()));
      if (typeof window !== "undefined" && "Notification" in window) {
        setNotifyState(Notification.permission);
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleEnableNotify = () => {
    requestNotificationPermission();
    setTimeout(() => {
      if (typeof window !== "undefined" && "Notification" in window) {
        setNotifyState(Notification.permission);
      }
    }, 500);
  };

  // Status visual dot
  let statusDotColor = "bg-stone-600";
  let statusLabel = "OFFLINE";
  if (metricsStatus === "connected") {
    statusDotColor = "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]";
    statusLabel = "ONLINE";
  } else if (metricsStatus === "connecting") {
    statusDotColor = "bg-amber-500 animate-pulse";
    statusLabel = "CONNECTING";
  }

  return (
    <header className="border-b border-stone-800 bg-stone-900/90 backdrop-blur-md px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 sticky top-0 z-50">
      <div className="flex items-center gap-3">
        <div className="h-3 w-3 rounded-full bg-stone-400 border border-stone-500" />
        <div>
          <h1 className="text-xl font-mono font-extrabold tracking-tight text-stone-100 flex items-center gap-2">
            LAST DON
            <span className="text-[10px] bg-stone-800 text-stone-300 font-bold px-2 py-0.5 rounded border border-stone-700 font-mono">
              H1 SURVEILLANCE
            </span>
          </h1>
          <p className="text-[11px] text-stone-400 font-mono tracking-wider max-sm:hidden animate-pulse">
            Low-Latency ICT Liquidity Sweep Event Detector
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 md:gap-4 justify-end">
        
        {/* Dropdown Menu of the 13 Assets */}
        <div className="flex items-center gap-2 bg-stone-950 border border-stone-800 px-2.5 py-1.5 rounded">
          <Layers className="h-3.5 w-3.5 text-stone-400" />
          <span className="text-stone-500 font-mono text-[10px] uppercase">Asset:</span>
          <select
            value={activeAsset}
            onChange={(e) => setActiveAsset(e.target.value as AssetSymbol)}
            className="bg-stone-900 border border-stone-750 text-stone-200 font-mono text-xs font-bold rounded py-0.5 px-2 focus:outline-none focus:ring-1 focus:ring-stone-500 cursor-pointer"
          >
            {Object.keys(ASSETS).map((sym) => (
              <option key={sym} value={sym}>
                {sym} — {ASSETS[sym as AssetSymbol].name}
              </option>
            ))}
          </select>
        </div>

        {/* Clock */}
        <div className="flex items-center gap-2 bg-stone-950 border border-stone-800 px-3 py-1.5 rounded text-stone-300 font-mono text-xs">
          <Clock className="h-3.5 w-3.5 text-stone-500" />
          <span className="text-white font-medium min-w-[85px] text-right">{estTime}</span>
        </div>

        {/* Audio Alerts */}
        <button
          onClick={handleEnableNotify}
          className={`flex items-center gap-1 bg-stone-950 border border-stone-800 px-2.5 py-1.5 rounded font-mono text-[10px] hover:bg-stone-900 cursor-pointer transition-colors ${
            notifyState === "granted" ? "text-amber-400" : "text-stone-500"
          }`}
          title="Enable alerts noise trigger"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span className="max-sm:hidden">{notifyState === "granted" ? "ALERTS ACTIVE" : "ENABLE ALERTS"}</span>
        </button>

        {/* Small Online/Offline Indicator dot (Top-Right System Status) */}
        <div className="flex items-center gap-2 bg-stone-950 border border-stone-800 px-3 py-1.5 rounded select-none">
          <span className={`h-2.5 w-2.5 rounded-full ${statusDotColor}`} />
          <span className="text-[10px] font-mono text-stone-400 font-bold uppercase tracking-wider">
            {statusLabel}
          </span>
        </div>

      </div>
    </header>
  );
}
