/**
 * LIVE E2E on devnet: buy + request VRF → callback → claim payout.
 *
 * Proves the base-layer MagicBlock VRF flow against real infrastructure.
 *
 * Run: npx tsx scripts/e2e_scratch.ts [SYMBOL]   (default TSLAx)
 */
import { Connection, Keypair, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { readFileSync } from "fs";
import { homedir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  buyAndRequestScratch,
  waitForReveal,
  settleAndClaim,
} from "../app/lib/game";
import { ASSETS, BASE_RPC } from "../app/lib/consts";
import { formatMultiplier, fetchCard, cardStateName, getProgram } from "../app/lib/program";

const __dirname = dirname(fileURLToPath(import.meta.url));
const payer = Keypair.fromSecretKey(
  Uint8Array.from(
    JSON.parse(
      readFileSync(
        process.env.ANCHOR_WALLET ?? join(homedir(), ".config", "solana", "id.json"),
        "utf8"
      )
    )
  )
);

/** Minimal node-side wallet matching what the game flow expects. */
const wallet = {
  publicKey: payer.publicKey,
  signTransaction: async (tx: Transaction) => {
    tx.sign(payer);
    return tx;
  },
  signAllTransactions: async (txs: Transaction[]) => {
    txs.forEach((t) => t.sign(payer));
    return txs;
  },
  sendTransaction: async (tx: Transaction, connection: Connection) => {
    tx.feePayer = payer.publicKey;
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    tx.recentBlockhash = blockhash;
    tx.sign(payer);
    const signature = await connection.sendRawTransaction(tx.serialize());
    return { signature, blockhash, lastValidBlockHeight };
  },
};

async function main() {
  const symbol = process.argv[2] ?? "TSLAx";
  const asset = ASSETS.find((a) => a.symbol === symbol);
  if (!asset) throw new Error(`unknown asset ${symbol}`);

  const base = new Connection(BASE_RPC, "confirmed");
  const prizeAta = getAssociatedTokenAddressSync(asset.mint, payer.publicKey);
  const tokenBalance = async () => {
    try { return BigInt((await base.getTokenAccountBalance(prizeAta)).value.amount); }
    catch { return 0n; }
  };
  const before = await tokenBalance();
  console.log(`\n🎰 E2E scratch — ${symbol} card, player ${payer.publicKey.toBase58()}`);

  // 1. Buy and request randomness in a single base-layer transaction.
  console.log("\n[1/3] buy_card + scratch / VRF request (Solana, 1 tx)…");
  const live = await buyAndRequestScratch(base, wallet, asset, payer.publicKey);
  console.log("     card:", live.pubkey.toBase58(), "id:", live.id);

  // 2. Wait for the Solana VRF callback.
  console.log("[2/3] awaiting base-layer VRF callback…");
  const revealed = await waitForReveal(base, live);
  const roll = Buffer.from(revealed.randomness).readUInt32LE(0) % 10_000_000;
  const rawCard: any = await getProgram(base).account.card.fetch(live.pubkey);
  let cumulative = 0;
  const expected = rawCard.tiers.slice(0, rawCard.tierCount).find((tier: any) => {
    cumulative += tier.weightPpm;
    return roll < cumulative;
  });
  if (!expected || expected.multiplierBps !== revealed.multiplierBps)
    throw new Error("On-chain result does not match VRF randomness and prize table");
  const mult = revealed.multiplierBps;
  const prize = revealed.prizeUsdE6.toNumber() / 1e6;
  console.log(
    `     ✅ REVEALED: ${formatMultiplier(mult)}  →  $${prize} of ${symbol}`
  );

  // 3. Winners claim; a blank card needs no further transaction.
  if (prize > 0) {
    console.log("[3/3] claim_payout on Solana…");
    const claimSig = await settleAndClaim(base, wallet, live, (p) =>
      console.log("     phase:", p)
    );
    console.log("     claim tx:", claimSig.claimSignature.slice(0, 24) + "…");
    const claimed = await fetchCard(base, live.pubkey);
    if (!claimed || cardStateName(claimed) !== "claimed")
      throw new Error("Card was not marked claimed on base layer");
    const delta = (await tokenBalance()) - before;
    if (delta <= 0n)
      throw new Error("Winning card did not increase the player's token balance");
    console.log(`     verified roll ${roll}, token delta ${delta} base units, card claimed`);
  } else {
    console.log("[3/3] blank card — close without a transaction");
    const blank = await fetchCard(base, live.pubkey);
    if (!blank || cardStateName(blank) !== "revealed")
      throw new Error("Blank result was not saved on Solana");
    if ((await tokenBalance()) !== before)
      throw new Error("Blank card unexpectedly changed the player's token balance");
    console.log(`     verified roll ${roll}, no payout or finish transaction`);
  }

  console.log("\n🏆 E2E COMPLETE — base-layer MagicBlock VRF loop verified on devnet.\n");
}

main().catch((e) => {
  console.error("\n❌ E2E failed:", e.message ?? e);
  process.exit(1);
});
