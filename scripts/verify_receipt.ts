import { Connection, PublicKey } from "@solana/web3.js";
import { cardPda, fetchCard } from "../app/lib/program";
import { findBaseTrace, findErTrace, verifyCardOutcome } from "../app/lib/verification";

const [ownerArg, idArg, endpoint = "https://devnet-as.magicblock.app/"] = process.argv.slice(2);
if (!ownerArg || !idArg) {
  console.error("Usage: npx tsx scripts/verify_receipt.ts <owner> <card-id> [legacy-ER-endpoint]");
  process.exit(2);
}

async function main() {
  const card = cardPda(new PublicKey(ownerArg), Number(idArg));
  const base = new Connection("https://rpc.magicblock.app/devnet", "confirmed");
  const data = await fetchCard(base, card);
  if (!data) throw new Error("Card not found on Solana base layer");
  const result = verifyCardOutcome(data);
  if (!result?.matches) throw new Error("Card prize does not match saved randomness and tiers");
  const baseTrace = await findBaseTrace(base, card);
  if (!baseTrace.buySignature ||
      (result.expectedPrizeUsdE6 !== "0" && !baseTrace.claimSignature))
    throw new Error("Required buy or winning-card claim missing from Solana history");
  const legacyEr = baseTrace.delegatedPurchase === true;
  const trace = legacyEr ? await findErTrace(endpoint, card) : baseTrace;
  if (!trace.scratchSignature || !trace.callbackSignature)
    throw new Error(`Scratch request or VRF callback missing from ${legacyEr ? "ER history (possibly pruned by its RPC)" : "Solana history"}`);
  console.log(JSON.stringify({
    card: card.toBase58(),
    runtime: legacyEr ? "legacy-er" : "solana",
    roll: result.roll,
    multiplierBps: result.expectedMultiplierBps,
    prizeUsdE6: result.expectedPrizeUsdE6,
    mathMatches: result.matches,
    ...baseTrace,
    ...trace,
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
