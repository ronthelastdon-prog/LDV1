import { useState, useEffect, useRef } from "react";
import { 
  AssetSymbol, 
  ASSETS, 
  LiquidityLevels, 
  LiquidityType, 
  SweepSetup, 
  TelemetryLog,
  SystemMetrics,
  SweepDirection
} from "../types";
import { BASE_PRICES, cachedLevels, updateCachedLevel, resetCachedLevels, generateInitialLevels } from "../derivService";
import { getCurrentESTDate, formatESTTime, getESTTradingDay } from "../utils/time";
import { playSound, sendNotification } from "../utils/audio";

export interface AssetHourlyStatus {
  status: "No Framework" | "Valid Sweep" | "0.70 Retraced" | "Invalid Setup";
  details: string;
  timeChecked: string;
  direction: SweepDirection | null;
  fib70: number | null;
  fib79: number | null;
  low: number | null;
  high: number | null;
}

export function useTerminal() {
  const [feedMode, setFeedMode] = useState<"real" | "demo">("real"); // Default to real connection
  const [prices, setPrices] = useState<Record<AssetSymbol, number>>(BASE_PRICES);
  const [prevPrices, setPrevPrices] = useState<Record<AssetSymbol, number>>(BASE_PRICES);
  const [setups, setSetups] = useState<SweepSetup[]>([]);
  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryLog[]>([]);
  const [activeAsset, setActiveAsset] = useState<AssetSymbol>("R_10");
  const [levels, setLevels] = useState<Record<AssetSymbol, LiquidityLevels>>(cachedLevels);
  const [customAppId, setCustomAppId] = useState<string>("1089");
  
  // Real-time hourly status state for each and every asset - keeps it clean and non-duplicate
  const [hourlyStatus, setHourlyStatus] = useState<Record<AssetSymbol, AssetHourlyStatus>>(() => {
    const initial = {} as Record<AssetSymbol, AssetHourlyStatus>;
    const nowStr = formatESTTime(getCurrentESTDate());
    Object.keys(ASSETS).forEach((sym) => {
      initial[sym as AssetSymbol] = {
        status: "No Framework",
        details: "Awaiting H1 candle completion.",
        timeChecked: nowStr,
        direction: null,
        fib70: null,
        fib79: null,
        low: null,
        high: null
      };
    });
    return initial;
  });

  const [metrics, setMetrics] = useState<SystemMetrics>({
    status: "disconnected",
    latency: 0,
    dataFreshness: 0,
    tickCount: 0,
    feedMode: "real"
  });

  // Keep refs of key state variables to avoid stale closures in listeners
  const pricesRef = useRef<Record<AssetSymbol, number>>(BASE_PRICES);
  const setupsRef = useRef<SweepSetup[]>([]);
  const levelsRef = useRef<Record<AssetSymbol, LiquidityLevels>>(cachedLevels);
  const feedModeRef = useRef<"real" | "demo">("real");
  const metricsRef = useRef<SystemMetrics>(metrics);
  const hourlyStatusRef = useRef<Record<AssetSymbol, AssetHourlyStatus>>(hourlyStatus);
  const lastResetTradingDayRef = useRef<string>(getESTTradingDay(getCurrentESTDate()));

  pricesRef.current = prices;
  setupsRef.current = setups;
  levelsRef.current = levels;
  feedModeRef.current = feedMode;
  metricsRef.current = metrics;
  hourlyStatusRef.current = hourlyStatus;

  // Track real candle values (Accumulation H1 boundaries)
  const currentH1Candles = useRef<Record<AssetSymbol, { o: number; h: number; l: number; c: number; startHour: number }>>({} as any);
  const socketRef = useRef<WebSocket | null>(null);
  const lastTickTime = useRef<number>(Date.now());

  // Initialize candle slots
  useEffect(() => {
    const now = getCurrentESTDate();
    const currHour = now.getHours();
    Object.keys(ASSETS).forEach((sym) => {
      const p = BASE_PRICES[sym as AssetSymbol];
      currentH1Candles.current[sym as AssetSymbol] = { o: p, h: p, l: p, c: p, startHour: currHour };
    });
  }, []);

  const handleLevelChange = (symbol: AssetSymbol, type: LiquidityType, value: number) => {
    updateCachedLevel(symbol, type, value);
    setLevels({ ...cachedLevels });
  };

  const handleResetLevels = () => {
    resetCachedLevels();
    setLevels({ ...cachedLevels });
    addSystemLog(`Terminal levels reset successfully.`);
  };

  // Log entry helper
  const addTelemetry = (
    symbol: AssetSymbol,
    type: "SWEEP_DETECTED" | "ZONE_TAGGED" | "M5_VALIDATION" | "INVALIDATION" | "EXPIRED",
    message: string,
    direction: SweepDirection,
    score?: number
  ) => {
    const estTime = formatESTTime(getCurrentESTDate());
    const newLog: TelemetryLog = {
      id: `${symbol}-${type}-${Date.now()}-${Math.random()}`,
      timestamp: estTime,
      symbol,
      type,
      message,
      score,
      direction
    };
    
    setTelemetryLogs((prev) => {
      // Discard duplicate/redundant logs - keep feed neat and pristine
      const isDuplicate = prev.some(l => l.symbol === symbol && l.type === type && l.message === message);
      if (isDuplicate) return prev;
      return [newLog, ...prev].slice(0, 50);
    });
  };

  const addSystemLog = (msg: string) => {
    const estTime = formatESTTime(getCurrentESTDate());
    setTelemetryLogs((prev) => [
      {
        id: `sys-${Date.now()}-${Math.random()}`,
        timestamp: estTime,
        symbol: "R_10" as AssetSymbol,
        type: "SWEEP_DETECTED",
        message: `SYSTEM: ${msg}`,
        direction: "bullish",
        score: 0
      },
      ...prev
    ].slice(0, 50));
  };

  const triggerAlert = (type: "sweep" | "tagged" | "confirmed" | "invalidated" | "expired", title: string, body: string) => {
    playSound(type);
    sendNotification(title, body);
  };

  /**
   * INTRINSIC RULE VALIDATOR FOR SWEEPS
   * Strictly prevents mistaking Bullish sweeps in place of Bearish sweeps or vice-versa.
   * Runs an explicit, secure validation step against levels structure.
   */
  const evaluateH1CandleSweep = (symbol: AssetSymbol, candle: { o: number; h: number; l: number; c: number }): {
    direction: SweepDirection;
    sweptLevel: LiquidityType;
    levelVal: number;
    score: number;
  } | null => {
    const assetLevels = levelsRef.current[symbol];
    if (!assetLevels) return null;

    // Define level priority scoring
    const scoreMap: Record<LiquidityType, number> = {
      PDH: 100, PDL: 100,
      PWH: 90,  PWL: 90,
      PMH: 85,  PML: 85,
      PSH: 75,  PSL: 75,
      PH1: 60,  PL1: 60
    };

    // Bearish Sweep: Candidate sweeps a High Level (PDH, PWH, PMH, PSH, PH1)
    // Candle high must violate the level, candle close must remain strictly inside/below the level!
    const activeHighs: { type: LiquidityType; val: number }[] = [];
    if (assetLevels.PDH) activeHighs.push({ type: "PDH", val: assetLevels.PDH });
    if (assetLevels.PWH) activeHighs.push({ type: "PWH", val: assetLevels.PWH });
    if (assetLevels.PMH) activeHighs.push({ type: "PMH", val: assetLevels.PMH });
    if (assetLevels.PSH) activeHighs.push({ type: "PSH", val: assetLevels.PSH });
    if (assetLevels.PH1) activeHighs.push({ type: "PH1", val: assetLevels.PH1 });

    const sweptHighs = activeHighs
      .filter((l) => candle.h > l.val && candle.c < l.val)
      .map((l) => ({ ...l, direction: "bearish" as SweepDirection }));

    // Bullish Sweep: Candidate sweeps a Low Level (PDL, PWL, PML, PSL, PL1)
    // Candle low must violate the level, candle close must remain strictly inside/above the level!
    const activeLows: { type: LiquidityType; val: number }[] = [];
    if (assetLevels.PDL) activeLows.push({ type: "PDL", val: assetLevels.PDL });
    if (assetLevels.PWL) activeLows.push({ type: "PWL", val: assetLevels.PWL });
    if (assetLevels.PML) activeLows.push({ type: "PML", val: assetLevels.PML });
    if (assetLevels.PSL) activeLows.push({ type: "PSL", val: assetLevels.PSL });
    if (assetLevels.PL1) activeLows.push({ type: "PL1", val: assetLevels.PL1 });

    const sweptLows = activeLows
      .filter((l) => candle.l < l.val && candle.c > l.val)
      .map((l) => ({ ...l, direction: "bullish" as SweepDirection }));

    if (sweptHighs.length > 0 && sweptLows.length > 0) {
      // In extreme case where both levels are swept, prioritize the highest scoring setup
      const bestHigh = sweptHighs.reduce((prev, curr) => scoreMap[curr.type] > scoreMap[prev.type] ? curr : prev);
      const bestLow = sweptLows.reduce((prev, curr) => scoreMap[curr.type] > scoreMap[prev.type] ? curr : prev);
      
      if (scoreMap[bestHigh.type] >= scoreMap[bestLow.type]) {
        return {
          direction: "bearish",
          sweptLevel: bestHigh.type,
          levelVal: bestHigh.val,
          score: scoreMap[bestHigh.type]
        };
      } else {
        return {
          direction: "bullish",
          sweptLevel: bestLow.type,
          levelVal: bestLow.val,
          score: scoreMap[bestLow.type]
        };
      }
    } else if (sweptHighs.length > 0) {
      const bestHigh = sweptHighs.reduce((prev, curr) => scoreMap[curr.type] > scoreMap[prev.type] ? curr : prev);
      return {
        direction: "bearish",
        sweptLevel: bestHigh.type,
        levelVal: bestHigh.val,
        score: scoreMap[bestHigh.type]
      };
    } else if (sweptLows.length > 0) {
      const bestLow = sweptLows.reduce((prev, curr) => scoreMap[curr.type] > scoreMap[prev.type] ? curr : prev);
      return {
        direction: "bullish",
        sweptLevel: bestLow.type,
        levelVal: bestLow.val,
        score: scoreMap[bestLow.type]
      };
    }

    return null;
  };

  /**
   * ENGAGE EXPLICIT H1 CANDLE BOUNDARY SYSTEM
   */
  const finalizeH1Candle = (symbol: AssetSymbol, candle: { o: number; h: number; l: number; c: number }) => {
    const sweepResult = evaluateH1CandleSweep(symbol, candle);
    const nowStr = formatESTTime(getCurrentESTDate());

    if (sweepResult) {
      const { direction, sweptLevel, levelVal, score } = sweepResult;
      
      // Calculate precise Fibonacci zones anchored on extreme Low and High of the sweeps candle
      const range = candle.h - candle.l;
      let fib70 = 0;
      let fib79 = 0;

      if (direction === "bullish") {
        fib70 = candle.h - 0.70 * range;
        fib79 = candle.h - 0.79 * range;
      } else {
        fib70 = candle.l + 0.70 * range;
        fib79 = candle.l + 0.79 * range;
      }

      const setupId = `${symbol}-${Date.now()}`;
      const newSetup: SweepSetup = {
        id: setupId,
        symbol,
        direction,
        sweepTime: nowStr,
        sweepTimestamp: Date.now(),
        sweepCandleHigh: candle.h,
        sweepCandleLow: candle.l,
        sweepCandleClose: candle.c,
        sweptLevels: [{ level: sweptLevel, val: levelVal }],
        confidenceScore: score,
        fib70,
        fib79,
        status: "monitoring_retracement",
        currentPrice: candle.c,
        retracementProgress: 0
      };

      // Set the active monitoring setups list (Priority M5 watchlist)
      setSetups((prev) => [newSetup, ...prev.filter((s) => s.symbol !== symbol)]);

      // Update dedicated hourly telemetry state
      setHourlyStatus((prev) => ({
        ...prev,
        [symbol]: {
          status: "Valid Sweep",
          details: `Valid Sweep: Wait for retracement to 0.70 Fib at ${fib70.toFixed(2)}.`,
          timeChecked: nowStr,
          direction,
          fib70,
          fib79,
          low: candle.l,
          high: candle.h
        }
      }));

      addTelemetry(symbol, "SWEEP_DETECTED", `⚡ H1 Sweep Verified ($${sweptLevel}).`, direction, score);
      triggerAlert("sweep", "ICT H1 Sweep Verified", `${ASSETS[symbol].name} verified a legitimate H1 liquidity sweep.`);
    } else {
      // In case there is an active sweep occurring on intermediate tickers but this candle close doesn't yield setup,
      // reset to "No Framework"
      setHourlyStatus((prev) => {
        const curr = prev[symbol];
        if (curr.status === "Valid Sweep" || curr.status === "0.70 Retraced") {
          // Keep active sweeps running until expired or violated. Otherwise, if neutral hourly candle finishes:
          return prev;
        }
        return {
          ...prev,
          [symbol]: {
            status: "No Framework",
            details: "No Framework",
            timeChecked: nowStr,
            direction: null,
            fib70: null,
            fib79: null,
            low: null,
            high: null
          }
        };
      });
    }
  };

  /**
   * PROCESSS TCK FEED TICKERS WITHOUT LAG
   */
  const processTick = (symbol: AssetSymbol, price: number, timestampMs: number) => {
    const prevMap = { ...pricesRef.current };
    const prevQuote = prevMap[symbol] || price;

    setPrices((prev) => ({ ...prev, [symbol]: price }));
    setPrevPrices((prev) => ({ ...prev, [symbol]: prevQuote }));

    setMetrics((m) => ({
      ...m,
      tickCount: m.tickCount + 1,
      dataFreshness: Date.now() - lastTickTime.current,
      status: feedModeRef.current === "real" ? "connected" : "connected"
    }));
    lastTickTime.current = Date.now();

    // Accumulating current H1 boundaries
    const h1 = currentH1Candles.current[symbol];
    if (h1) {
      h1.h = Math.max(h1.h, price);
      h1.l = Math.min(h1.l, price);
      h1.c = price;
    }

    // Evaluate setup retracements, zone entries, and extreme invalidations
    const activeSetup = setupsRef.current.find((s) => s.symbol === symbol && s.status !== "invalidated" && s.status !== "expired");
    const activeStatus = hourlyStatusRef.current[symbol];

    if (activeSetup && activeStatus && (activeStatus.status === "Valid Sweep" || activeStatus.status === "0.70 Retraced")) {
      const { direction, low, high, fib70, fib79 } = activeStatus;
      
      // 1. Invalidation Breaches check
      if (direction === "bullish" && low !== null && price < low) {
        // Violated the low of the sweep candle!
        setHourlyStatus((prev) => ({
          ...prev,
          [symbol]: {
            ...prev[symbol],
            status: "Invalid Setup",
            details: "Invalid Setup",
            timeChecked: formatESTTime(getCurrentESTDate())
          }
        }));

        setSetups((prevSetups) => prevSetups.map((s) => {
          if (s.symbol === symbol && s.status !== "invalidated") {
            return { ...s, status: "invalidated", invalidationTime: formatESTTime(getCurrentESTDate()) };
          }
          return s;
        }));

        addTelemetry(symbol, "INVALIDATION", `❌ Bullish Setup Violated. Sweep Low ($${low.toFixed(2)}) breached.`, "bullish");
        triggerAlert("invalidated", "Setup Violated", `${ASSETS[symbol].name} setup invalidated.`);
      } 
      else if (direction === "bearish" && high !== null && price > high) {
        // Violated the high of the sweep candle!
        setHourlyStatus((prev) => ({
          ...prev,
          [symbol]: {
            ...prev[symbol],
            status: "Invalid Setup",
            details: "Invalid Setup",
            timeChecked: formatESTTime(getCurrentESTDate())
          }
        }));

        setSetups((prevSetups) => prevSetups.map((s) => {
          if (s.symbol === symbol && s.status !== "invalidated") {
            return { ...s, status: "invalidated", invalidationTime: formatESTTime(getCurrentESTDate()) };
          }
          return s;
        }));

        addTelemetry(symbol, "INVALIDATION", `❌ Bearish Setup Violated. Sweep High ($${high.toFixed(2)}) breached.`, "bearish");
        triggerAlert("invalidated", "Setup Violated", `${ASSETS[symbol].name} setup invalidated.`);
      }
      
      // 2. Monitoring or confirming retracements zone
      else if (activeStatus.status === "Valid Sweep" && fib70 !== null && fib79 !== null && low !== null && high !== null) {
        
        // Progress percentage calculation
        let progress = 0;
        if (direction === "bullish") {
          // Bullish: Retracing downwards from sweeping high to 0.70 level
          progress = ((high - price) / (high - fib70)) * 100;
        } else {
          // Bearish: Retracing upwards from sweeping low to 0.70 level
          progress = ((price - low) / (fib70 - low)) * 100;
        }

        progress = Math.max(0, Math.min(100, progress));

        setSetups((prevSetups) => prevSetups.map((s) => {
          if (s.symbol === symbol && s.status === "monitoring_retracement") {
            return { ...s, retracementProgress: progress, currentPrice: price };
          }
          return s;
        }));

        // Tagged check
        const isZoneMitigated = direction === "bullish"
          ? price <= fib70 && price >= low
          : price >= fib70 && price <= high;

        if (isZoneMitigated) {
          // Retracement Zone Mitigated! Promote status and alert
          setHourlyStatus((prev) => ({
            ...prev,
            [symbol]: {
              ...prev[symbol],
              status: "0.70 Retraced",
              details: "0.70 Retraced",
              timeChecked: formatESTTime(getCurrentESTDate())
            }
          }));

          setSetups((prevSetups) => prevSetups.map((s) => {
            if (s.symbol === symbol && s.status === "monitoring_retracement") {
              return { 
                ...s, 
                status: "m5_prioritized", 
                retracementProgress: 100, 
                tagTime: formatESTTime(getCurrentESTDate()),
                currentPrice: price
              };
            }
            return s;
          }));

          addTelemetry(symbol, "ZONE_TAGGED", `🎯 0.70 Zone Mitigated ($${price.toFixed(2)}). Live entry triggered!`, direction);
          triggerAlert("tagged", "0.70 zone Mitigated", `${ASSETS[symbol].name} mitigated the 0.70 Fibonacci Level.`);
        }
      }
    }
  };

  /**
   * AUDITING 20:00 EST DAILY RESET REQUIREMENT
   * Trading days run to 20:00 EST, at which hour everything resets.
   */
  useEffect(() => {
    const checkESTResetClock = () => {
      const now = getCurrentESTDate();
      const currentTradingDay = getESTTradingDay(now);

      if (currentTradingDay !== lastResetTradingDayRef.current) {
        // Crossed 20:00 EST boundary!
        lastResetTradingDayRef.current = currentTradingDay;
        
        // Reset all assets status to "No Framework"
        const resetStr = formatESTTime(now);
        setHourlyStatus((prev) => {
          const cleared = {} as Record<AssetSymbol, AssetHourlyStatus>;
          Object.keys(prev).forEach((sym) => {
            cleared[sym as AssetSymbol] = {
              status: "No Framework",
              details: "Session Reset completed at 20:00 EST boundary.",
              timeChecked: resetStr,
              direction: null,
              fib70: null,
              fib79: null,
              low: null,
              high: null
            };
          });
          return cleared;
        });

        // Expire setup monitors
        setSetups([]);
        addSystemLog(`M5 Priority watch list cleared. Session boundaries reset successfully at 20:00 EST.`);
      }
    };

    const interval = setInterval(checkESTResetClock, 2000);
    return () => clearInterval(interval);
  }, []);

  /**
   * WEBSOCKET CONNECTION ENGINE (DERIV REAL TIME)
   */
  useEffect(() => {
    if (feedMode !== "real") {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      return;
    }

    let isSubscribed = true;
    let pulseInterval: any;

    const connectWS = () => {
      if (!isSubscribed) return;
      setMetrics((m) => ({ ...m, status: "connecting" }));

      const url = `wss://ws.derivws.com/websockets/v3?app_id=${customAppId}`;
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        if (!isSubscribed) return;
        setMetrics((m) => ({ ...m, status: "connected" }));
        addSystemLog(`Connected to low-latency Deriv WS.`);

        // Subscribe to ticks
        Object.keys(ASSETS).forEach((sym) => {
          ws.send(JSON.stringify({ ticks: sym }));
        });

        pulseInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            const start = Date.now();
            ws.send(JSON.stringify({ ping: 1 }));
            ws.onmessage = (e) => {
              const res = JSON.parse(e.data);
              if (res.msg_type === "ping") {
                setMetrics((m) => ({ ...m, latency: Date.now() - start }));
              } else {
                handleWSMessage(e);
              }
            };
          }
        }, 12000);
      };

      const handleWSMessage = (event: MessageEvent) => {
        try {
          const res = JSON.parse(event.data);
          if (res.msg_type === "tick") {
            const tick = res.tick;
            if (tick) {
              const symbol = tick.symbol as AssetSymbol;
              const price = parseFloat(tick.quote);
              const epochMs = parseInt(tick.epoch) * 1000;
              processTick(symbol, price, epochMs);
            }
          }
        } catch (e) {
          console.error(e);
        }
      };

      ws.onmessage = handleWSMessage;

      ws.onclose = () => {
        if (!isSubscribed) return;
        setMetrics((m) => ({ ...m, status: "disconnected" }));
        clearInterval(pulseInterval);
        
        // Reconnect helper
        setTimeout(() => {
          if (isSubscribed && feedModeRef.current === "real") {
            connectWS();
          }
        }, 5000);
      };

      ws.onerror = () => {
        setMetrics((m) => ({ ...m, status: "disconnected" }));
      };
    };

    connectWS();

    return () => {
      isSubscribed = false;
      clearInterval(pulseInterval);
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [feedMode, customAppId]);

  /**
   * HIGH-FIDELITY AUTOMATIC FLUID TICK EMULATOR (DEMO BACKUP MODE)
   * If real websocket feed is offline or user is simulating, runs fluid pricing
   */
  useEffect(() => {
    if (feedMode !== "demo") return;

    const interval = setInterval(() => {
      Object.keys(ASSETS).forEach((sym) => {
        const symbol = sym as AssetSymbol;
        const currentPrice = pricesRef.current[symbol];
        const basePrice = BASE_PRICES[symbol];
        
        const volatility = basePrice * 0.0006;
        const delta = (Math.random() - 0.5) * volatility;
        let finalPrice = currentPrice + delta;

        if (finalPrice > basePrice * 1.15) finalPrice -= volatility;
        if (finalPrice < basePrice * 0.85) finalPrice += volatility;

        processTick(symbol, finalPrice, Date.now());
      });
    }, 250);

    return () => clearInterval(interval);
  }, [feedMode]);

  /**
   * HIGH RESPONSIVE COMPRESSED CANDLE INTEGRATION (RUNS AUTOMATICALLY HOURLY ROLLOVERS)
   * Real Mode checks the real hour.
   * Demo Mode completes a simulated H1 candle every 60 seconds so you can watch setups complete in real-time!
   */
  useEffect(() => {
    const checkH1RolloverSystem = () => {
      const now = getCurrentESTDate();
      const currHour = now.getHours();

      if (feedModeRef.current === "real") {
        Object.keys(ASSETS).forEach((sym) => {
          const symbol = sym as AssetSymbol;
          const currentCandle = currentH1Candles.current[symbol];
          if (currentCandle && currentCandle.startHour !== currHour) {
            // Hour rolled over! Finalize the completed H1 candle and start next H1 candle
            const completed = { ...currentCandle };
            currentH1Candles.current[symbol] = {
              o: completed.c,
              h: completed.c,
              l: completed.c,
              c: completed.c,
              startHour: currHour
            };
            finalizeH1Candle(symbol, completed);
          }
        });
      }
    };

    // Monitor H1 real-time clock boundary clock every 1 second
    const timer = setInterval(checkH1RolloverSystem, 1000);
    return () => clearInterval(timer);
  }, [levels]);

  /**
   * DEMO HOUR COMPRESSION CLOCK
   * Generates a completed mock candle for selected indexes every 45s to make presentation rich and immediate
   */
  useEffect(() => {
    if (feedMode !== "demo") return;

    const demoCandleTimer = setInterval(() => {
      // Pick a random asset or active asset to finalize a mock H1 candle
      const symList = Object.keys(ASSETS) as AssetSymbol[];
      const chosen = Math.random() > 0.4 ? activeAsset : symList[Math.floor(Math.random() * symList.length)];
      
      const currentPrice = pricesRef.current[chosen];
      const assetLevels = levelsRef.current[chosen];
      
      const generateSweep = Math.random() > 0.35; // 65% chance to construct a valid setup
      let o = currentPrice;
      let h = currentPrice;
      let l = currentPrice;
      let c = currentPrice;

      if (generateSweep) {
        const isBullish = Math.random() > 0.5;
        if (isBullish && assetLevels.PDL) {
          // Sweeps Low level (PDL) and closes back above it
          l = assetLevels.PDL * 0.998;
          h = currentPrice * 1.004;
          c = assetLevels.PDL * 1.002;
        } else if (assetLevels.PDH) {
          // Sweeps High level (PDH) and closes back below it
          h = assetLevels.PDH * 1.002;
          l = currentPrice * 0.996;
          c = assetLevels.PDH * 0.998;
        }
      } else {
        // Neutral candle
        h = currentPrice * 1.001;
        l = currentPrice * 0.999;
        c = currentPrice;
      }

      finalizeH1Candle(chosen, { o, h, l, c });
    }, 45000);

    return () => clearInterval(demoCandleTimer);
  }, [feedMode, activeAsset]);

  /**
   * WATCHLIST RETRACEMENT EXPIRY TIMERS
   */
  useEffect(() => {
    const expiryTimer = setInterval(() => {
      const now = Date.now();
      setSetups((prev) => {
        let changed = false;
        const next = prev.map((setup) => {
          if (setup.status !== "monitoring_retracement") return setup;

          let hasExpired = false;
          if (feedModeRef.current === "demo") {
            hasExpired = (now - setup.sweepTimestamp) > 95000; // 95 seconds in compressed demo
          } else {
            // Expire setup if current timestamp passes the H1 start boundary + 2 hours
            const nextH1HourVal = Math.floor(setup.sweepTimestamp / 3600000) * 3600000;
            hasExpired = now > (nextH1HourVal + 7200000);
          }

          if (hasExpired) {
            changed = true;
            addTelemetry(setup.symbol, "EXPIRED", `⏱️ Expired limit. Failed to trigger 0.70 zone in real time.`, setup.direction);
            
            // Revert hourly label
            setHourlyStatus((statusPrev) => ({
              ...statusPrev,
              [setup.symbol]: {
                status: "No Framework",
                details: "Prior sweep expired: zone was never mitigated.",
                timeChecked: formatESTTime(getCurrentESTDate()),
                direction: null,
                fib70: null,
                fib79: null,
                low: null,
                high: null
              }
            }));

            return { ...setup, status: "expired" as const, expireTime: formatESTTime(getCurrentESTDate()) };
          }
          return setup;
        });

        return changed ? next : prev;
      });
    }, 3000);

    return () => clearInterval(expiryTimer);
  }, []);

  // Simple triggers for manual mock evaluation behind utilities
  const triggerManualSetup = (direction: SweepDirection) => {
    const symbol = activeAsset;
    const currentPrice = pricesRef.current[symbol];
    const assetLevels = levelsRef.current[symbol];

    let o = currentPrice;
    let h = currentPrice;
    let l = currentPrice;
    let c = currentPrice;

    if (direction === "bearish" && assetLevels.PDH) {
      h = assetLevels.PDH * 1.002;
      l = currentPrice * 0.995;
      c = assetLevels.PDH * 0.997;
    } else if (assetLevels.PDL) {
      l = assetLevels.PDL * 0.998;
      h = currentPrice * 1.005;
      c = assetLevels.PDL * 1.003;
    }

    finalizeH1Candle(symbol, { o, h, l, c });
    processTick(symbol, c, Date.now());
  };

  const forceRetracemetTag = () => {
    const active = setupsRef.current.find((s) => s.symbol === activeAsset && s.status === "monitoring_retracement");
    if (!active) return;

    // Direct push price straight to the middle zone of 0.70 - 0.79 zone
    const targetVal = active.direction === "bullish"
      ? active.fib70 - (active.fib70 - active.fib79) * 0.4
      : active.fib70 + (active.fib79 - active.fib70) * 0.4;

    processTick(activeAsset, targetVal, Date.now());
  };

  const forceM5Confirmation = () => {
    setSetups((prev) => prev.map((s) => {
      if (s.symbol === activeAsset && s.status === "m5_prioritized") {
        addTelemetry(activeAsset, "M5_VALIDATION", `🔥 M5 verified. Momentum displacement trade confirmed in 0.70 zone!`, s.direction);
        triggerAlert("confirmed", "M5 Signal Confirmed", `${ASSETS[activeAsset].name} momentum displacement print confirmed.`);
        return {
          ...s,
          status: "confirmed" as const,
          m5ConfirmTime: formatESTTime(getCurrentESTDate())
        };
      }
      return s;
    }));
  };

  const forceInvalidate = () => {
    const active = setupsRef.current.find((s) => s.symbol === activeAsset && (s.status === "monitoring_retracement" || s.status === "m5_prioritized"));
    if (!active) return;

    const badPrice = active.direction === "bullish"
      ? (active.sweepCandleLow - 1.50)
      : (active.sweepCandleHigh + 1.50);

    processTick(activeAsset, badPrice, Date.now());
  };

  return {
    feedMode,
    setFeedMode,
    prices,
    prevPrices,
    setups,
    telemetryLogs,
    activeAsset,
    setActiveAsset,
    levels,
    handleLevelChange,
    handleResetLevels,
    customAppId,
    setCustomAppId,
    metrics,
    hourlyStatus,
    
    // Injectable Manual Events
    triggerManualSetup,
    forceRetracemetTag,
    forceM5Confirmation,
    forceInvalidate
  };
}
