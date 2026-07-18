import { PublicKey, Cluster } from "@solana/web3.js";
import * as dotenv from "dotenv";

dotenv.config();

export interface StrategyConfig {
  maxPositionSol: number;
  maxSlippageBps: number;
  riskPerTradePct: number;
  atrPeriod: number;
  minLiquidityUsd: number;
  minVolumeUsd: number;
  momentumConfirmation: boolean;
}

export interface AppConfig {
  rpcUrl: string;
  wsUrl: string;
  cluster: Cluster;
  leaderWallets: PublicKey[];
  strategy: StrategyConfig;
}

function parseLeaderWallets(raw: string | undefined): PublicKey[] {
  if (!raw || raw.trim() === "") return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => new PublicKey(s));
}

export function loadConfig(): AppConfig {
  const rpcUrl =
    process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
  const wsUrl =
    process.env.SOLANA_WS_URL || "wss://api.devnet.solana.com";

  return {
    rpcUrl,
    wsUrl,
    cluster: rpcUrl.includes("devnet") ? "devnet" : "mainnet-beta",
    leaderWallets: parseLeaderWallets(process.env.LEADER_WALLETS),
    strategy: {
      maxPositionSol: parseFloat(process.env.MAX_POSITION_SIZE_SOL || "1.0"),
      maxSlippageBps: parseInt(process.env.MAX_SLIPPAGE_BPS || "100", 10),
      riskPerTradePct: parseFloat(process.env.RISK_PER_TRADE_PCT || "2.0"),
      atrPeriod: parseInt(process.env.ATR_PERIOD || "14", 10),
      minLiquidityUsd: parseFloat(
        process.env.MIN_LIQUIDITY_USD || "10000"
      ),
      minVolumeUsd: parseFloat(process.env.MIN_VOLUME_USD || "5000"),
      momentumConfirmation: process.env.MOMENTUM_CONFIRMATION !== "false",
    },
  };
}
