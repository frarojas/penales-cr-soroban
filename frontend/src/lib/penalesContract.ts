import * as StellarSdk from "@stellar/stellar-sdk";
import { contract } from "@stellar/stellar-sdk";
import {
  CONTRACT_ID,
  NETWORK_PASSPHRASE,
  READ_ONLY_SOURCE,
  TESTNET_HORIZON_URL,
  TESTNET_RPC_URL,
  stroopsToXlm,
  xlmToStroops,
  type AimZone,
  type DifficultyMode,
  type RawActiveSeries,
  type RawDuelMatch,
  type RawGlobalStats,
  type RawKeeperDuel,
  type RawKickResult,
  type RawLastRecap,
  type RawLeaderboardEntry,
  type RawPlayerCareer,
  type RawSeasonChampion,
  type RawSeasonInfo,
  type RawSettleSummary,
  type ShotPowerMode,
} from "./penalesMeta.ts";

export {
  AIM_ZONE_LABELS,
  BADGE_CATALOG,
  CONTRACT_ID,
  EXPLORER_CONTRACT_URL,
  NATIVE_XLM_SAC_ID,
  NETWORK_PASSPHRASE,
  READ_ONLY_SOURCE,
  STELLAR_LAB_URL,
  STROOPS_PER_XLM,
  TESTNET_HORIZON_URL,
  TESTNET_RPC_URL,
  buildKeeperDuelPreimage,
  buildNicknameMap,
  bytesToHex,
  computeKeeperDuelCommitHash,
  countUnlockedBadges,
  encodeKeeperDuelBackupCode,
  formatPlayerLabel,
  formatPosterFilename,
  hexToBytes,
  loadKeeperDuelSecret,
  parseKeeperDuelBackupCode,
  resolveActivityHeadline,
  saveKeeperDuelSecret,
  shortenAddress,
  stroopsToXlm,
  xlmToStroops,
  type AimZone,
  type BadgeMeta,
  type DifficultyMode,
  type OnChainActivityItem,
  type RawActiveSeries,
  type RawDuelMatch,
  type RawGlobalStats,
  type RawKeeperDuel,
  type RawKickRecord,
  type RawKickResult,
  type RawLastRecap,
  type RawLeaderboardEntry,
  type RawPlayerCareer,
  type RawSeasonChampion,
  type RawSeasonInfo,
  type RawSettleSummary,
  type ShotPowerMode,
  type StoredKeeperDuelSecret,
} from "./penalesMeta.ts";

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
  create_keeper_duel: (
    args: { shooter: string; stake: bigint; commit_hash: Uint8Array },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel>>;
  accept_keeper_duel: (
    args: { keeper: string; kduel_id: bigint; dives: number[] },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel>>;
  reveal_keeper_duel: (
    args: {
      shooter: string;
      kduel_id: bigint;
      aims: number[];
      powers: number[];
      salt: Uint8Array;
    },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel>>;
  cancel_keeper_duel: (
    args: { shooter: string; kduel_id: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel>>;
  claim_keeper_duel_timeout: (
    args: { keeper: string; kduel_id: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel>>;
  get_keeper_duel: (
    args: { kduel_id: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel | undefined>>;
  get_open_keeper_duels: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKeeperDuel[]>>;
  advance_season: (
    args: { caller: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawSeasonChampion>>;
  get_season_info: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawSeasonInfo>>;
  get_hall_of_fame: (
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawSeasonChampion[]>>;
}

// Helpers re-exported from ./penalesMeta.ts above.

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
  16: "La revelación no coincide con el hash SHA-256 comprometido en cadena.",
  17: "Debés elegir exactamente 5 vuelos válidos del portero (zonas 0 a 4).",
  18: "Todavía no ha vencido el plazo de 24h para que el pateador revele sus tiros.",
  19: "La Copa Pura Vida actual todavía está en curso.",
  20: "Aún no hay jugadores en el Top 5 para coronar campeón de temporada.",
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
  return `penales_cr_session_v5_${player}`;
}

export function getStoredSessionPublicKey(player: string): string | null {
  return getStoredSessionKeypair(player)?.publicKey() ?? null;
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
  const [globalTx, boardTx, openDuelsTx, openKDuelsTx, seasonTx, hofTx] =
    await Promise.all([
      client.get_global_state(),
      client.get_leaderboard(),
      client.get_open_duels(),
      client.get_open_keeper_duels(),
      client.get_season_info(),
      client.get_hall_of_fame(),
    ]);
  const global = unwrapContractResult<RawGlobalStats>(globalTx.result);
  const leaderboard =
    unwrapContractResult<RawLeaderboardEntry[]>(boardTx.result) ?? [];
  const openDuels =
    unwrapContractResult<RawDuelMatch[]>(openDuelsTx.result) ?? [];
  const openKeeperDuels =
    unwrapContractResult<RawKeeperDuel[]>(openKDuelsTx.result) ?? [];
  const season = unwrapContractResult<RawSeasonInfo>(seasonTx.result);
  const hallOfFame =
    unwrapContractResult<RawSeasonChampion[]>(hofTx.result) ?? [];
  return {
    totalSeries: Number(global.total_series),
    totalKicks: Number(global.total_kicks),
    totalGoals: Number(global.total_goals),
    totalDuels: Number(global.total_duels),
    prizePotXlm: stroopsToXlm(global.prize_pot),
    duelEscrowXlm: stroopsToXlm(global.duel_escrow),
    entryFeeXlm: stroopsToXlm(global.entry_fee),
    openDuels,
    openKeeperDuels,
    season,
    hallOfFame,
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

const nicknameRpcCache = new Map<string, string>();

export async function fetchPlayerNicknames(
  addresses: string[]
): Promise<Record<string, string>> {
  const unique = Array.from(
    new Set(addresses.filter((a) => Boolean(a) && a.startsWith("G")))
  );
  const result: Record<string, string> = {};
  const toFetch: string[] = [];

  for (const addr of unique) {
    if (nicknameRpcCache.has(addr)) {
      const cached = nicknameRpcCache.get(addr) ?? "";
      if (cached) result[addr] = cached;
    } else if (toFetch.length < 10) {
      toFetch.push(addr);
    }
  }

  if (toFetch.length > 0) {
    try {
      const client = await getClient();
      const settled = await Promise.allSettled(
        toFetch.map(async (player) => {
          const tx = await client.get_career({ player });
          const career = unwrapContractResult<RawPlayerCareer>(tx.result);
          return { player, nickname: career.nickname?.trim() ?? "" };
        })
      );
      for (const item of settled) {
        if (item.status === "fulfilled") {
          nicknameRpcCache.set(item.value.player, item.value.nickname);
          if (item.value.nickname) {
            result[item.value.player] = item.value.nickname;
          }
        }
      }
    } catch {
      // Fall back gracefully to short addresses
    }
  }

  return result;
}

export function cachePlayerNickname(player: string, nickname: string): void {
  if (player && nickname.trim()) {
    nicknameRpcCache.set(player, nickname.trim());
  }
}

export async function fetchDuel(
  duelId: bigint | number
): Promise<RawDuelMatch | null> {
  const client = await getClient();
  const tx = await client.get_duel({ duel_id: BigInt(duelId) });
  const duel = unwrapContractResult<RawDuelMatch | undefined>(tx.result);
  return duel ?? null;
}

export async function fetchKeeperDuel(
  kduelId: bigint | number
): Promise<RawKeeperDuel | null> {
  const client = await getClient();
  const tx = await client.get_keeper_duel({ kduel_id: BigInt(kduelId) });
  const kduel = unwrapContractResult<RawKeeperDuel | undefined>(tx.result);
  return kduel ?? null;
}

export async function createKeeperDuelTx(
  shooter: string,
  stakeXlm: number,
  commitHash: Uint8Array,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ kduel: RawKeeperDuel; txHash: string }> {
  const client = await getClient(shooter, signTransaction);
  const tx = await client.create_keeper_duel({
    shooter,
    stake: xlmToStroops(stakeXlm),
    commit_hash: commitHash,
  });
  const sent = await tx.signAndSend();
  return {
    kduel: unwrapContractResult<RawKeeperDuel>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function acceptKeeperDuelTx(
  keeper: string,
  kduelId: bigint | number,
  dives: number[],
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ kduel: RawKeeperDuel; txHash: string }> {
  const client = await getClient(keeper, signTransaction);
  const tx = await client.accept_keeper_duel({
    keeper,
    kduel_id: BigInt(kduelId),
    dives,
  });
  const sent = await tx.signAndSend();
  return {
    kduel: unwrapContractResult<RawKeeperDuel>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function revealKeeperDuelTx(
  shooter: string,
  kduelId: bigint | number,
  aims: number[],
  powers: number[],
  salt: Uint8Array,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ kduel: RawKeeperDuel; txHash: string }> {
  const client = await getClient(shooter, signTransaction);
  const tx = await client.reveal_keeper_duel({
    shooter,
    kduel_id: BigInt(kduelId),
    aims,
    powers,
    salt,
  });
  const sent = await tx.signAndSend();
  return {
    kduel: unwrapContractResult<RawKeeperDuel>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function cancelKeeperDuelTx(
  shooter: string,
  kduelId: bigint | number,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ kduel: RawKeeperDuel; txHash: string }> {
  const client = await getClient(shooter, signTransaction);
  const tx = await client.cancel_keeper_duel({
    shooter,
    kduel_id: BigInt(kduelId),
  });
  const sent = await tx.signAndSend();
  return {
    kduel: unwrapContractResult<RawKeeperDuel>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function claimKeeperDuelTimeoutTx(
  keeper: string,
  kduelId: bigint | number,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ kduel: RawKeeperDuel; txHash: string }> {
  const client = await getClient(keeper, signTransaction);
  const tx = await client.claim_keeper_duel_timeout({
    keeper,
    kduel_id: BigInt(kduelId),
  });
  const sent = await tx.signAndSend();
  return {
    kduel: unwrapContractResult<RawKeeperDuel>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function advanceSeasonTx(
  caller: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ champion: RawSeasonChampion; txHash: string }> {
  const client = await getClient(caller, signTransaction);
  const tx = await client.advance_season({ caller });
  const sent = await tx.signAndSend();
  return {
    champion: unwrapContractResult<RawSeasonChampion>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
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
