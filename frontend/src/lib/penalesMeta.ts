export const CONTRACT_ID =
  "CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE";
export const NATIVE_XLM_SAC_ID =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const TESTNET_HORIZON_URL = "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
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

export interface OnChainActivityItem {
  id: string;
  ledger: number;
  kind: "pot" | "settled" | "duel_ready" | "duel_resolved" | "nickname" | "kick";
  headline: string;
  detail: string;
  txHash?: string;
  actorAddress?: string;
  actorShort?: string;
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

export function buildNicknameMap(
  entries: Array<{ player?: string | null; nickname?: string | null }>
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const entry of entries) {
    const addr = entry.player?.trim();
    const nick = entry.nickname?.trim();
    if (addr && nick) {
      map[addr] = nick;
    }
  }
  return map;
}

export function formatPlayerLabel(
  address: string | null | undefined,
  nicknameMap: Record<string, string>,
  head = 5,
  tail = 4
): string {
  if (!address) return "—";
  const nick = nicknameMap[address]?.trim();
  return nick || shortenAddress(address, head, tail);
}

export function resolveActivityHeadline(
  item: OnChainActivityItem,
  nicknameMap: Record<string, string>
): string {
  if (!item.actorAddress || !item.actorShort) return item.headline;
  const nick = nicknameMap[item.actorAddress]?.trim();
  if (!nick || item.kind === "nickname") return item.headline;
  return item.headline.replace(item.actorShort, nick);
}

export function formatPosterFilename(goals: number, score: number): string {
  const safeGoals = Math.max(0, Math.min(5, Math.floor(goals)));
  const safeScore = Math.max(0, Math.floor(score));
  return `penales-cr-${safeGoals}de5-${safeScore}pts.png`;
}
