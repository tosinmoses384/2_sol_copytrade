import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
  sendAndConfirmTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { RiskParams } from "../strategy/risk";

export interface TradeResult {
  success: boolean;
  txSignature?: string;
  amountIn: number;
  amountOut: number;
  slippageBps: number;
  error?: string;
}

/**
 * Executes approved trades on Solana DEXs via Jupiter aggregator.
 * Handles swap routing, slippage protection, and transaction submission.
 */
export class TradeExecutor {
  private connection: Connection;
  private payer: Keypair;
  private jupiterApiUrl: string;

  constructor(connection: Connection, payer: Keypair) {
    this.connection = connection;
    this.payer = payer;
    this.jupiterApiUrl = "https://quote-api.jup.ag/v6";
  }

  /**
   * Execute a swap trade via Jupiter aggregator.
   */
  async executeSwap(
    inputMint: string,
    outputMint: string,
    amountLamports: number,
    riskParams: RiskParams
  ): Promise<TradeResult> {
    try {
      console.log(
        `[Executor] Preparing swap: ${inputMint.slice(0, 8)}... -> ${outputMint.slice(0, 8)}...`
      );
      console.log(
        `[Executor] Amount: ${amountLamports / LAMPORTS_PER_SOL} SOL | Max slippage: ${riskParams.maxSlippageBps} bps`
      );

      // Step 1: Get quote from Jupiter
      const quote = await this.getJupiterQuote(
        inputMint,
        outputMint,
        amountLamports,
        riskParams.maxSlippageBps
      );

      if (!quote) {
        return {
          success: false,
          amountIn: amountLamports,
          amountOut: 0,
          slippageBps: 0,
          error: "Failed to get Jupiter quote",
        };
      }

      // Step 2: Get swap transaction from Jupiter
      const swapTx = await this.getJupiterSwapTransaction(quote);

      if (!swapTx) {
        return {
          success: false,
          amountIn: amountLamports,
          amountOut: 0,
          slippageBps: 0,
          error: "Failed to build swap transaction",
        };
      }

      // Step 3: Sign and send transaction
      const txSignature = await this.sendTransaction(swapTx);

      const actualSlippage = this.calculateActualSlippage(
        quote.inAmount,
        quote.outAmount,
        quote.otherAmountThreshold
      );

      console.log(
        `[Executor] Swap confirmed: ${txSignature} | Slippage: ${actualSlippage} bps`
      );

      return {
        success: true,
        txSignature,
        amountIn: parseInt(quote.inAmount),
        amountOut: parseInt(quote.outAmount),
        slippageBps: actualSlippage,
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`[Executor] Swap failed: ${errorMsg}`);

      return {
        success: false,
        amountIn: amountLamports,
        amountOut: 0,
        slippageBps: 0,
        error: errorMsg,
      };
    }
  }

  /**
   * Get a swap quote from Jupiter aggregator.
   */
  private async getJupiterQuote(
    inputMint: string,
    outputMint: string,
    amount: number,
    slippageBps: number
  ): Promise<any | null> {
    try {
      const params = new URLSearchParams({
        inputMint,
        outputMint,
        amount: amount.toString(),
        slippageBps: slippageBps.toString(),
        onlyDirectRoutes: "false",
        asLegacyTransaction: "false",
      });

      const response = await fetch(`${this.jupiterApiUrl}/quote?${params}`);

      if (!response.ok) {
        console.error(`[Executor] Jupiter quote error: ${response.status}`);
        return null;
      }

      return await response.json();
    } catch (err) {
      console.error("[Executor] Failed to fetch Jupiter quote:", err);
      return null;
    }
  }

  /**
   * Get the serialized swap transaction from Jupiter.
   */
  private async getJupiterSwapTransaction(
    quote: any
  ): Promise<VersionedTransaction | null> {
    try {
      const response = await fetch(`${this.jupiterApiUrl}/swap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote,
          userPublicKey: this.payer.publicKey.toBase58(),
          wrapAndUnwrapSol: true,
          dynamicComputeUnitLimit: true,
          prioritizationFeeLamports: "auto",
        }),
      });

      if (!response.ok) {
        console.error(`[Executor] Jupiter swap error: ${response.status}`);
        return null;
      }

      const data = await response.json();
      const swapTxBuf = Buffer.from(data.swapTransaction, "base64");
      const tx = VersionedTransaction.deserialize(swapTxBuf);
      tx.sign([this.payer]);

      return tx;
    } catch (err) {
      console.error("[Executor] Failed to build swap transaction:", err);
      return null;
    }
  }

  /**
   * Send and confirm a transaction on Solana.
   */
  private async sendTransaction(
    tx: VersionedTransaction
  ): Promise<string> {
    const rawTx = tx.serialize();
    const txSignature = await this.connection.sendRawTransaction(rawTx, {
      skipPreflight: false,
      maxRetries: 3,
    });

    // Wait for confirmation
    const latestBlockhash = await this.connection.getLatestBlockhash();
    await this.connection.confirmTransaction(
      {
        signature: txSignature,
        blockhash: latestBlockhash.blockhash,
        lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
      },
      "confirmed"
    );

    return txSignature;
  }

  /**
   * Calculate actual slippage in basis points.
   */
  private calculateActualSlippage(
    inAmount: string,
    outAmount: string,
    threshold: string
  ): number {
    const out = parseInt(outAmount);
    const thresh = parseInt(threshold);
    if (thresh === 0) return 0;

    return Math.round(((out - thresh) / thresh) * 10000);
  }

  /**
   * Get the current SOL balance of the payer wallet.
   */
  async getBalance(): Promise<number> {
    const balance = await this.connection.getBalance(this.payer.publicKey);
    return balance;
  }
}
