import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { StrategyConfig } from "../config";

export interface RiskParams {
  positionSizeLamports: number;
  stopLossPct: number;
  takeProfitPct: number;
  maxSlippageBps: number;
}

export interface PriceCandle {
  high: number;
  low: number;
  close: number;
  timestamp: number;
}

/**
 * Calculate the Average True Range (ATR) from price candles.
 * ATR is a volatility indicator used to set dynamic stop-loss levels.
 */
export function calculateATR(candles: PriceCandle[], period: number): number {
  if (candles.length < 2) return 0;

  const trueRanges: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const current = candles[i];
    const prevClose = candles[i - 1].close;

    const tr = Math.max(
      current.high - current.low,
      Math.abs(current.high - prevClose),
      Math.abs(current.low - prevClose)
    );

    trueRanges.push(tr);
  }

  // Use the last `period` true ranges
  const relevantTRs = trueRanges.slice(-period);
  const atr =
    relevantTRs.reduce((sum, val) => sum + val, 0) / relevantTRs.length;

  return atr;
}

/**
 * Calculate position size based on account balance and risk parameters.
 * Uses the fixed-percentage risk model: risk a fixed % of account per trade.
 */
export function calculatePositionSize(
  accountBalanceLamports: number,
  config: StrategyConfig,
  atr: number,
  currentPrice: number
): number {
  const maxPositionLamports = config.maxPositionSol * LAMPORTS_PER_SOL;

  // Risk-based position sizing
  // Position = (Account * Risk%) / (ATR as % of price)
  const riskAmount =
    accountBalanceLamports * (config.riskPerTradePct / 100);
  const atrPct = currentPrice > 0 ? (atr / currentPrice) * 100 : 5;
  const riskBasedPosition =
    atrPct > 0 ? riskAmount / (atrPct / 100) : riskAmount;

  // Cap at the maximum allowed position size
  return Math.min(riskBasedPosition, maxPositionLamports);
}

/**
 * Determine stop-loss and take-profit levels based on ATR.
 * - Stop-loss: 1.5x ATR below entry (for buys)
 * - Take-profit: 2.5x ATR above entry (for buys)
 * This gives a risk:reward ratio of approximately 1:1.67.
 */
export function calculateRiskParams(
  accountBalanceLamports: number,
  config: StrategyConfig,
  candles: PriceCandle[],
  currentPrice: number
): RiskParams {
  const atr = calculateATR(candles, config.atrPeriod);

  const positionSizeLamports = calculatePositionSize(
    accountBalanceLamports,
    config,
    atr,
    currentPrice
  );

  // ATR-based stop-loss and take-profit
  const stopLossPct = currentPrice > 0 ? ((atr * 1.5) / currentPrice) * 100 : 3;
  const takeProfitPct =
    currentPrice > 0 ? ((atr * 2.5) / currentPrice) * 100 : 5;

  return {
    positionSizeLamports: Math.floor(positionSizeLamports),
    stopLossPct: Math.round(stopLossPct * 100) / 100,
    takeProfitPct: Math.round(takeProfitPct * 100) / 100,
    maxSlippageBps: config.maxSlippageBps,
  };
}
