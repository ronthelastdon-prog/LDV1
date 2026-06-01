import React from "react";
import { useTerminal } from "./hooks/useTerminal";
import Header from "./components/Header";
import Watchlist from "./components/Watchlist";
import TelemetryFeed from "./components/TelemetryLog";

export default function App() {
  const {
    prices,
    setups,
    telemetryLogs,
    activeAsset,
    setActiveAsset,
    metrics,
    hourlyStatus
  } = useTerminal();

  return (
    <div className="md:h-screen md:overflow-hidden bg-stone-950 text-stone-100 font-sans flex flex-col selection:bg-amber-500/20 selection:text-amber-400">
      
      {/* Page Header (with assets dropdown selection and live upper-right metrics state synced) */}
      <Header
        activeAsset={activeAsset}
        setActiveAsset={setActiveAsset}
        metricsStatus={metrics.status}
      />

      {/* Main Single-Screen Structural Layout Container */}
      <main className="flex-1 overflow-hidden min-h-0 flex flex-col">
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-6 p-6 max-w-7xl mx-auto w-full overflow-hidden min-h-0">
          
          {/* Left Big Panel: M5 Priority Watchlist (taking 5 cols on lg screens, no unnecessary scrollbars) */}
          <div className="md:col-span-5 h-full overflow-hidden flex flex-col min-h-0">
            <Watchlist 
              setups={setups} 
              activeAsset={activeAsset} 
              setActiveAsset={setActiveAsset} 
              prices={prices} 
            />
          </div>

          {/* Right Big Panel: H1 Hourly Surveillance Feed (taking 7 cols on lg screens, non-duplicate list of 13 assets with no static timestamps) */}
          <div className="md:col-span-7 h-full overflow-hidden flex flex-col min-h-0">
            <TelemetryFeed 
              hourlyStatus={hourlyStatus}
              prices={prices}
              logs={telemetryLogs}
            />
          </div>

        </div>
      </main>

      {/* Minimal responsive footer with no margin clutter */}
      <footer className="border-t border-stone-900 py-3 bg-stone-950 shrink-0 text-center select-none">
        <p className="text-[10px] font-mono text-stone-600 tracking-widest uppercase">
          LAST DON • EST SYNCHRONIZED ICT SURVEILLANCE INTERFACE
        </p>
      </footer>

    </div>
  );
}
