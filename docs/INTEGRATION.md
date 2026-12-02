# MagicBlock integration and transaction proof

[Back to 1Scratch](../README.md) · [Development guide](DEVELOPMENT.md)

New cards use MagicBlock VRF directly on Solana. Older cards may still need the ER recovery path documented below.

## Current base-layer game

On December 2, 2026, **Card #55** completed the new path entirely on Solana devnet and paid a 1x CRCLx prize:

| Step | Transaction |
| --- | --- |
| Buy CRCLx card and request VRF in one wallet confirmation | [Buy + scratch request](https://explorer.solana.com/tx/4kXunsjfM7ELDewiDuXpUj2pzbahuwJbsXKfptQ5ZtRzmTJnBgoYDARKobpa7RUYQpKdSRxEdoCbd3VrrF5qLKmN?cluster=devnet) |
| Receive the authenticated VRF result (1x on this card) | [VRF callback](https://explorer.solana.com/tx/48C8bdcCda8LwfqdCjP9xhAYVN4P1gAWCdbo4TJT44eh9PZT2JHiBchZrv1izZR4exkuRHQhGNtbNQ2RWNkY8UGt?cluster=devnet) |
| Claim the CRCLx tokens directly on Solana | [Claim](https://explorer.solana.com/tx/5nNQMEkDe3pqgEyA4DS2gnAiWYhZd1f5XbV5g7712UbyZgmxFL4EKgdM9KoAF5b31sRkjCiXQR6rGrvumVK7a82B?cluster=devnet) |

The client selects MagicBlock's base-layer VRF queue. No card delegation, ER routing, or commit is involved. The same deployed game program already supported that queue, so this path required no program upgrade. Verify the receipt with `npx tsx scripts/verify_receipt.ts 2QrwExUdu93o8mSdfEh6kvbNLTbN1UnVRrfyjQsDSUPE 55`.

## Earlier ER game

The evidence snapshot below records **Card #12: a 1x TSLAx win**, rechecked against Solana and MagicBlock ER history on **November 27, 2026**. This is the legacy route for cards bought before the base-layer flow.

| Step                                                      | Where it happened | Open the transaction                                                                                                                                                                                                      |
| --------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Buy the card and send its gameplay state to MagicBlock | Solana devnet     | [Buy + delegate](https://explorer.solana.com/tx/53UANEKHo88VbJ9FnYNNW4SMfAp89cqt6ScZj9GfpHcAuDQBregASRFoTjaVwpeS24h1HjdVWXYubo39PCoaUK8X?cluster=devnet)                                                                  |
| 2. Ask MagicBlock VRF for a random result                 | MagicBlock ER     | [Scratch / VRF request](https://explorer.solana.com/tx/45U9ihPYjS4PyZTNBNwF5RBNdyiJsgkZCuyP2SgWxueUrhLkCdTEfLBLPp29tB2QwrtV5h4maMAWZSh1SzVKknMS?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F)       |
| 3. Receive the VRF answer and record the prize            | MagicBlock ER     | [VRF callback](https://explorer.solana.com/tx/2qry4Xuu5dZ6du3TunAP5hnSy1xy7XCGpseQ26BkiyrYsbG6U7DrVA7adPBdwX7d9jqxrZ1qnsah3MVCEF4HjdxE?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F)                |
| 4. Finalize the result and return the card to Solana      | MagicBlock ER     | [Settle / commit + undelegate](https://explorer.solana.com/tx/Nfbsie1wBnwUNmskNw3eTVE5aBcj6Y3KrQmLwm1Kn4r1ytLn1kcLMBfhGPofaiKLbQ8dTSquiTU2WCWLWsZiESa?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) |
| 5. Receive the winning tokens in the wallet               | Solana devnet     | [Claim payout](https://explorer.solana.com/tx/4Z25qV2jP7m2RbQZ5ECsBVi9EJacyMWcQ7LQZXNDKx796drqGy6tDjN5Z2bcAQ3UYqBebRYbHE4z2dokbWZRd3BS?cluster=devnet)                                                                    |
| 6. Sell those tokens back to the demo treasury            | Solana devnet     | [Treasury sale](https://explorer.solana.com/tx/nLUzxgmnGQMYUnM5R6csQsuc3uH4XtHPMkEAdPhGMoLZpHniRFTcJ4JB3T78N6uux85qc224hB7YyyNCgZgRJUM?cluster=devnet)                                                                    |

The claim transferred **0.00256352 devnet TSLAx** into the player's wallet. The wallet then sold that amount for **0.999998 devnet USDC**. These are the actual recorded amounts.

There is also a **2x TSLAx win on Card #11**: [VRF callback](https://explorer.solana.com/tx/5diYtoDJZurTtknxdZdYqJBQHpK1MNVcP5CukGPN4oqfHbzAoe6jQrnLtq5oxCGVJF9BroDGTBidFt3MQQnUSkqZ?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) → [payout transaction](https://explorer.solana.com/tx/2Qr5iudLwfvFNsYY5BJy21WGuRrgjXNzkjvVpPVZc1o87FpQPdP9RMxWHki5E95W5vtpnK2Tb9u7Kydw7XbojwAu?cluster=devnet).

[View the earlier card receipts and checked on-chain data](DEVNET_EVIDENCE.json). ER links use the card's MagicBlock RPC as Solana Explorer's custom cluster. The live ER endpoint no longer returns Card #12's old transaction history, so the historical evidence snapshot remains the record of that path.

## What MagicBlock does

### VRF: the random prize draw

**VRF means Verifiable Random Function.** 1Scratch requests randomness from MagicBlock's VRF oracle. When its answer arrives, the game uses those random bytes to select a tier from the card's public prize table.

The table is saved with the card when it is bought. That means the card's prize calculation uses the odds attached to that purchase. The app displays those odds before play and lets readers recompute a completed card's payout from the saved randomness.

The [request above](https://explorer.solana.com/tx/45U9ihPYjS4PyZTNBNwF5RBNdyiJsgkZCuyP2SgWxueUrhLkCdTEfLBLPp29tB2QwrtV5h4maMAWZSh1SzVKknMS?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) invokes MagicBlock's VRF program, and the [callback above](https://explorer.solana.com/tx/2qry4Xuu5dZ6du3TunAP5hnSy1xy7XCGpseQ26BkiyrYsbG6U7DrVA7adPBdwX7d9jqxrZ1qnsah3MVCEF4HjdxE?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app%2F) calls the 1Scratch game program with the answer.

### ER: recovery for older cards

**ER means Ephemeral Rollup.** Earlier cards temporarily ran their scratch request and VRF callback there. New cards stay on Solana.

When the player finishes, the result is committed back and the card is returned to Solana. Buying, prize-token ownership, payouts, and treasury sales are recorded on Solana devnet.

| Part of the journey | Job                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------- |
| **Solana**          | Records the purchase, holds prize inventory, transfers tokens, and handles treasury sales |
| **MagicBlock ER**   | Supports scratch, callback, and settlement for already-delegated cards only             |
| **MagicBlock VRF**  | Supplies the randomness used to choose the prize tier                                     |

The app's **Verify this card** panel exposes the transactions and checks the payout calculation. The receipts and arithmetic check are inspectable evidence; the panel does not independently verify the oracle's cryptographic proof.

## Follow the implementation

| Integration | Source |
| --- | --- |
| MagicBlock VRF and legacy ER SDK dependency | [Program dependencies](../programs/scratchers/Cargo.toml) |
| Request base-layer randomness | [Frontend game flow](../app/lib/game.ts) |
| Legacy delegation | [`delegate_card`](../programs/scratchers/src/lib.rs) |
| Request randomness | [`scratch`](../programs/scratchers/src/lib.rs) |
| Record the VRF result | [`vrf_callback`](../programs/scratchers/src/lib.rs#L218) |
| Legacy commit and undelegate | [`settle_card`](../programs/scratchers/src/lib.rs) |
| Authenticate the callback signer | [`VrfCallbackCtx`](../programs/scratchers/src/lib.rs#L494) |
| Route older cards to their ER | [MagicBlock router lookup](../app/lib/program.ts) |
| Run the player's transactions | [Frontend game flow](../app/lib/game.ts) |

New cards stay on Solana. The legacy route remains so already-delegated cards can be completed. The house, reference prices, token inventory, claims, and treasury sales have always stayed on Solana.

## Why can the VRF identity show “Account does not exist”?

`2H8Qw2c1iAyQFTHfx6A16JZkDVBaCc4eLxU6s1RS94YR` is the scoped callback signer PDA for this game, derived under MagicBlock's VRF program from `identity` and the game program ID. It is an authority address, not the executable VRF program or a prize-data account. A PDA can be used for signing without an initialized storage account at that address; deriving an address and creating an account are separate operations. See [Solana's PDA account documentation](https://solana.com/developers/docs/core/pda/pda-accounts).

The actual VRF program is `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz`. The callback context checks both the expected identity address and its signer privilege. In Card #12's successful callback, the VRF program invokes the game with that identity. This signer privilege is granted within the cross-program call; the PDA is not an outer transaction signer.

## Recheck a receipt

```sh
npx tsx scripts/verify_receipt.ts 2QrwExUdu93o8mSdfEh6kvbNLTbN1UnVRrfyjQsDSUPE 55
```

This read-only command checks the saved prize calculation and locates either Solana request/callback history or legacy ER history. It does not sign or send transactions. See [the development guide](DEVELOPMENT.md#checks-and-transaction-evidence) for the wider verification workflow.
