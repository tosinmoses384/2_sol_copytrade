# SolaCopyTrade 🔄⚡

**Autonomous Copy Trading on Solana — Powered by a Proprietary Strategy Engine**

> Mirror proven trading strategies on-chain with intelligent filtering, adaptive risk management, and sub-second execution on Solana.

[![Built on Solana](https://img.shields.io/badge/Built%20on-Solana-9945FF?style=flat&logo=solana)](https://solana.com)
[![Anchor Framework](https://img.shields.io/badge/Anchor-0.30.1-blue)](https://www.anchor-lang.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## 🧠 Overview

SolaCopyTrade is a decentralized copy-trading platform that goes beyond simple wallet mirroring. It introduces a **strategy layer** that evaluates, filters, and adjusts trades before execution — giving users autonomous, intelligent trade replication on Solana's high-speed network.

### Why SolaCopyTrade?

| Feature | Traditional Copy Trading | SolaCopyTrade |
|---------|------------------------|---------------|
| Execution | Centralized servers | On-chain (Solana) |
| Strategy | Blind copy | Intelligent filtering |
| Risk Management | None / Manual | Automated (ATR-based) |
| Fees | High platform fees | Minimal (Solana tx fees) |
| Transparency | Opaque | Fully on-chain |
| Speed | Seconds to minutes | Sub-second |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│                   SolaCopyTrade                      │
├──────────────┬──────────────────┬────────────────────┤
│  📡 Signal    │  🧠 Strategy     │  ⚡ Execution      │
│  Monitor     │  Engine          │  Module            │
│              │                  │                    │
│ • WebSocket  │ • Momentum       │ • Jupiter routing  │
│   listener   │   confirmation   │ • Slippage guard   │
│ • Tx parser  │ • Volume filter  │ • Position sizing  │
│ • Leader     │ • Liquidity      │ • On-chain logs    │
│   tracking   │   checks         │ • Stop-loss        │
└──────────────┴──────────────────┴────────────────────┘
         │               │                │
         └───────────────┴────────────────┘
                         │
              ┌──────────▼──────────┐
              │   Solana Program    │
              │   (Anchor/Rust)     │
              │                     │
              │ • Trade vault       │
              │ • Config accounts   │
              │ • Trade history     │
              └─────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites

- [Rust](https://rustup.rs/) (latest stable)
- [Solana CLI](https://docs.solana.com/cli/install-solana-cli-tools) (v1.18+)
- [Anchor](https://www.anchor-lang.com/docs/installation) (v0.30+)
- [Node.js](https://nodejs.org/) (v18+)

### Installation

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/sola-copy-trade.git
cd sola-copy-trade

# Install dependencies
npm install

# Build the Solana program
anchor build

# Run tests
anchor test

# Start the copy-trade engine (devnet)
npm run start:devnet
```

### Configuration

Copy the environment template and configure:

```bash
cp .env.example .env
```

```env
# Solana Configuration
SOLANA_RPC_URL=https://api.devnet.solana.com
SOLANA_WS_URL=wss://api.devnet.solana.com

# Leader Wallets (comma-separated)
LEADER_WALLETS=wallet1pubkey,wallet2pubkey

# Strategy Parameters
MAX_POSITION_SIZE_SOL=1.0
MAX_SLIPPAGE_BPS=100
RISK_PER_TRADE_PCT=2.0
ATR_PERIOD=14
MIN_LIQUIDITY_USD=10000
```

---

## 📁 Project Structure

```
sola-copy-trade/
├── programs/
│   └── sola-copy-trade/
│       └── src/
│           └── lib.rs              # Solana program (Anchor)
├── src/
│   ├── monitor/
│   │   └── wallet-monitor.ts       # Leader wallet monitoring
│   ├── strategy/
│   │   ├── engine.ts               # Core strategy engine
│   │   ├── filters.ts              # Trade signal filters
│   │   └── risk.ts                 # Risk management module
│   ├── executor/
│   │   └── trade-executor.ts       # Trade execution via Jupiter
│   ├── config.ts                   # Configuration management
│   └── index.ts                    # Entry point
├── tests/
│   └── sola-copy-trade.ts          # Integration tests
├── Anchor.toml
├── package.json
└── tsconfig.json
```

---

## 🧠 Strategy Engine

The proprietary strategy engine applies multiple filters before executing any trade:

1. **Momentum Confirmation** — Validates the trade direction aligns with short-term momentum
2. **Volume Threshold** — Ensures sufficient trading volume to avoid illiquid traps
3. **Liquidity Check** — Verifies pool depth can absorb the position without excessive slippage
4. **ATR-Based Risk** — Dynamically calculates stop-loss and take-profit using Average True Range
5. **Position Sizing** — Adapts size based on account balance, risk percentage, and current volatility

---

## 🛣️ Roadmap

- [x] Project architecture & Solana program design
- [x] Strategy engine core logic
- [x] Wallet monitoring service
- [ ] Jupiter DEX integration for swaps
- [ ] Frontend dashboard (React + Wallet Adapter)
- [ ] Devnet deployment & testing
- [ ] Performance analytics & trade history
- [ ] Mainnet beta launch
- [ ] Multi-leader portfolio strategies

---

## 🤝 Contributing

Contributions are welcome! Please read the [Contributing Guide](CONTRIBUTING.md) before submitting a PR.

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [Solana Foundation](https://solana.com) & [MLH](https://mlh.io) for the Micro Grant program
- [Jupiter](https://jup.ag) for DEX aggregation
- [Anchor](https://www.anchor-lang.com/) for the Solana development framework

---

**Built with ❤️ for the Solana ecosystem**
