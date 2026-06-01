import { 
  AssetSymbol, 
  ASSETS, 
  LiquidityLevels, 
  LiquidityType, 
  SweepSetup, 
  TelemetryLog,
  SystemMetrics,
  SweepDirection
} from "./types";
import { getCurrentESTDate, formatESTTime } from "./utils/time";

// Hardcoded baseline average prices for 13 indices
export const BASE_PRICES: Record<AssetSymbol, number> = {
  R_10: 100,
  R_25: 250,
  R_50: 150,
  R_75: 500,
  R_100: 1000,
  "1HZ10V": 50,
  "1HZ15V": 80,
  "1HZ25V": 120,
  "1HZ30V": 300,
  "1HZ50V": 2500,
  "1HZ75V": 8500,
  "1HZ90V": 5500,
  "1HZ100V": 14000
};

// Generates baseline realistic liquidity levels for an index based on its base price
export function generateInitialLevels(symbol: AssetSymbol, pPrice?: number): LiquidityLevels {
  const price = pPrice || BASE_PRICES[symbol];
  // Spread levels above and below dynamically
  return {
    PDH: price * 1.015,
    PDL: price * 0.985,
    PWH: price * 1.03,
    PWL: price * 0.97,
    PMH: price * 1.05,
    PML: price * 0.95,
    PSH: price * 1.008, // H4 High
    PSL: price * 0.992, // H4 Low
    PH1: price * 1.003, // H1 High
    PL1: price * 0.997  // H1 Low
  };
}

// Map of reference table values for each of the 13 symbols
export let cachedLevels: Record<AssetSymbol, LiquidityLevels> = {} as any;
Object.keys(ASSETS).forEach((sym) => {
  cachedLevels[sym as AssetSymbol] = generateInitialLevels(sym as AssetSymbol);
});

export function getCachedLevels() {
  return cachedLevels;
}

export function updateCachedLevel(symbol: AssetSymbol, level: LiquidityType, val: number) {
  if (cachedLevels[symbol]) {
    cachedLevels[symbol][level] = val;
  }
}

// Reset all levels to standard baseline formula
export function resetCachedLevels() {
  Object.keys(ASSETS).forEach((sym) => {
    cachedLevels[sym as AssetSymbol] = generateInitialLevels(sym as AssetSymbol);
  });
}
