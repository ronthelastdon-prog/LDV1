import React from "react";
import { AssetSymbol, ASSETS, TelemetryLog } from "../types";
import { AssetHourlyStatus } from "../hooks/useTerminal";
import { Radio, AlertCircle, Sparkles, Ban, RefreshCw } from "lucide-react";

interface TelemetryFeedProps {
  hourlyStatus: Record<AssetSymbol, AssetHourlyStatus>;
  prices: Record<AssetSymbol, number>;
  logs: TelemetryLog[]; // We display recent key actions like M5 confirmations at the bottom for quick look too
}

export default function TelemetryFeed({ hourlyStatus, prices, logs }: TelemetryFeedProps) {
  // Extract recent critical historical telemetry alerts (like M5 validations or zone tag alerts) to show in a micro footer feed
  const criticalLogs = logs.filter(
    (l) => l.type === "M5_VALIDATION" || l.type === "ZONE_TAGGED" || l.type === "INVALIDATION"
  ).slice(0, 5);

  return (
    <section className="bg-stone-900 border border-stone-800 rounded-lg p-5 shadow-[0_4px_30px_rgba(0,0,0,0.4)] flex flex-col h-full overflow-hidden">
      
      <div className="flex items-center justify-between border-b border-stone-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-amber-500 animate-pulse" />
          <h2 className="text-xs font-mono font-black tracking-widest text-stone-200">
            H1 HOURLY SURVEILLANCE FEED
          </h2>
          <span className="text-[10px] bg-stone-950 border border-stone-800 text-stone-400 px-2.5 rounded font-mono font-bold">
            13 ASSETS COVERAGE
          </span>
        </div>
        <div className="text-[9px] text-stone-500 font-mono text-right">
          AUTO-RESETS EVERYDAY AT 20:00 EST
        </div>
      </div>

      {/* Grid listing the live check status for all 13 assets */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-1.5 scrollbar-thin scrollbar-thumb-stone-800">
        {Object.keys(ASSETS).map((sym) => {
          const symbol = sym as AssetSymbol;
          const info = ASSETS[symbol];
          const curStatus = hourlyStatus[symbol] || {
            status: "No Framework",
            details: "No active hourly sweep.",
            timeChecked: "00:00:00 EST",
            direction: null,
            fib70: null
          };
          const livePrice = prices[symbol] || 0;

          // Compute visual states based on status
          let pillStyle = "bg-stone-950 text-stone-500 border-stone-850/60";
          let rowStyle = "hover:bg-stone-950/20";
          let textStyle = "text-stone-400";

          if (curStatus.status === "Valid Sweep") {
            pillStyle = "bg-amber-500/10 text-amber-400 border-amber-500/30 font-extrabold animate-pulse";
            rowStyle = "bg-amber-500/[0.02] border-amber-500/10 hover:bg-amber-550/[0.04]";
            textStyle = "text-stone-200";
          } else if (curStatus.status === "0.70 Retraced") {
            pillStyle = "bg-amber-500/20 text-yellow-300 border-amber-400/50 font-black";
            rowStyle = "bg-amber-500/[0.04] border-amber-400/20 hover:bg-amber-500/[0.06]";
            textStyle = "text-white font-medium";
          } else if (curStatus.status === "Invalid Setup") {
            pillStyle = "bg-stone-950 text-stone-600 line-through border-stone-900";
            rowStyle = "opacity-60 hover:opacity-80";
            textStyle = "text-stone-500";
          }

          return (
            <div
              key={symbol}
              className={`flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded border border-transparent transition-all font-mono text-[11px] gap-2 ${rowStyle}`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {/* Symbol label */}
                <div className="w-16 shrink-0 font-black text-stone-100 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-stone-500" />
                  {symbol}
                </div>

                {/* Status pill */}
                <span className={`text-[9px] px-1.5 py-0.5 rounded border tracking-wide uppercase whitespace-nowrap text-center shrink-0 ${pillStyle}`}>
                  {curStatus.status}
                </span>

                {/* Message detail */}
                <span className={`truncate flex-1 max-w-lg ${textStyle}`} title={curStatus.details}>
                  {curStatus.details}
                </span>
              </div>

              {/* Live quote */}
              <div className="flex items-center gap-4 shrink-0 sm:text-right text-[10px] sm:justify-end text-stone-500">
                {curStatus.fib70 && (
                  <div>
                    <span className="text-stone-655">0.70 Zone:</span>{" "}
                    <span className="text-amber-500/95 font-bold">
                      {curStatus.fib70.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="min-w-[65px]">
                  <span className="text-stone-400 font-extrabold">{livePrice.toFixed(2)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Micro Live Critical Alerts log section at the bottom for quick audits */}
      {criticalLogs.length > 0 && (
        <div className="mt-4 pt-3 border-t border-stone-800">
          <div className="text-[9px] text-stone-500 uppercase tracking-widest font-black mb-2 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-amber-500" />
            CRITICAL SIGNALS TIMELINE
          </div>
          <div className="space-y-1 max-h-[85px] overflow-y-auto pr-1">
            {criticalLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between text-[10px] font-mono py-1 border-b border-stone-850/40 text-stone-400">
                <span className="text-stone-600 w-16 shrink-0">{log.timestamp}</span>
                <span className="text-stone-300 font-bold shrink-0 w-12">{log.symbol}</span>
                <span className="truncate flex-1 text-stone-200 pl-2">{log.message}</span>
                <span className="text-[8px] bg-amber-500/10 text-amber-500 font-extrabold px-1 border border-amber-500/20 rounded uppercase ml-2 text-right">
                  {log.type === "M5_VALIDATION" ? "Confirmed" : log.type === "ZONE_TAGGED" ? "Mitigated" : "Violated"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
