import { BN } from "@coral-xyz/anchor";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  ASSETS,
  BASE_QUEUE,
  EPHEMERAL_QUEUE,
  HOUSE,
  PROGRAM_ID,
  PrizeAsset,
  USDC_MINT,
} from "./consts";
import {
  cardPda,
  cardStateName,
  fetchCard,
  getErConnection,
  getProgram,
  isDelegated,
  DecodedCard,
} from "./program";

export type GamePhase =
  | "buying"
  | "delegating"
  | "ready"
  | "scratching"
  | "awaiting_vrf"
  | "scratch_ready"
  | "revealed"
  | "settling"
  | "claiming"
  | "claimed"
  | "error";

export interface LiveCard {
  pubkey: PublicKey;
  id: number;
  asset: PrizeAsset;
  data?: DecodedCard;
  buySignature?: string;
  scratchSignature?: string;
  /** Only cards bought by the older flow need ER routing and settlement. */
  delegated?: boolean;
  scratchRequested?: boolean;
}

/** Poll the signature: blockhash expiry can race a transaction that landed. */
async function confirmPurchase(
  base: Connection,
  signature: string,
  cardId: number,
): Promise<void> {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const status = (await base.getSignatureStatuses(
        [signature],
        { searchTransactionHistory: true },
      )).value[0];
      if (status?.err) throw new Error(`Card transaction failed: ${JSON.stringify(status.err)}`);
      if (status?.confirmationStatus === "confirmed" ||
          status?.confirmationStatus === "finalized") return;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Card transaction failed:"))
        throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(
    `Card #${cardId} confirmation is uncertain. Check the card before buying again. Transaction: ${signature}`,
  );
}

/** Recover a card from its public id after a reload or wallet reconnect. */
export async function loadCard(
  base: Connection,
  owner: PublicKey,
  id: number
): Promise<LiveCard> {
  if (!Number.isSafeInteger(id) || id < 0) throw new Error("Enter a valid card number");
  const pubkey = cardPda(owner, id);
  const baseInfo = await base.getAccountInfo(pubkey);
  const delegated = baseInfo
    ? !baseInfo.owner.equals(PROGRAM_ID)
    : await isDelegated(pubkey);
  const connection = delegated ? await getErConnection(pubkey) : base;
  const data = await fetchCard(connection, pubkey);
  if (!data || !data.owner.equals(owner) || data.id.toNumber() !== id)
    throw new Error("Card not found for this wallet");
  const asset = ASSETS.find((a) => a.mint.equals(data.asset));
  if (!asset) throw new Error("Card asset is not in the current registry");
  return { pubkey, id, asset, data, delegated };
}

/**
 * Buy a card and request base-layer VRF in one atomic transaction. The card
 * account exists by the time the scratch instruction runs in the same tx.
 */
export async function buyAndRequestScratch(
  base: Connection,
  wallet: any,
  asset: PrizeAsset,
  owner: PublicKey,
  onStage?: (stage: "preparing" | "wallet" | "submitting" | "confirming") => void,
): Promise<LiveCard> {
  onStage?.("preparing");
  const program = getProgram(base, wallet);
  const house: any = await program.account.house.fetch(HOUSE);
  const cardId = (house.cardNonce as BN).toNumber();
  const card = cardPda(owner, cardId);
  const ownerAta = getAssociatedTokenAddressSync(USDC_MINT, owner);

  const buyIx = await program.methods
    .buyCard()
    .accountsPartial({
      // `house` is auto-resolved from its constant PDA seeds
      asset: asset.assetPda,
      card,
      ownerAta,
      usdcTreasury: house.usdcTreasury,
      owner,
    })
    .instruction();

  const clientSeed = Math.floor(Math.random() * 256);
  const scratchIx = await program.methods
    .scratch(new BN(cardId), clientSeed)
    .accountsPartial({ owner, card, oracleQueue: BASE_QUEUE })
    .instruction();

  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
    buyIx,
    scratchIx,
  );
  const { signature } =
    await wallet.sendTransaction(tx, base, onStage);
  onStage?.("confirming");
  await confirmPurchase(base, signature, cardId);

  const data = await fetchCard(base, card).catch(() => null);
  return {
    pubkey: card,
    id: cardId,
    asset,
    data: data ?? undefined,
    buySignature: signature,
    scratchSignature: signature,
    delegated: false,
    scratchRequested: true,
  };
}

/** Retry a scratch on its original runtime after a VRF timeout. */
export async function requestScratch(
  base: Connection,
  wallet: any,
  live: LiveCard
): Promise<{ signature: string; endpoint?: string }> {
  const delegated = live.delegated === false ? false : await isDelegated(live.pubkey);
  const connection = delegated ? await getErConnection(live.pubkey) : base;
  const program = getProgram(connection, wallet);
  const current = await fetchCard(connection, live.pubkey);
  if (!current) throw new Error("Card is not visible on its scratch runtime");
  const pending = cardStateName(current) === "randomnessRequested";
  const clientSeed = pending
    ? (current.randomness[8] + 1) % 256
    : Math.floor(Math.random() * 256);
  const sig = await program.methods
    .scratch(new BN(live.id), clientSeed)
    .accountsPartial({
      owner: wallet.publicKey as PublicKey,
      card: live.pubkey,
      oracleQueue: delegated ? EPHEMERAL_QUEUE : BASE_QUEUE,
    })
    .rpc();
  return { signature: sig, endpoint: delegated ? connection.rpcEndpoint : undefined };
}

/** Poll the card's runtime until the VRF callback resolves (or timeout). */
export async function waitForReveal(
  base: Connection,
  live: LiveCard,
  timeoutMs = 95_000
): Promise<DecodedCard> {
  const delegated = live.delegated ?? await isDelegated(live.pubkey);
  const connection = delegated ? await getErConnection(live.pubkey) : base;
  const start = Date.now();
  for (;;) {
    const card = await fetchCard(connection, live.pubkey).catch(() => null);
    if (card && cardStateName(card) === "revealed") return card;
    if (Date.now() - start > timeoutMs)
      throw new Error("VRF timed out — try again");
    await new Promise((r) => setTimeout(r, 700));
  }
}

/** Commit + undelegate on the ER, wait for base-layer handoff, then claim. */
export async function settleAndClaim(
  base: Connection,
  wallet: any,
  live: LiveCard,
  onPhase: (p: GamePhase) => void
): Promise<{ settlementSignature?: string; claimSignature: string; endpoint?: string }> {
  const owner = wallet.publicKey as PublicKey;
  let settlementSignature: string | undefined;
  let endpoint: string | undefined;
  const delegated = live.delegated === false ? false : await isDelegated(live.pubkey);
  if (delegated) {
    const er = await getErConnection(live.pubkey);
    endpoint = er.rpcEndpoint;
    const erProgram = getProgram(er, wallet);
    onPhase("settling");
    settlementSignature = await erProgram.methods
      .settleCard(new BN(live.id))
      .accountsPartial({ owner, card: live.pubkey })
      .rpc();
  }

  // Legacy cards must return from the ER before claiming on Solana.
  const start = Date.now();
  for (;;) {
    if (!delegated || !(await isDelegated(live.pubkey))) {
      const card = await fetchCard(base, live.pubkey).catch(() => null);
      if (card && cardStateName(card) === "revealed") break;
    }
    if (Date.now() - start > 90_000)
      throw new Error("Settlement timed out — refresh and claim");
    await new Promise((r) => setTimeout(r, 1_000));
  }

  onPhase("claiming");
  const program = getProgram(base, wallet);
  const ownerAta = getAssociatedTokenAddressSync(live.asset.mint, owner);
  const claimSig = await program.methods
    .claimPayout(new BN(live.id))
    .accountsPartial({
      // `house` is auto-resolved from its constant PDA seeds
      card: live.pubkey,
      asset: live.asset.assetPda,
      vault: live.asset.vault,
      assetMint: live.asset.mint,
      ownerAta,
      owner,
    })
    .rpc();
  onPhase("claimed");
  return { settlementSignature, claimSignature: claimSig, endpoint };
}
