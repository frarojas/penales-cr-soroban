import * as StellarSdk from "@stellar/stellar-sdk";
import { contract } from "@stellar/stellar-sdk";

export const CONTRACT_ID =
  "CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE";
export const NATIVE_XLM_SAC_ID =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;
export const STROOPS_PER_XLM = 10_000_000;
export const EXPLORER_CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;
export const STELLAR_LAB_URL = `https://lab.stellar.org/r/testnet/contract/${CONTRACT_ID}`;

/**
 * Valid funded Testnet public key used strictly for read-only simulation
 * before a player connects their own Stellar wallet.
 */
export const READ_ONLY_SOURCE =
  "GCJLYYUL76PUNEYTUMAQHDUHZQEVGUDODZVDE2H6ZFN3KWH4OCUQ5UKS";

/**
 * 5 real target zones on the goalmouth:
 * 0 = Ángulo Izq, 1 = Raso Izq, 2 = Panenka (Centro), 3 = Ángulo Der, 4 = Raso Der
 */
export type AimZone = 0 | 1 | 2 | 3 | 4;
export type ShotPowerMode = 0 | 1; // 0 = Colocado, 1 = Fierrazo
export type DifficultyMode = 0 | 1; // 0 = Mejenga, 1 = Modo Keylor (1.5x pts)

export interface BadgeMeta {
  bit: number;
  label: string;
  desc: string;
}

export const BADGE_CATALOG: BadgeMeta[] = [
  { bit: 1 << 0, label: "Debut Ganador", desc: "Ganar una tanda con 3+ goles" },
  { bit: 1 << 1, label: "Invicto 5/5", desc: "Meter los 5 penales sin fallar" },
  { bit: 1 << 2, label: "Matagigantes", desc: "Ganarle una tanda a Modo Keylor" },
  { bit: 1 << 3, label: "Sangre Fría", desc: "Anotar un gol Panenka al centro" },
  { bit: 1 << 4, label: "Rey del 1v1", desc: "Ganar un Duelo 1v1 on-chain" },
  { bit: 1 << 5, label: "Cazador de Pozo", desc: "Cobrar premio XLM del pozo" },
];

export function countUnlockedBadges(bitmask: number): number {
  let count = 0;
  for (const b of BADGE_CATALOG) {
    if ((bitmask & b.bit) !== 0) count += 1;
  }
  return count;
}

export interface RawKickRecord {
  kick_number: number;
  aim: number;
  power: number;
  keeper_dive: number;
  outcome: number; // 0 = Gol, 1 = Atajada, 2 = Travesaño
  points_awarded: number;
}

export interface RawActiveSeries {
  player: string;
  session_key: string;
  session_expires_ledger: number;
  with_pot: boolean;
  difficulty: number;
  duel_id: bigint;
  entry_paid: bigint;
  kicks_taken: number;
  goals: number;
  current_streak: number;
  score: number;
  started_ledger: number;
  kicks: RawKickRecord[];
}

export interface RawLastRecap {
  player: string;
  with_pot: boolean;
  difficulty: number;
  duel_id: bigint;
  goals: number;
  score: number;
  won: boolean;
  payout: bigint;
  settled_ledger: number;
  kicks: RawKickRecord[];
}

export interface RawPlayerCareer {
  player: string;
  nickname: string;
  badges: number;
  series_played: number;
  series_won: number;
  total_goals: number;
  best_score: number;
  perfect_fives: number;
  total_xlm_won: bigint;
  last_played_ledger: number;
}

export interface RawLeaderboardEntry {
  player: string;
  nickname: string;
  badges: number;
  best_score: number;
  total_goals: number;
  series_won: number;
  perfect_fives: number;
}

export interface RawGlobalStats {
  total_series: number;
  total_kicks: number;
  total_goals: number;
  prize_pot: bigint;
  duel_escrow: bigint;
  total_duels: number;
  entry_fee: bigint;
  token: string;
}

export interface RawSettleSummary {
  goals: number;
  score: number;
  difficulty: number;
  won: boolean;
  perfect: boolean;
  payout: bigint;
  career: RawPlayerCareer;
}

export interface RawDuelMatch {
  duel_id: bigint;
  creator: string;
  challenger?: string;
  stake: bigint;
  difficulty: number;
  status: number;
  creator_goals: number;
  creator_score: number;
  creator_kicks: RawKickRecord[];
  challenger_goals: number;
  challenger_score: number;
  challenger_kicks: RawKickRecord[];
  winner?: string;
  is_tie: boolean;
  created_ledger: number;
  resolved_ledger: number;
}

export interface RawKickResult {
  record: RawKickRecord;
  auto_settled: boolean;
  final_goals: number;
  final_score: number;
  final_won: boolean;
  final_perfect: boolean;
  final_payout: bigint;
  duel_id: bigint;
  duel_status: number;
}

interface PenalesContractMethods {
  set_nickname: (
    args: { player: string; nickname: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawPlayerCareer>>;
  seed_pot: (
    args: { funder: string; amount: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<bigint>>;
  start_series: (
    args: {
      player: string;
      with_pot: boolean;
      difficulty: number;
      session_key: string;
    },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawActiveSeries>>;
  create_duel: (
    args: {
      creator: string;
      stake: bigint;
      difficulty: number;
      session_key: string;
    },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawDuelMatch>>;
  accept_duel: (
    args: {
      challenger: string;
      duel_id: bigint;
      session_key: string;
    },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawDuelMatch>>;
  cancel_duel: (
    args: { creator: string; duel_id: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawDuelMatch>>;
  forfeit_series: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<null>>;
  kick: (
    args: { player: string; aim: number; power: number },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKickResult>>;
  settle_series: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawSettleSummary>>;
  get_global_state: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawGlobalStats>>;
  get_leaderboard: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawLeaderboardEntry[]>>;
  get_active_series: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawActiveSeries | undefined>>;
  get_last_recap: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawLastRecap | undefined>>;
  get_career: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawPlayerCareer>>;
  get_duel: (
    args: { duel_id: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawDuelMatch | undefined>>;
  get_open_duels: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawDuelMatch[]>>;
}

export function stroopsToXlm(stroops: bigint | number): number {
  return Number(stroops) / STROOPS_PER_XLM;
}

export function xlmToStroops(xlm: number): bigint {
  if (!Number.isFinite(xlm) || xlm < 0) {
    throw new Error("El monto en XLM no puede ser negativo.");
  }
  return BigInt(Math.round(xlm * STROOPS_PER_XLM));
}

export function shortenAddress(address: string, head = 6, tail = 5): string {
  if (!address || address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

const CONTRACT_ERROR_MESSAGES: Record<number, string> = {
  1: "Ya tenés una tanda activa en curso. Terminá los 5 tiros o abandonala para abrir otra.",
  2: "No hay ninguna tanda activa abierta para tu cuenta.",
  3: "Ya completaste los 5 tiros de esta tanda.",
  4: "Todavía faltan penales por patear antes de liquidar la tanda.",
  5: "Elegí una de las 5 zonas válidas del arco.",
  6: "Elegí un estilo de disparo válido (Colocado o Fierrazo).",
  7: "El monto en XLM no es válido.",
  8: "Elegí una dificultad válida (Mejenga o Modo Keylor).",
  9: "La llave efímera de esta tanda expiró por ledger. Tocá 'Abandonar' para abrir una nueva.",
  10: "No encontramos ese Duelo 1v1 en Testnet (puede haber expirado su TTL de 48h).",
  11: "Este Duelo 1v1 ya no está abierto para nuevos retadores.",
  12: "No podés aceptar tu propio Duelo 1v1. Compartí el enlace con otro jugador.",
  13: "Este duelo ya no puede cancelarse porque un retador ya lo aceptó o terminó.",
  14: "Solo el creador del duelo puede realizar esta acción.",
  15: "El apodo debe tener entre 2 y 16 caracteres.",
};

function mapContractError(errVal: unknown): Error {
  const raw = String(errVal ?? "");
  const codeMatch =
    raw.match(/Error\(Contract,\s*#(\d+)\)/i) || raw.match(/^(\d+)$/);
  if (codeMatch) {
    const code = Number(codeMatch[1]);
    if (CONTRACT_ERROR_MESSAGES[code]) {
      return new Error(CONTRACT_ERROR_MESSAGES[code]);
    }
  }
  return new Error(raw || "Error al ejecutar la jugada en Soroban.");
}

function unwrapContractResult<T>(res: unknown): T {
  if (res && typeof res === "object") {
    const candidate = res as {
      isErr?: () => boolean;
      unwrap?: () => T;
      unwrapErr?: () => unknown;
      value?: T;
    };
    if (typeof candidate.isErr === "function" && candidate.isErr()) {
      const errVal =
        typeof candidate.unwrapErr === "function"
          ? candidate.unwrapErr()
          : "Error del contrato";
      throw mapContractError(errVal);
    }
    if (typeof candidate.unwrap === "function") {
      return candidate.unwrap();
    }
    if ("value" in candidate) {
      return candidate.value as T;
    }
  }
  return res as T;
}

// =========================================================
// Ephemeral Match Session Keypair (Zero-Popup Kicks & Auto-Settle)
// =========================================================

function sessionStorageKey(player: string): string {
  return `penales_cr_session_v4_${player}`;
}

export function getStoredSessionKeypair(
  player: string
): StellarSdk.Keypair | null {
  if (typeof window === "undefined") return null;
  try {
    const secret = window.localStorage.getItem(sessionStorageKey(player));
    if (!secret) return null;
    return StellarSdk.Keypair.fromSecret(secret);
  } catch {
    return null;
  }
}

export async function getOrCreateFundedSessionKeypair(
  player: string
): Promise<StellarSdk.Keypair> {
  let kp = getStoredSessionKeypair(player);
  if (!kp) {
    kp = StellarSdk.Keypair.random();
    try {
      window.localStorage.setItem(sessionStorageKey(player), kp.secret());
    } catch {
      // Proceed in-memory if localStorage is blocked
    }
  }

  const status = await checkAccountFunded(kp.publicKey());
  if (!status.funded) {
    await fundTestnetAccount(kp.publicKey());
  }

  return kp;
}

export function makeKeypairSigner(kp: StellarSdk.Keypair) {
  return async (
    xdr: string
  ): Promise<{ signedTxXdr: string; signerAddress: string }> => {
    const tx = StellarSdk.TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
    tx.sign(kp);
    return {
      signedTxXdr: tx.toXDR(),
      signerAddress: kp.publicKey(),
    };
  };
}

async function getClient(
  publicKey?: string,
  signTransaction?: contract.ClientOptions["signTransaction"]
) {
  return contract.Client.from<PenalesContractMethods>({
    contractId: CONTRACT_ID,
    rpcUrl: TESTNET_RPC_URL,
    networkPassphrase: NETWORK_PASSPHRASE,
    publicKey: publicKey ?? READ_ONLY_SOURCE,
    signTransaction,
  });
}

export async function fetchArenaOverview() {
  const client = await getClient();
  const [globalTx, boardTx, openDuelsTx] = await Promise.all([
    client.get_global_state(),
    client.get_leaderboard(),
    client.get_open_duels(),
  ]);
  const global = unwrapContractResult<RawGlobalStats>(globalTx.result);
  const leaderboard =
    unwrapContractResult<RawLeaderboardEntry[]>(boardTx.result) ?? [];
  const openDuels =
    unwrapContractResult<RawDuelMatch[]>(openDuelsTx.result) ?? [];
  return {
    totalSeries: Number(global.total_series),
    totalKicks: Number(global.total_kicks),
    totalGoals: Number(global.total_goals),
    totalDuels: Number(global.total_duels),
    prizePotXlm: stroopsToXlm(global.prize_pot),
    duelEscrowXlm: stroopsToXlm(global.duel_escrow),
    entryFeeXlm: stroopsToXlm(global.entry_fee),
    openDuels,
    leaderboard: leaderboard.map((item) => ({
      player: item.player,
      nickname: item.nickname || "",
      badges: Number(item.badges ?? 0),
      bestScore: Number(item.best_score),
      totalGoals: Number(item.total_goals),
      seriesWon: Number(item.series_won),
      perfectFives: Number(item.perfect_fives),
    })),
  };
}

export async function fetchPlayerState(player: string) {
  const client = await getClient(player);
  const [seriesTx, recapTx, careerTx] = await Promise.all([
    client.get_active_series({ player }),
    client.get_last_recap({ player }),
    client.get_career({ player }),
  ]);

  const activeSeries = unwrapContractResult<RawActiveSeries | undefined>(
    seriesTx.result
  );
  const lastRecap = unwrapContractResult<RawLastRecap | undefined>(
    recapTx.result
  );
  const career = unwrapContractResult<RawPlayerCareer>(careerTx.result);

  return {
    activeSeries: activeSeries ?? null,
    lastRecap: lastRecap ?? null,
    career,
  };
}

export async function fetchDuel(
  duelId: bigint | number
): Promise<RawDuelMatch | null> {
  const client = await getClient();
  const tx = await client.get_duel({ duel_id: BigInt(duelId) });
  const duel = unwrapContractResult<RawDuelMatch | undefined>(tx.result);
  return duel ?? null;
}

export async function setNicknameTx(
  player: string,
  nickname: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ career: RawPlayerCareer; txHash: string }> {
  const cleaned = nickname.trim();
  if (cleaned.length < 2 || cleaned.length > 16) {
    throw new Error("El apodo debe tener entre 2 y 16 caracteres.");
  }
  const client = await getClient(player, signTransaction);
  const tx = await client.set_nickname({ player, nickname: cleaned });
  const sent = await tx.signAndSend();
  return {
    career: unwrapContractResult<RawPlayerCareer>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function startSeriesTx(
  player: string,
  withPot: boolean,
  difficulty: DifficultyMode,
  sessionKey: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ series: RawActiveSeries; txHash: string }> {
  const client = await getClient(player, signTransaction);
  const tx = await client.start_series({
    player,
    with_pot: withPot,
    difficulty,
    session_key: sessionKey,
  });
  const sent = await tx.signAndSend();
  return {
    series: unwrapContractResult<RawActiveSeries>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function createDuelTx(
  creator: string,
  stakeXlm: number,
  difficulty: DifficultyMode,
  sessionKey: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ duel: RawDuelMatch; txHash: string }> {
  const client = await getClient(creator, signTransaction);
  const tx = await client.create_duel({
    creator,
    stake: xlmToStroops(stakeXlm),
    difficulty,
    session_key: sessionKey,
  });
  const sent = await tx.signAndSend();
  return {
    duel: unwrapContractResult<RawDuelMatch>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function acceptDuelTx(
  challenger: string,
  duelId: bigint | number,
  sessionKey: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ duel: RawDuelMatch; txHash: string }> {
  const client = await getClient(challenger, signTransaction);
  const tx = await client.accept_duel({
    challenger,
    duel_id: BigInt(duelId),
    session_key: sessionKey,
  });
  const sent = await tx.signAndSend();
  return {
    duel: unwrapContractResult<RawDuelMatch>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function cancelDuelTx(
  creator: string,
  duelId: bigint | number,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ duel: RawDuelMatch; txHash: string }> {
  const client = await getClient(creator, signTransaction);
  const tx = await client.cancel_duel({
    creator,
    duel_id: BigInt(duelId),
  });
  const sent = await tx.signAndSend();
  return {
    duel: unwrapContractResult<RawDuelMatch>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function kickPenaltyTx(
  player: string,
  aim: AimZone,
  power: ShotPowerMode,
  signerPublicKey: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ result: RawKickResult; txHash: string }> {
  const client = await getClient(signerPublicKey, signTransaction);
  const tx = await client.kick({ player, aim, power });
  const sent = await tx.signAndSend();
  const result = unwrapContractResult<RawKickResult>(sent.result);
  let txHash = sent.sendTransactionResponse?.hash ?? "";

  if (result.record.kick_number >= 5 && !result.auto_settled) {
    const settleTx = await client.settle_series({ player });
    const settleSent = await settleTx.signAndSend();
    const summary = unwrapContractResult<RawSettleSummary>(settleSent.result);
    const settleHash = settleSent.sendTransactionResponse?.hash ?? "";
    if (settleHash) txHash = settleHash;

    let duelStatus = result.duel_status;
    if (result.duel_id > 0n) {
      const updatedDuel = await fetchDuel(result.duel_id).catch(() => null);
      if (updatedDuel) duelStatus = updatedDuel.status;
    }

    return {
      result: {
        ...result,
        auto_settled: true,
        final_goals: summary.goals,
        final_score: summary.score,
        final_won: summary.won,
        final_perfect: summary.perfect,
        final_payout: summary.payout,
        duel_status: duelStatus,
      },
      txHash,
    };
  }

  return { result, txHash };
}

export async function settleSeriesTx(
  player: string,
  signerPublicKey: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ summary: RawSettleSummary; txHash: string }> {
  const client = await getClient(signerPublicKey, signTransaction);
  const tx = await client.settle_series({ player });
  const sent = await tx.signAndSend();
  return {
    summary: unwrapContractResult<RawSettleSummary>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function forfeitSeriesTx(
  player: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<string> {
  const client = await getClient(player, signTransaction);
  const tx = await client.forfeit_series({ player });
  const sent = await tx.signAndSend();
  unwrapContractResult<null>(sent.result);
  return sent.sendTransactionResponse?.hash ?? "";
}

export async function seedPrizePotTx(
  funder: string,
  amountXlm: number,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ newPotXlm: number; txHash: string }> {
  const client = await getClient(funder, signTransaction);
  const tx = await client.seed_pot({
    funder,
    amount: xlmToStroops(amountXlm),
  });
  const sent = await tx.signAndSend();
  const potStroops = unwrapContractResult<bigint>(sent.result);
  return {
    newPotXlm: stroopsToXlm(potStroops),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function fundTestnetAccount(address: string): Promise<void> {
  const res = await fetch(
    `https://friendbot.stellar.org?addr=${encodeURIComponent(address)}`
  );
  if (!res.ok) {
    throw new Error(
      "Friendbot no pudo acreditar XLM de prueba. Intentá de nuevo."
    );
  }
}

export async function checkAccountFunded(
  address: string
): Promise<{ funded: boolean; xlmBalance: number }> {
  const horizon = new StellarSdk.Horizon.Server(TESTNET_HORIZON_URL);
  try {
    const account = await horizon.loadAccount(address);
    const native = account.balances.find((b) => b.asset_type === "native");
    return {
      funded: true,
      xlmBalance: native ? Number(native.balance) : 0,
    };
  } catch (error) {
    if (error instanceof StellarSdk.NotFoundError) {
      return { funded: false, xlmBalance: 0 };
    }
    return { funded: true, xlmBalance: 0 };
  }
}
