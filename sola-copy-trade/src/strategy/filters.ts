import { StrategyConfig } from "../config";

export interface TokenMarketData {
  symbol: string;
  mint: string;
  priceUsd: number;
  volume24hUsd: number;
  liquidityUsd: number;
  priceChange5m: number;
  priceChange1h: number;
  priceChange24h: number;
}

export interface TradeSignal {
  leaderWallet: string;
  tokenMint: string;
  side: "buy" | "sell";
  amountIn: number;
  timestamp: number;
  txSignature: string;
}

export interface FilterResult {
  pass: boolean;
  reason?: string;
  score: number;
}

/**
 * Checks if the token has sufficient liquidity to absorb our trade
 * without excessive slippage.
 */
export function liquidityFilter(
  marketData: TokenMarketData,
  config: StrategyConfig
): FilterResult {
  if (marketData.liquidityUsd < config.minLiquidityUsd) {
    return {
      pass: false,
      reason: `Liquidity $${marketData.liquidityUsd.toFixed(0)} < min $${config.minLiquidityUsd}`,
      score: 0,
    };
  }

  const liquidityRatio = marketData.liquidityUsd / config.minLiquidityUsd;
  const score = Math.min(liquidityRatio / 5, 1) * 100;

  return { pass: true, score };
}

/**
 * Validates that the token has enough 24h trading volume
 * to indicate genuine market interest.
 */
export function volumeFilter(
  marketData: TokenMarketData,
  config: StrategyConfig
): FilterResult {
  if (marketData.volume24hUsd < config.minVolumeUsd) {
    return {
      pass: false,
      reason: `Volume $${marketData.volume24hUsd.toFixed(0)} < min $${config.minVolumeUsd}`,
      score: 0,
    };
  }

  const volumeRatio = marketData.volume24hUsd / config.minVolumeUsd;
  const score = Math.min(volumeRatio / 10, 1) * 100;

  return { pass: true, score };
}

/**
 * Confirms that price momentum aligns with the trade direction.
 * For buys: short-term price should be trending up.
 * For sells: short-term price should be trending down.
 */
export function momentumFilter(
  marketData: TokenMarketData,
  side: "buy" | "sell"
): FilterResult {
  const { priceChange5m, priceChange1h } = marketData;

  if (side === "buy") {
    // For buys, we want positive short-term momentum
    if (priceChange5m < -5) {
      return {
        pass: false,
        reason: `Negative 5m momentum (${priceChange5m.toFixed(2)}%) conflicts with buy signal`,
        score: 0,
      };
    }

    const momentumScore =
      (Math.max(priceChange5m, 0) * 2 + Math.max(priceChange1h, 0)) / 3;
    return { pass: true, score: Math.min(momentumScore * 10, 100) };
  } else {
    // For sells, we want negative momentum (confirming exit)
    if (priceChange5m > 5) {
      return {
        pass: false,
        reason: `Positive 5m momentum (${priceChange5m.toFixed(2)}%) conflicts with sell signal`,
        score: 0,
      };
    }

    const momentumScore =
      (Math.abs(Math.min(priceChange5m, 0)) * 2 +
        Math.abs(Math.min(priceChange1h, 0))) /
      3;
    return { pass: true, score: Math.min(momentumScore * 10, 100) };
  }
}

/**
 * Detects potential rug-pull or honeypot tokens by checking
 * for suspicious price/volume patterns.
 */
export function safetyFilter(marketData: TokenMarketData): FilterResult {
  // Reject tokens with extreme price swings (potential rug)
  if (Math.abs(marketData.priceChange24h) > 90) {
    return {
      pass: false,
      reason: `Extreme 24h price change (${marketData.priceChange24h.toFixed(1)}%) — possible rug`,
      score: 0,
    };
  }

  // Reject tokens with near-zero liquidity
  if (marketData.liquidityUsd < 1000) {
    return {
      pass: false,
      reason: `Dangerously low liquidity ($${marketData.liquidityUsd.toFixed(0)})`,
      score: 0,
    };
  }

  return { pass: true, score: 80 };
}
