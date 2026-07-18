use anchor_lang::prelude::*;

declare_id!("So1aCopyTrade111111111111111111111111111111");

#[program]
pub mod sola_copy_trade {
    use super::*;

    /// Initialize a new copy-trade vault for a follower.
    /// Sets up the vault account with leader wallet, strategy params, and risk config.
    pub fn initialize_vault(
        ctx: Context<InitializeVault>,
        leader_wallet: Pubkey,
        max_position_lamports: u64,
        max_slippage_bps: u16,
        risk_per_trade_bps: u16,
    ) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        vault.authority = ctx.accounts.authority.key();
        vault.leader_wallet = leader_wallet;
        vault.max_position_lamports = max_position_lamports;
        vault.max_slippage_bps = max_slippage_bps;
        vault.risk_per_trade_bps = risk_per_trade_bps;
        vault.total_trades = 0;
        vault.profitable_trades = 0;
        vault.total_pnl_lamports = 0;
        vault.is_active = true;
        vault.created_at = Clock::get()?.unix_timestamp;
        vault.bump = ctx.bumps.vault;

        msg!(
            "Vault initialized for leader: {} | max_position: {} lamports",
            leader_wallet,
            max_position_lamports
        );

        Ok(())
    }

    /// Record a trade that was executed by the off-chain strategy engine.
    /// Stores trade details on-chain for transparency and analytics.
    pub fn record_trade(
        ctx: Context<RecordTrade>,
        token_mint: Pubkey,
        side: TradeSide,
        amount_in: u64,
        amount_out: u64,
        slippage_bps: u16,
        strategy_score: u8,
    ) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        require!(vault.is_active, SolaCopyTradeError::VaultInactive);
        require!(
            ctx.accounts.authority.key() == vault.authority,
            SolaCopyTradeError::Unauthorized
        );

        let trade = &mut ctx.accounts.trade_record;
        trade.vault = vault.key();
        trade.token_mint = token_mint;
        trade.side = side;
        trade.amount_in = amount_in;
        trade.amount_out = amount_out;
        trade.slippage_bps = slippage_bps;
        trade.strategy_score = strategy_score;
        trade.timestamp = Clock::get()?.unix_timestamp;
        trade.trade_index = vault.total_trades;

        vault.total_trades += 1;

        msg!(
            "Trade #{} recorded | token: {} | side: {:?} | in: {} | out: {}",
            trade.trade_index,
            token_mint,
            side,
            amount_in,
            amount_out
        );

        Ok(())
    }

    /// Update strategy parameters for the vault (only authority can call).
    pub fn update_strategy(
        ctx: Context<UpdateStrategy>,
        max_position_lamports: Option<u64>,
        max_slippage_bps: Option<u16>,
        risk_per_trade_bps: Option<u16>,
    ) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        require!(
            ctx.accounts.authority.key() == vault.authority,
            SolaCopyTradeError::Unauthorized
        );

        if let Some(max_pos) = max_position_lamports {
            vault.max_position_lamports = max_pos;
        }
        if let Some(slippage) = max_slippage_bps {
            vault.max_slippage_bps = slippage;
        }
        if let Some(risk) = risk_per_trade_bps {
            vault.risk_per_trade_bps = risk;
        }

        msg!("Strategy parameters updated for vault: {}", vault.key());
        Ok(())
    }

    /// Pause or resume the copy-trade vault.
    pub fn toggle_vault(ctx: Context<UpdateStrategy>, is_active: bool) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        require!(
            ctx.accounts.authority.key() == vault.authority,
            SolaCopyTradeError::Unauthorized
        );

        vault.is_active = is_active;
        msg!("Vault {} is now {}", vault.key(), if is_active { "ACTIVE" } else { "PAUSED" });
        Ok(())
    }

    /// Change the leader wallet being tracked.
    pub fn update_leader(ctx: Context<UpdateStrategy>, new_leader: Pubkey) -> Result<()> {
        let vault = &mut ctx.accounts.vault;
        require!(
            ctx.accounts.authority.key() == vault.authority,
            SolaCopyTradeError::Unauthorized
        );

        let old_leader = vault.leader_wallet;
        vault.leader_wallet = new_leader;
        msg!("Leader updated: {} -> {}", old_leader, new_leader);
        Ok(())
    }
}

// ============================================================================
// Accounts
// ============================================================================

#[derive(Accounts)]
pub struct InitializeVault<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Vault::INIT_SPACE,
        seeds = [b"vault", authority.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RecordTrade<'info> {
    #[account(mut)]
    pub vault: Account<'info, Vault>,

    #[account(
        init,
        payer = authority,
        space = 8 + TradeRecord::INIT_SPACE,
        seeds = [b"trade", vault.key().as_ref(), &vault.total_trades.to_le_bytes()],
        bump
    )]
    pub trade_record: Account<'info, TradeRecord>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateStrategy<'info> {
    #[account(mut)]
    pub vault: Account<'info, Vault>,

    pub authority: Signer<'info>,
}

// ============================================================================
// State
// ============================================================================

#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub authority: Pubkey,
    pub leader_wallet: Pubkey,
    pub max_position_lamports: u64,
    pub max_slippage_bps: u16,
    pub risk_per_trade_bps: u16,
    pub total_trades: u64,
    pub profitable_trades: u64,
    pub total_pnl_lamports: i64,
    pub is_active: bool,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct TradeRecord {
    pub vault: Pubkey,
    pub token_mint: Pubkey,
    pub side: TradeSide,
    pub amount_in: u64,
    pub amount_out: u64,
    pub slippage_bps: u16,
    pub strategy_score: u8,
    pub timestamp: i64,
    pub trade_index: u64,
}

// ============================================================================
// Enums & Errors
// ============================================================================

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, InitSpace)]
pub enum TradeSide {
    Buy,
    Sell,
}

#[error_code]
pub enum SolaCopyTradeError {
    #[msg("Vault is currently inactive")]
    VaultInactive,
    #[msg("Unauthorized: only the vault authority can perform this action")]
    Unauthorized,
    #[msg("Invalid strategy parameters")]
    InvalidParams,
    #[msg("Position size exceeds maximum allowed")]
    PositionTooLarge,
}
