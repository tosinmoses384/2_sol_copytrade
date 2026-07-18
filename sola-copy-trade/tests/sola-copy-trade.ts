import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey, Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { expect } from "chai";

// Strategy engine unit tests
import { StrategyEngine } from "../src/strategy/engine";
import { TokenMarketData, TradeSignal } from "../src/strategy/filters";
import { calculateATR, PriceCandle } from "../src/strategy/risk";

describe("SolaCopyTrade", () => {
  // ========================================================================
  // On-chain program tests
  // ========================================================================
  describe("Solana Program", () => {
    const provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);

    it("initializes a copy-trade vault", async () => {
      // TODO: Deploy program and test vault initialization
      // This test will work once `anchor build && anchor deploy` succeeds
      console.log("Vault initialization test — pending program deployment");
    });

    it("records a trade on-chain", async () => {
      console.log("Trade recording test — pending program deployment");
    });

    it("updates strategy parameters", async () => {
      console.log("Strategy update test — pending program deployment");
    });

    it("prevents unauthorized access", async () => {
      console.log("Authorization test — pending program deployment");
    });
  });

  // ========================================================================
  // Strategy engine unit tests
  // ========================================================================
  describe("Strategy Engine", () => {
    const config = {
      maxPositionSol: 1.0,
      maxSlippageBps: 100,
      riskPerTradePct: 2.0,
      atrPeriod: 14,
      minLiquidityUsd: 10000,
      minVolumeUsd: 5000,
      momentumConfirmation: true,
    };

    const engine = new StrategyEngine(config);

    const validMarketData: TokenMarketData = {
      symbol: "TEST",
      mint: "TestToken111111111111111111111111111111111",
      priceUsd: 1.5,
      volume24hUsd: 50000,
      liquidityUsd: 100000,
      priceChange5m: 2.0,
      priceChange1h: 5.0,
      priceChange24h: 10.0,
    };

    const sampleSignal: TradeSignal = {
      leaderWallet: "Leader111111111111111111111111111111111111111",
      tokenMint: "TestToken111111111111111111111111111111111",
      side: "buy",
      amountIn: 1000000,
      timestamp: Date.now(),
      txSignature: "test-sig-123",
    };

    const sampleCandles: PriceCandle[] = Array.from({ length: 20 }, (_, i) => ({
      high: 1.5 + Math.random() * 0.2,
      low: 1.3 + Math.random() * 0.1,
      close: 1.4 + Math.random() * 0.15,
      timestamp: Date.now() - (20 - i) * 3600000,
    }));

    it("approves a trade with valid market data", async () => {
      const decision = await engine.evaluate(
        sampleSignal,
        validMarketData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      expect(decision.execute).to.be.true;
      expect(decision.compositeScore).to.be.greaterThan(0);
      expect(decision.riskParams).to.exist;
    });

    it("rejects trades with low liquidity", async () => {
      const lowLiqData = { ...validMarketData, liquidityUsd: 500 };
      const decision = await engine.evaluate(
        sampleSignal,
        lowLiqData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      expect(decision.execute).to.be.false;
      expect(decision.reason).to.include("liquidity");
    });

    it("rejects trades with low volume", async () => {
      const lowVolData = { ...validMarketData, volume24hUsd: 100 };
      const decision = await engine.evaluate(
        sampleSignal,
        lowVolData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      expect(decision.execute).to.be.false;
      expect(decision.reason).to.include("volume");
    });

    it("rejects potential rug-pull tokens", async () => {
      const rugData = { ...validMarketData, priceChange24h: -95 };
      const decision = await engine.evaluate(
        sampleSignal,
        rugData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      expect(decision.execute).to.be.false;
      expect(decision.reason).to.include("safety");
    });

    it("rejects buys with negative momentum", async () => {
      const bearishData = { ...validMarketData, priceChange5m: -10 };
      const decision = await engine.evaluate(
        sampleSignal,
        bearishData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      expect(decision.execute).to.be.false;
      expect(decision.reason).to.include("momentum");
    });

    it("calculates proper position sizing", async () => {
      const decision = await engine.evaluate(
        sampleSignal,
        validMarketData,
        sampleCandles,
        10 * LAMPORTS_PER_SOL
      );

      if (decision.riskParams) {
        expect(decision.riskParams.positionSizeLamports).to.be.greaterThan(0);
        expect(decision.riskParams.positionSizeLamports).to.be.at.most(
          1 * LAMPORTS_PER_SOL
        );
        expect(decision.riskParams.stopLossPct).to.be.greaterThan(0);
        expect(decision.riskParams.takeProfitPct).to.be.greaterThan(
          decision.riskParams.stopLossPct
        );
      }
    });
  });

  // ========================================================================
  // ATR calculation tests
  // ========================================================================
  describe("ATR Calculation", () => {
    it("calculates ATR correctly from candles", () => {
      const candles: PriceCandle[] = [
        { high: 10, low: 8, close: 9, timestamp: 1 },
        { high: 11, low: 9, close: 10, timestamp: 2 },
        { high: 12, low: 9.5, close: 11, timestamp: 3 },
        { high: 11.5, low: 10, close: 10.5, timestamp: 4 },
        { high: 13, low: 10.5, close: 12, timestamp: 5 },
      ];

      const atr = calculateATR(candles, 4);
      expect(atr).to.be.greaterThan(0);
      expect(atr).to.be.a("number");
    });

    it("returns 0 for insufficient data", () => {
      const atr = calculateATR([{ high: 10, low: 8, close: 9, timestamp: 1 }], 14);
      expect(atr).to.equal(0);
    });
  });
});
