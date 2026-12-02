# 1Scratch

**Scratch. Match. Own.**

[Play on devnet](https://1scratch.vercel.app/play) · [Website](https://1scratch.vercel.app) · [MagicBlock integration proof](docs/INTEGRATION.md) · [Run locally](#run-locally)

**1Scratch is a stock scratcher on Solana.** Choose a stock ticker, buy a $1 card using devnet USDC, and scratch to reveal three symbols. Three matching tickers mean a win. Claim your prize as devnet stock tokens, then hold them in your wallet or sell them to the devnet treasury.

**MagicBlock VRF determines the prize on Solana devnet.** New cards buy and request randomness in one wallet transaction; no Ephemeral Rollup delegation or settlement is needed. A real 1x CRCLx win completed its [buy + VRF request](https://explorer.solana.com/tx/4kXunsjfM7ELDewiDuXpUj2pzbahuwJbsXKfptQ5ZtRzmTJnBgoYDARKobpa7RUYQpKdSRxEdoCbd3VrrF5qLKmN?cluster=devnet), [VRF callback](https://explorer.solana.com/tx/48C8bdcCda8LwfqdCjP9xhAYVN4P1gAWCdbo4TJT44eh9PZT2JHiBchZrv1izZR4exkuRHQhGNtbNQ2RWNkY8UGt?cluster=devnet), and [claim](https://explorer.solana.com/tx/5nNQMEkDe3pqgEyA4DS2gnAiWYhZd1f5XbV5g7712UbyZgmxFL4EKgdM9KoAF5b31sRkjCiXQR6rGrvumVK7a82B?cluster=devnet) entirely on Solana.

![1Scratch landing page with its sealed stock ticket](docs/images/1scratch.png)

> **Devnet edition:** 1Scratch uses devnet USDC and stock-themed devnet tokens. These tokens are not company shares.

## How to play

1. **Connect your wallet.** Open the game in a browser with Phantom or Solflare, using a wallet funded with devnet SOL and the app's devnet USDC.
2. **Choose a stock ticker.** Every available ticker has the same entry cost and prize odds.
3. **Buy and draw.** One wallet confirmation buys the card for 1 mock devnet USDC and requests MagicBlock VRF on Solana. Wallets without metadata for the mock mint may call the token “Unknown.” The SOL balance change includes card-account rent and a 0.00050 SOL VRF request; network fees are separate and can include a wallet priority fee. The current rent amount is shown in your wallet. Wait for the VRF draw to finish.
4. **Reveal your card.** Drag across the middle of the foil to uncover the tickers. The multiplier and prize appear after roughly 45% of the foil is cleared. **Reveal without scratching** is available once the draw is ready.
5. **Match three.** Three copies of your chosen ticker signal a win. One or two matches do not pay a prize.
6. **Claim, hold, or sell.** Claim winning tokens into your wallet, track their reference value in your portfolio, or sell them back to the devnet treasury. If the card has no prize, just close it; there is no finish transaction or extra network fee.

VRF selects the prize tier, and the app displays matching or nonmatching symbols for that result. The three symbols are not independent draws, and scratching technique does not change the prize. You can also resume an unfinished card and inspect its transaction receipt.

## Public prize table

The table shows **what a card can pay and how likely each outcome is**. It is separate from stock reference prices. The app reads the active table from the [on-chain House account](https://explorer.solana.com/address/6ueXccthuD73jY93851FVTztKBPAyv8UxwTzit9UKNc9?cluster=devnet), and each card saves its own copy at purchase.

| Outcome | Chance | Prize value on a $1 card |
| --- | ---: | ---: |
| No match · 0x | 62% | $0 |
| Money back · 1x | 30% | $1 |
| 2x | 5% | $2 |
| 5x | 2% | $5 |
| 10x | 0.9% | $10 |
| 100x | 0.099% | $100 |
| Rare jackpot · 1,000x | 0.001% | $1,000 |

Prizes are paid in devnet stock tokens. The configured winning-card chance is **38%**, including money-back wins; the 1,000x chance is **1 in 100,000 per card**. The theoretical return is 69.9% of entry value before fees. These odds do not guarantee a win across any number of attempts.

## Where MagicBlock fits

| Component | What it does in 1Scratch |
| --- | --- |
| **MagicBlock VRF** | Supplies verified randomness from the base-layer queue to select a prize from the card's saved table. |
| **Solana** | Records the purchase and VRF request in one transaction, receives the callback, and handles claims and treasury sales. |

New cards stay on Solana throughout the game. Older cards that were already delegated can still finish through the legacy ER settlement path; their receipts remain available.

The **Verify this card** panel links the transactions and checks the prize calculation. The [integration walkthrough](docs/INTEGRATION.md) records both the current base-layer flow and the earlier ER flow.

## A win becomes a holding

**The entertainment is the scratch and reveal. The finance is what stays in your wallet afterward.** Even a 1x money-back win becomes a token holding whose reference value can change.

A 1x win gives you **$1 worth of the selected devnet token at claim time**, rather than one whole token. At a $200 reference price, that would be approximately 0.005 tokens. Your token quantity stays the same while its displayed value follows the keeper's reference price. The portfolio shows your quantities and reference value; treasury sales include a quote and minimum output.

Reference prices are Jupiter quotes for selling one mainnet xStock into USDC, not exchange share prices. The devnet tokens here are mocks. The keeper does not publish a static fallback as fresh when the live quote is unavailable; claims and sales require a fresh quote and sales also depend on treasury funds. [Keeper and pricing details](docs/DEVELOPMENT.md#keep-reference-prices-fresh).

Inspired by [MagicBlock's Stock Scratchers idea](https://x.com/magicblock/status/2123416325347569893).

## Run locally

Use **Node.js 22.x**:

```sh
npm --prefix app ci
cp app/.env.example app/.env.local
npm run dev:all
```

Open [localhost:3000](http://localhost:3000) or [the game](http://localhost:3000/play). `dev:all` runs the frontend and the authorized price keeper together; it uses the existing devnet program and needs the keeper keypair configured as described in the [development guide](docs/DEVELOPMENT.md).

The hosted faucet is disabled, so bring a funded devnet wallet. Reference-price updates require the authorized keeper to run separately. See the [development guide](docs/DEVELOPMENT.md) for funding, environment variables, keeper setup, deployment, and checks.

## Explore the implementation

- [Deployed game program](https://explorer.solana.com/address/CwvfeJmKV5cEJwrUU3M12C3d97vf7MyUoT6BnSCJNqCP?cluster=devnet)
- [MagicBlock integration and completed-game proof](docs/INTEGRATION.md)
- [Recorded devnet receipts](docs/DEVNET_EVIDENCE.json)
- [Game program](programs/scratchers/src/lib.rs) · [Frontend transactions](app/lib/game.ts) · [Receipt verification](app/lib/verification.ts)
- [Development guide](docs/DEVELOPMENT.md) · [Design system](brand.md)
