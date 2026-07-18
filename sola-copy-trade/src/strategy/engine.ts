import { StrategyConfig } from "../config";
import {
  TradeSignal,
  TokenMarketData,
  FilterResult,
  liquidityFilter,
  volumeFilter,
  momentumFilter,
  safetyFilter,
} from "./filters";
import { RiskParams, PriceCandle, calculateRiskParams } from "./risk";

export interface TradeDecision {
  execute: boolean;
  signal: TradeSignal;
  riskParams?: RiskParams;
  filters: Record<string, FilterResult>;
  compositeScore: number;
  reason?: string;
}

const MINIMUM_COMPOSITE_SCORE = 50;

/**
 * Core strategy engine that evaluates trade signals from leader wallets.
 * Applies a multi-filter pipeline and risk management before approving trades.
 */
export class StrategyEngine {
  private config: StrategyConfig;

  constructor(config: StrategyConfig) {
    this.config = config;
  }

  /**
   * Evaluate a trade signal through the full filter pipeline.
   * Returns a decision with risk parameters if approved.
   */
  async evaluate(
    signal: TradeSignal,
    marketData: TokenMarketData,
    candles: PriceCandle[],
    accountBalanceLamports: number
  ): Promise<TradeDecision> {
    const filters: Record<string, FilterResult> = {};

    // Run all filters
    filters.safety = safetyFilter(marketData);
    filters.liquidity = liquidityFilter(marketData, this.config);
    filters.volume = volumeFilter(marketData, this.config);

    if (this.config.momentumConfirmation) {
      filters.momentum = momentumFilter(marketData, signal.side);
    }

    // Check for hard rejections (any filter failing = no trade)
    const failedFilter = Object.entries(filters).find(
      ([, result]) => !result.pass
    );

    if (failedFilter) {
      const [filterName, result] = failedFilter;
      return {
        execute: false,
        signal,
        filters,
        compositeScore: 0,
        reason: `Failed ${filterName} filter: ${result.reason}`,
      };
    }

    // Calculate composite score (weighted average of all filter scores)
    const weights: Record<string, number> = {
      safety: 0.3,
      liquidity: 0.25,
      volume: 0.2,
      momentum: 0.25,
    };

    let totalWeight = 0;
    let weightedScore = 0;

    for (const [name, result] of Object.entries(filters)) {
      const weight = weights[name] || 0.1;
      weightedScore += result.score * weight;
      totalWeight += weight;
    }

    const compositeScore =
      totalWeight > 0 ? Math.round(weightedScore / totalWeight) : 0;

    // Reject if composite score is too low
    if (compositeScore < MINIMUM_COMPOSITE_SCORE) {
      return {
        execute: false,
        signal,
        filters,
        compositeScore,
        reason: `Composite score ${compositeScore} < minimum ${MINIMUM_COMPOSITE_SCORE}`,
      };
    }

    // Calculate risk-adjusted position size and levels
    const riskParams = calculateRiskParams(
      accountBalanceLamports,
      this.config,
      candles,
      marketData.priceUsd
    );

    return {
      execute: true,
      signal,
      riskParams,
      filters,
      compositeScore,
    };
  }

  /**
   * Update strategy configuration at runtime.
   */
  updateConfig(newConfig: Partial<StrategyConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  getConfig(): StrategyConfig {
    return { ...this.config };
  }
}
