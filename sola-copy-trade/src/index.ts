import { Connection, Keypair } from "@solana/web3.js";
import { loadConfig } from "./config";
import { StrategyEngine, TradeDecision } from "./strategy/engine";
import { WalletMonitor } from "./monitor/wallet-monitor";
import { TradeExecutor } from "./executor/trade-executor";
import { TradeSignal, TokenMarketData } from "./strategy/filters";
import { PriceCandle } from "./strategy/risk";

// Native SOL mint address
const SOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * SolaCopyTrade — Main Entry Point
 *
 * Orchestrates the wallet monitor, strategy engine, and trade executor
 * to provide autonomous copy trading on Solana.
 */
async function main() {
  console.log("==============================================");
  console.log("  SolaCopyTrade — Autonomous Copy Trading");
  console.log("  Built on Solana");
  console.log("==============================================\n");

  // Load configuration
  const config = loadConfig();
  console.log(`[Main] Cluster: ${config.cluster}`);
  console.log(`[Main] RPC: ${config.rpcUrl}`);
  console.log(`[Main] Leaders: ${config.leaderWallets.length} wallet(s)\n`);

  if (config.leaderWallets.length === 0) {
    console.error(
      "[Main] No leader wallets configured. Set LEADER_WALLETS in .env"
    );
    process.exit(1);
  }

  // Initialize connection
  const connection = new Connection(config.rpcUrl, {
    commitment: "confirmed",
    wsEndpoint: config.wsUrl,
  });

  // Load payer keypair (in production, use a secure key management solution)
  // For devnet testing, generate a temporary keypair
  const payer = Keypair.generate();
  console.log(`[Main] Payer wallet: ${payer.publicKey.toBase58()}`);
  console.log(
    "[Main] NOTE: Fund this wallet on devnet using `solana airdrop`\n"
  );

  // Initialize components
  const strategyEngine = new StrategyEngine(config.strategy);
  const executor = new TradeExecutor(connection, payer);
  const tradeLog: TradeDecision[] = [];

  // Signal handler — called when the monitor detects a leader's trade
  const handleSignal = async (signal: TradeSignal) => {
    console.log(`\n[Signal] New trade detected from leader`);
    console.log(
      `  Token: ${signal.tokenMint} | Side: ${signal.side} | Amount: ${signal.amountIn}`
    );

    try {
      // Fetch market data for the token (placeholder — integrate with Birdeye/Jupiter)
      const marketData = await fetchMarketData(signal.tokenMint);

      if (!marketData) {
        console.log("[Signal] Could not fetch market data — skipping");
        return;
      }

      // Fetch price candles for ATR calculation
      const candles = await fetchPriceCandles(signal.tokenMint);

      // Get account balance
      const balance = await executor.getBalance();

      // Run through strategy engine
      const decision = await strategyEngine.evaluate(
        signal,
        marketData,
        candles,
        balance
      );

      tradeLog.push(decision);

      if (!decision.execute) {
        console.log(`[Strategy] REJECTED — ${decision.reason}`);
        console.log(`  Composite score: ${decision.compositeScore}`);
        return;
      }

      console.log(`[Strategy] APPROVED — Score: ${decision.compositeScore}`);
      console.log(
        `  Position: ${decision.riskParams!.positionSizeLamports} lamports`
      );
      console.log(`  Stop-loss: ${decision.riskParams!.stopLossPct}%`);
      console.log(`  Take-profit: ${decision.riskParams!.takeProfitPct}%`);

      // Execute the trade
      const inputMint = signal.side === "buy" ? SOL_MINT : signal.tokenMint;
      const outputMint = signal.side === "buy" ? signal.tokenMint : SOL_MINT;

      const result = await executor.executeSwap(
        inputMint,
        outputMint,
        decision.riskParams!.positionSizeLamports,
        decision.riskParams!
      );

      if (result.success) {
        console.log(`[Executor] Trade executed: ${result.txSignature}`);
      } else {
        console.log(`[Executor] Trade failed: ${result.error}`);
      }
    } catch (err) {
      console.error("[Signal] Error processing signal:", err);
    }
  };

  // Initialize and start the wallet monitor
  const monitor = new WalletMonitor(
    connection,
    config.leaderWallets,
    handleSignal
  );

  // Graceful shutdown
  process.on("SIGINT", async () => {
    console.log("\n[Main] Shutting down...");
    await monitor.stop();
    console.log(`[Main] Total signals processed: ${tradeLog.length}`);
    console.log(
      `[Main] Trades executed: ${tradeLog.filter((d) => d.execute).length}`
    );
    process.exit(0);
  });

  // Start monitoring
  await monitor.start();
  console.log("\n[Main] SolaCopyTrade is running. Press Ctrl+C to stop.\n");
}

/**
 * Fetch market data for a token.
 * TODO: Integrate with Birdeye API or Jupiter Price API for real data.
 */
async function fetchMarketData(
  tokenMint: string
): Promise<TokenMarketData | null> {
  // Placeholder — in production, fetch from Birdeye/Jupiter
  // Example: https://public-api.birdeye.so/defi/token_overview?address=${tokenMint}
  console.log(`[Data] Fetching market data for ${tokenMint.slice(0, 8)}...`);

  return {
    symbol: "UNKNOWN",
    mint: tokenMint,
    priceUsd: 0,
    volume24hUsd: 0,
    liquidityUsd: 0,
    priceChange5m: 0,
    priceChange1h: 0,
    priceChange24h: 0,
  };
}

/**
 * Fetch price candles for ATR calculation.
 * TODO: Integrate with Birdeye API for OHLCV data.
 */
async function fetchPriceCandles(
  tokenMint: string
): Promise<PriceCandle[]> {
  // Placeholder — in production, fetch from Birdeye OHLCV endpoint
  console.log(`[Data] Fetching price candles for ${tokenMint.slice(0, 8)}...`);
  return [];
}

// Run
main().catch((err) => {
  console.error("[Main] Fatal error:", err);
  process.exit(1);
});
