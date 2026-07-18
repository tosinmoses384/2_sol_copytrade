import {
  Connection,
  PublicKey,
  ParsedTransactionWithMeta,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { TradeSignal } from "../strategy/filters";

type SignalCallback = (signal: TradeSignal) => void;

/**
 * Monitors leader wallets for swap/trade transactions on Solana.
 * Uses WebSocket subscriptions for real-time detection.
 */
export class WalletMonitor {
  private connection: Connection;
  private leaderWallets: PublicKey[];
  private onSignal: SignalCallback;
  private subscriptionIds: number[] = [];
  private isRunning = false;

  // Known DEX program IDs
  private static readonly DEX_PROGRAMS = new Set([
    "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4", // Jupiter v6
    "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8", // Raydium AMM
    "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc", // Orca Whirlpools
    "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK", // Raydium CLMM
  ]);

  constructor(
    connection: Connection,
    leaderWallets: PublicKey[],
    onSignal: SignalCallback
  ) {
    this.connection = connection;
    this.leaderWallets = leaderWallets;
    this.onSignal = onSignal;
  }

  /**
   * Start monitoring all leader wallets via WebSocket subscriptions.
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.warn("[Monitor] Already running");
      return;
    }

    this.isRunning = true;
    console.log(
      `[Monitor] Starting — watching ${this.leaderWallets.length} leader wallet(s)`
    );

    for (const wallet of this.leaderWallets) {
      const subId = this.connection.onAccountChange(
        wallet,
        async () => {
          await this.checkRecentTransactions(wallet);
        },
        "confirmed"
      );

      this.subscriptionIds.push(subId);
      console.log(
        `[Monitor] Subscribed to wallet: ${wallet.toBase58().slice(0, 8)}...`
      );
    }
  }

  /**
   * Stop all WebSocket subscriptions.
   */
  async stop(): Promise<void> {
    this.isRunning = false;

    for (const subId of this.subscriptionIds) {
      await this.connection.removeAccountChangeListener(subId);
    }

    this.subscriptionIds = [];
    console.log("[Monitor] Stopped all subscriptions");
  }

  /**
   * Check recent transactions of a leader wallet for swap activity.
   */
  private async checkRecentTransactions(wallet: PublicKey): Promise<void> {
    try {
      const signatures = await this.connection.getSignaturesForAddress(
        wallet,
        { limit: 5 },
        "confirmed"
      );

      for (const sigInfo of signatures) {
        // Only process transactions from the last 30 seconds
        const txAge =
          Date.now() / 1000 - (sigInfo.blockTime || Date.now() / 1000);
        if (txAge > 30) continue;

        const tx = await this.connection.getParsedTransaction(
          sigInfo.signature,
          {
            maxSupportedTransactionVersion: 0,
          }
        );

        if (!tx) continue;

        const signal = this.parseSwapTransaction(tx, wallet, sigInfo.signature);
        if (signal) {
          console.log(
            `[Monitor] Swap detected from ${wallet.toBase58().slice(0, 8)}... | ` +
              `${signal.side.toUpperCase()} | token: ${signal.tokenMint.slice(0, 8)}...`
          );
          this.onSignal(signal);
        }
      }
    } catch (err) {
      console.error(
        `[Monitor] Error checking transactions for ${wallet.toBase58().slice(0, 8)}...`,
        err
      );
    }
  }

  /**
   * Parse a transaction to detect if it's a DEX swap.
   * Extracts the trade signal (token, side, amount) from the instruction data.
   */
  private parseSwapTransaction(
    tx: ParsedTransactionWithMeta,
    leader: PublicKey,
    signature: string
  ): TradeSignal | null {
    if (!tx.meta || tx.meta.err) return null;

    const instructions = tx.transaction.message.instructions;

    // Check if any instruction interacts with a known DEX
    const isDexTx = instructions.some((ix) =>
      WalletMonitor.DEX_PROGRAMS.has(ix.programId.toBase58())
    );

    if (!isDexTx) return null;

    // Analyze token balance changes to determine trade direction
    const preBalances = tx.meta.preTokenBalances || [];
    const postBalances = tx.meta.postTokenBalances || [];

    // Find token accounts owned by the leader
    const leaderKey = leader.toBase58();

    let tokenMint = "";
    let side: "buy" | "sell" = "buy";
    let amountIn = 0;

    for (const post of postBalances) {
      if (post.owner !== leaderKey) continue;

      const pre = preBalances.find(
        (p) => p.accountIndex === post.accountIndex
      );

      const preAmount = pre
        ? parseFloat(pre.uiTokenAmount.uiAmountString || "0")
        : 0;
      const postAmount = parseFloat(
        post.uiTokenAmount.uiAmountString || "0"
      );

      const diff = postAmount - preAmount;

      if (Math.abs(diff) > 0) {
        tokenMint = post.mint;
        side = diff > 0 ? "buy" : "sell";
        amountIn = Math.abs(diff);
        break;
      }
    }

    if (!tokenMint) return null;

    // Also calculate SOL amount from lamport balance changes
    const accountIndex = tx.transaction.message.accountKeys.findIndex(
      (key) => key.pubkey.toBase58() === leaderKey
    );

    if (accountIndex >= 0) {
      const solDiff =
        (tx.meta.postBalances[accountIndex] -
          tx.meta.preBalances[accountIndex]) /
        LAMPORTS_PER_SOL;

      // If SOL decreased, the leader spent SOL (buy token)
      // If SOL increased, the leader received SOL (sell token)
      if (Math.abs(solDiff) > 0.001 && !tokenMint) {
        side = solDiff < 0 ? "buy" : "sell";
      }
    }

    return {
      leaderWallet: leaderKey,
      tokenMint,
      side,
      amountIn,
      timestamp: Date.now(),
      txSignature: signature,
    };
  }

  /**
   * Add a new leader wallet to monitor.
   */
  async addLeader(wallet: PublicKey): Promise<void> {
    this.leaderWallets.push(wallet);

    if (this.isRunning) {
      const subId = this.connection.onAccountChange(
        wallet,
        async () => {
          await this.checkRecentTransactions(wallet);
        },
        "confirmed"
      );
      this.subscriptionIds.push(subId);
    }

    console.log(`[Monitor] Added leader: ${wallet.toBase58()}`);
  }

  /**
   * Get the list of currently monitored wallets.
   */
  getLeaders(): PublicKey[] {
    return [...this.leaderWallets];
  }
}
