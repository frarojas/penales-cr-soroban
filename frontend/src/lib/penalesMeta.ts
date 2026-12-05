export const CONTRACT_ID =
  "CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT";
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

export const AIM_ZONE_LABELS: Record<AimZone, string> = {
  0: "Ángulo Izq",
  1: "Raso Izq",
  2: "Panenka",
  3: "Ángulo Der",
  4: "Raso Der",
};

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
  {
    bit: 1 << 4,
    label: "Rey del 1v1",
    desc: "Ganar un Duelo 1v1 o Reto Keylor on-chain",
  },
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
  sudden_death_rounds: number;
  creator_sd_goals: number;
  challenger_sd_goals: number;
  winner?: string;
  is_tie: boolean;
  created_ledger: number;
  resolved_ledger: number;
}

export interface RawKeeperDuel {
  kduel_id: bigint;
  shooter: string;
  keeper?: string;
  stake: bigint;
  commit_hash: Uint8Array;
  status: number; // 0=WaitingKeeper, 1=WaitingReveal, 2=Resolved, 3=Cancelled
  keeper_dives: number[];
  kicks: RawKickRecord[];
  shooter_goals: number;
  keeper_saves: number;
  winner?: string;
  created_ledger: number;
  reveal_deadline_ledger: number;
  resolved_ledger: number;
}

export interface RawSeasonInfo {
  season_id: number;
  started_ledger: number;
  ends_ledger: number;
  series_count: number;
}

export interface RawSeasonChampion {
  season_id: number;
  champion: string;
  nickname: string;
  best_score: number;
  prize_awarded: bigint;
  closed_ledger: number;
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
  kind:
    | "pot"
    | "settled"
    | "duel_ready"
    | "duel_resolved"
    | "keeper_duel"
    | "season"
    | "nickname"
    | "kick";
  headline: string;
  detail: string;
  txHash?: string;
  actorAddress?: string;
  actorShort?: string;
}

export interface StoredKeeperDuelSecret {
  kduelId: string;
  shooter: string;
  aims: AimZone[];
  powers: ShotPowerMode[];
  saltHex: string;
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

/**
 * Builds the exact 26-byte commit preimage `[aim0, pow0, ..., aim4, pow4, salt(16)]`
 * that matches Soroban `compute_keeper_duel_commit` byte-for-byte.
 */
export function buildKeeperDuelPreimage(
  aims: readonly number[],
  powers: readonly number[],
  salt: Uint8Array
): Uint8Array {
  if (aims.length !== 5 || powers.length !== 5 || salt.length !== 16) {
    throw new Error(
      "El compromiso requiere exactamente 5 tiros, 5 potencias y una sal de 16 bytes."
    );
  }
  const preimage = new Uint8Array(26);
  for (let i = 0; i < 5; i += 1) {
    preimage[i * 2] = aims[i] & 0xff;
    preimage[i * 2 + 1] = powers[i] & 0xff;
  }
  preimage.set(salt, 10);
  return preimage;
}

/**
 * Computes SHA-256 commit hash via native Web Crypto API (`crypto.subtle.digest`)
 * matching Soroban's `env.crypto().sha256(&preimage)`.
 */
export async function computeKeeperDuelCommitHash(
  aims: readonly number[],
  powers: readonly number[],
  salt: Uint8Array
): Promise<Uint8Array> {
  const preimage = buildKeeperDuelPreimage(aims, powers, salt);
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    preimage.buffer.slice(
      preimage.byteOffset,
      preimage.byteOffset + preimage.byteLength
    ) as ArrayBuffer
  );
  return new Uint8Array(digest);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/i, "");
  if (clean.length % 2 !== 0) {
    throw new Error("Hex inválido.");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function saveKeeperDuelSecret(secret: StoredKeeperDuelSecret): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `penales_cr_kduel_v5_${secret.kduelId}`,
      JSON.stringify(secret)
    );
  } catch {
    // Ignore storage limits
  }
}

export function loadKeeperDuelSecret(
  kduelId: bigint | number | string
): StoredKeeperDuelSecret | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      `penales_cr_kduel_v5_${String(kduelId)}`
    );
    if (!raw) return null;
    return JSON.parse(raw) as StoredKeeperDuelSecret;
  } catch {
    return null;
  }
}

/**
 * Encodes a Commit-Reveal secret into a portable backup code (`PCR5-<aims>-<powers>-<saltHex>`)
 * so the shooter can still reveal from another browser or device if localStorage is cleared.
 */
export function encodeKeeperDuelBackupCode(
  secret: Pick<StoredKeeperDuelSecret, "aims" | "powers" | "saltHex">
): string {
  const aimsStr = secret.aims.join("");
  const powersStr = secret.powers.join("");
  return `PCR5-${aimsStr}-${powersStr}-${secret.saltHex.toLowerCase()}`;
}

export function parseKeeperDuelBackupCode(code: string): {
  aims: AimZone[];
  powers: ShotPowerMode[];
  saltHex: string;
} | null {
  const match = code
    .trim()
    .match(/^PCR5-([0-4]{5})-([01]{5})-([0-9a-fA-F]{32})$/);
  if (!match) return null;
  return {
    aims: match[1].split("").map((c) => Number(c) as AimZone),
    powers: match[2].split("").map((c) => Number(c) as ShotPowerMode),
    saltHex: match[3].toLowerCase(),
  };
}
