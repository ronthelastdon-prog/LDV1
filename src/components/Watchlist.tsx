import React from "react";
import { SweepSetup, ASSETS } from "../types";
import { Flame, Compass } from "lucide-react";

interface WatchlistProps {
  setups: SweepSetup[];
  activeAsset: string;
  setActiveAsset: (asset: any) => void;
  prices: Record<string, number>;
}

export default function Watchlist({ setups, activeAsset, setActiveAsset, prices }: WatchlistProps) {
  // Ordered chronologically with newest sweep confirmed at the top
  const activeWatchlist = setups
    .filter(
      (s) =>
        s.status === "monitoring_retracement" ||
        s.status === "m5_prioritized" ||
        s.status === "confirmed"
    )
    .sort((a, b) => b.sweepTimestamp - a.sweepTimestamp);

  return (
    <section className="bg-stone-900 border border-stone-800 rounded-lg p-5 shadow-[0_4px_30px_rgba(0,0,0,0.4)] flex flex-col h-full overflow-hidden">
      
      {/* Title */}
      <div className="flex items-center justify-between border-b border-stone-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-500 animate-pulse" />
          <h2 className="text-xs font-mono font-black tracking-widest text-stone-200">
            M5 PRIORITY WATCHLIST
          </h2>
          <span className="text-[9px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono font-extrabold">
            {activeWatchlist.length} DETECTED
          </span>
        </div>
      </div>

      {/* Main compact chronological elements list */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-2 select-none scrollbar-thin">
        {activeWatchlist.length === 0 ? (
          <div className="border border-dashed border-stone-800 rounded-lg py-12 px-6 text-center bg-stone-950/20 my-auto h-full flex flex-col items-center justify-center">
            <Compass className="h-6 w-6 text-stone-700 mb-2" />
            <p className="text-stone-400 font-mono text-xs uppercase tracking-wider font-bold">
              No active sweeps
            </p>
            <p className="text-stone-600 font-mono text-[10px] mt-1 max-w-sm">
              Waiting for H1 sweep confirmations to begin tracking.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeWatchlist.map((setup) => {
              const livePrice = prices[setup.symbol] || setup.currentPrice;
              const isBullish = setup.direction === "bullish";

              // Responsive state status badge
              let statusText = "WAITING";
              let statusBadge = "bg-stone-950 text-stone-400 border-stone-850";
              let progressColor = "bg-amber-500";

              if (setup.status === "m5_prioritized") {
                statusText = "0.70 MITIGATED";
                statusBadge = "bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse";
                progressColor = "bg-gradient-to-r from-amber-500 to-amber-300";
              } else if (setup.status === "confirmed") {
                statusText = "CONFIRMED";
                statusBadge = "bg-amber-500 text-stone-950 border-amber-400 font-black";
                progressColor = "bg-amber-400";
              }

              return (
                <div
                  key={setup.id}
                  onClick={() => setActiveAsset(setup.symbol)}
                  className={`p-3 rounded border font-mono transition-all hover:bg-stone-950/40 cursor-pointer ${
                    activeAsset === setup.symbol
                      ? "bg-stone-950 border-stone-600 ring-1 ring-stone-800"
                      : "bg-stone-950/40 border-stone-850/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-stone-100">{setup.symbol}</span>
                      <span
                        className={`text-[8px] font-bold px-1 py-0.5 rounded uppercase border tracking-wider ${
                          isBullish
                            ? "bg-amber-500/5 text-amber-400 border-amber-500/20"
                            : "bg-stone-900 text-stone-500 border-stone-850"
                        }`}
                      >
                        {isBullish ? "Bullish" : "Bearish"}
                      </span>
                    </div>
                    <span className="text-[9px] text-stone-500">{setup.sweepTime}</span>
                  </div>

                  {/* Absolute Coordinates & Live Progress comparison */}
                  <div className="flex items-center justify-between text-[10px] text-stone-400 bg-stone-950/80 px-2.5 py-1.5 rounded border border-stone-850/60 mb-2 gap-2">
                    <div>
                      <span className="text-stone-600 mr-1 text-[9px] uppercase font-bold">0.70:</span>
                      <span className="font-bold text-amber-500/90">{setup.fib70.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-stone-600 mr-1 text-[9px] uppercase font-bold">Live:</span>
                      <span className="font-extrabold text-white">{livePrice.toFixed(2)}</span>
                    </div>
                    <span className={`text-[8px] px-1.5 py-0.5 rounded border font-bold ${statusBadge}`}>
                      {statusText}
                    </span>
                  </div>

                  {/* Visual tracker bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1 bg-stone-900 rounded-full overflow-hidden border border-stone-850/40">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${progressColor}`}
                        style={{ width: `${setup.retracementProgress}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-stone-400 font-bold shrink-0 min-w-[24px] text-right">
                      {setup.retracementProgress.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </section>
  );
}
