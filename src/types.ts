export type AssetSymbol = 
  | "R_10"
  | "R_25"
  | "R_50"
  | "R_75"
  | "R_100"
  | "1HZ10V"
  | "1HZ15V"
  | "1HZ25V"
  | "1HZ30V"
  | "1HZ50V"
  | "1HZ75V"
  | "1HZ90V"
  | "1HZ100V";

export interface AssetInfo {
  symbol: AssetSymbol;
  name: string;
}

export const ASSETS: Record<AssetSymbol, AssetInfo> = {
  R_10: { symbol: "R_10", name: "Volatility 10 Index" },
  R_25: { symbol: "R_25", name: "Volatility 25 Index" },
  R_50: { symbol: "R_50", name: "Volatility 50 Index" },
  R_75: { symbol: "R_75", name: "Volatility 75 Index" },
  R_100: { symbol: "R_100", name: "Volatility 100 Index" },
  "1HZ10V": { symbol: "1HZ10V", name: "Volatility 10 (1s) Index" },
  "1HZ15V": { symbol: "1HZ15V", name: "Volatility 15 (1s) Index" },
  "1HZ25V": { symbol: "1HZ25V", name: "Volatility 25 (1s) Index" },
  "1HZ30V": { symbol: "1HZ30V", name: "Volatility 30 (1s) Index" },
  "1HZ50V": { symbol: "1HZ50V", name: "Volatility 50 (1s) Index" },
  "1HZ75V": { symbol: "1HZ75V", name: "Volatility 75 (1s) Index" },
  "1HZ90V": { symbol: "1HZ90V", name: "Volatility 90 (1s) Index" },
  "1HZ100V": { symbol: "1HZ100V", name: "Volatility 100 (1s) Index" },
};

export type LiquidityType = 
  | "PDH"  // Previous Day High (100 pts)
  | "PDL"  // Previous Day Low (100 pts)
  | "PWH"  // Previous Week High (90 pts)
  | "PWL"  // Previous Week Low (90 pts)
  | "PMH"  // Previous Month High (85 pts)
  | "PML"  // Previous Month Low (85 pts)
  | "PSH"  // Previous Session High H4 (75 pts)
  | "PSL"  // Previous Session Low H4 (75 pts)
  | "PH1"  // Previous H1 High (60 pts)
  | "PL1"; // Previous H1 Low (60 pts)

export interface LiquidityLevels {
  PDH?: number;
  PDL?: number;
  PWH?: number;
  PWL?: number;
  PMH?: number;
  PML?: number;
  PSH?: number; // H4 High
  PSL?: number; // H4 Low
  PH1?: number; // H1 High
  PL1?: number; // H1 Low
}

export type SweepDirection = "bullish" | "bearish";

export interface SweepSetup {
  id: string; // symbol + timestamp
  symbol: AssetSymbol;
  direction: SweepDirection;
  sweepTime: string; // EST string
  sweepTimestamp: number; // epoch ms
  sweepCandleHigh: number;
  sweepCandleLow: number;
  sweepCandleClose: number;
  sweptLevels: { level: LiquidityType; val: number }[];
  confidenceScore: number;
  
  // Fib Levels
  fib70: number; // 0.70 level
  fib79: number; // 0.79 level
  
  // Status tracking
  status: "monitoring_retracement" | "m5_prioritized" | "confirmed" | "invalidated" | "expired";
  currentPrice: number;
  retracementProgress: number; // 0 to 100 percent
  tagTime?: string;
  m5ConfirmTime?: string;
  invalidationTime?: string;
  expireTime?: string;
}

export type TelemetryType = 
  | "SWEEP_DETECTED"
  | "ZONE_TAGGED" // 0.70 Tagged
  | "M5_VALIDATION"
  | "INVALIDATION"
  | "EXPIRED";

export interface TelemetryLog {
  id: string;
  timestamp: string; // EST HH:MM:SS
  symbol: AssetSymbol;
  type: TelemetryType;
  message: string;
  score?: number;
  direction: SweepDirection;
}

export interface SystemMetrics {
  status: "connected" | "disconnected" | "connecting";
  latency: number; // ms
  dataFreshness: number; // ms since last update
  tickCount: number;
  feedMode: "real" | "demo";
}
