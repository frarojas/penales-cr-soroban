import * as StellarSdk from "@stellar/stellar-sdk";
import { contract } from "@stellar/stellar-sdk";

export const CONTRACT_ID =
  "CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K";
export const NATIVE_XLM_SAC =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;
export const STELLAR_LAB_URL = `https://lab.stellar.org/r/testnet/contract/${CONTRACT_ID}`;
export const EXPLORER_CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

export const READ_ONLY_SOURCE =
  "GCJLYYUL76PUNEYTUMAQHDUHZQEVGUDODZVDE2H6ZFN3KWH4OCUQ5UKS";

export const STROOPS_PER_XLM = 10_000_000;

export type AimZone = 0 | 1 | 2; // 0=Left, 1=Center, 2=Right
export type ShotPowerMode = 0 | 1; // 0=Placed, 1=Power
export type ShotOutcomeCode = 0 | 1 | 2; // 0=Goal, 1=Saved, 2=Post

export interface RawKickRecord {
  kick_number: number;
  aim: number;
  power: number;
  keeper_dive: number;
  outcome: number;
  points_awarded: number;
}

export interface RawActiveSeries {
  player: string;
  with_pot: boolean;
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
  goals: number;
  score: number;
  won: boolean;
  payout: bigint;
  settled_ledger: number;
  kicks: RawKickRecord[];
}

export interface RawPlayerCareer {
  player: string;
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
  entry_fee: bigint;
  token: string;
}

export interface RawSettleSummary {
  goals: number;
  score: number;
  won: boolean;
  perfect: boolean;
  payout: bigint;
  career: RawPlayerCareer;
}

interface PenalesContractMethods {
  seed_pot: (
    args: { funder: string; amount: bigint },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<bigint>>;
  start_series: (
    args: { player: string; with_pot: boolean },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawActiveSeries>>;
  forfeit_series: (
    args: { player: string },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<null>>;
  kick: (
    args: { player: string; aim: number; power: number },
    options?: contract.MethodOptions
  ) => Promise<contract.AssembledTransaction<RawKickRecord>>;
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
}

export function stroopsToXlm(stroops: bigint | number): number {
  return Number(stroops) / STROOPS_PER_XLM;
}

export function xlmToStroops(xlm: number): bigint {
  if (!Number.isFinite(xlm) || xlm <= 0) {
    throw new Error("El monto en XLM debe ser mayor que 0.");
  }
  return BigInt(Math.round(xlm * STROOPS_PER_XLM));
}

export function shortenAddress(address: string, head = 6, tail = 5): string {
  if (!address || address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

const CONTRACT_ERROR_MESSAGES: Record<number, string> = {
  1: "Ya tenés una tanda activa en curso. Terminá los 5 tiros o descartala para abrir otra.",
  2: "No hay ninguna tanda activa abierta para tu cuenta.",
  3: "Ya completaste los 5 tiros de esta tanda. Hacé clic en Liquidar tanda.",
  4: "Todavía faltan penales por patear antes de liquidar la tanda.",
  5: "Elegí un ángulo válido (Izquierda, Centro o Derecha).",
  6: "Elegí un estilo de disparo válido (Colocado o Fierrazo).",
  7: "El monto en XLM debe ser mayor que cero.",
};

function mapContractError(errVal: unknown): Error {
  const raw = String(errVal ?? "");
  const codeMatch = raw.match(/Error\(Contract,\s*#(\d+)\)/i) || raw.match(/^(\d+)$/);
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
  const [globalTx, boardTx] = await Promise.all([
    client.get_global_state(),
    client.get_leaderboard(),
  ]);
  const global = unwrapContractResult<RawGlobalStats>(globalTx.result);
  const leaderboard = unwrapContractResult<RawLeaderboardEntry[]>(boardTx.result) ?? [];
  return {
    totalSeries: Number(global.total_series),
    totalKicks: Number(global.total_kicks),
    totalGoals: Number(global.total_goals),
    prizePotXlm: stroopsToXlm(global.prize_pot),
    entryFeeXlm: stroopsToXlm(global.entry_fee),
    leaderboard: leaderboard.map((item) => ({
      player: item.player,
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

export async function startSeriesTx(
  player: string,
  withPot: boolean,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ series: RawActiveSeries; txHash: string }> {
  const client = await getClient(player, signTransaction);
  const tx = await client.start_series({ player, with_pot: withPot });
  const sent = await tx.signAndSend();
  return {
    series: unwrapContractResult<RawActiveSeries>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function kickPenaltyTx(
  player: string,
  aim: AimZone,
  power: ShotPowerMode,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ record: RawKickRecord; txHash: string }> {
  const client = await getClient(player, signTransaction);
  const tx = await client.kick({ player, aim, power });
  const sent = await tx.signAndSend();
  return {
    record: unwrapContractResult<RawKickRecord>(sent.result),
    txHash: sent.sendTransactionResponse?.hash ?? "",
  };
}

export async function settleSeriesTx(
  player: string,
  signTransaction: contract.ClientOptions["signTransaction"]
): Promise<{ summary: RawSettleSummary; txHash: string }> {
  const client = await getClient(player, signTransaction);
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
    throw new Error("Friendbot no pudo acreditar XLM de prueba. Intentá de nuevo.");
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
