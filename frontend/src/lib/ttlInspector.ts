import * as StellarSdk from "@stellar/stellar-sdk";
import {
  CONTRACT_ID,
  READ_ONLY_SOURCE,
  TESTNET_RPC_URL,
} from "./penalesContract";

export const DAY_IN_LEDGERS = 17_280;
export const INSTANCE_MAX_LEDGERS = 30 * DAY_IN_LEDGERS; // 518,400
export const CAREER_MAX_LEDGERS = 120 * DAY_IN_LEDGERS; // 2,073,600
export const SERIES_MAX_LEDGERS = 2 * DAY_IN_LEDGERS; // 34,560
export const RECAP_MAX_LEDGERS = DAY_IN_LEDGERS; // 17,280

export interface TtlEntryReading {
  id: "instance" | "career" | "series" | "recap";
  tier: "Instance" | "Persistent" | "Temporary";
  keyLabel: string;
  active: boolean;
  liveUntilLedger: number | null;
  remainingLedgers: number;
  maxTargetLedgers: number;
  percentRemaining: number;
  humanRemaining: string;
  policyNote: string;
}

export interface LiveTtlSnapshot {
  latestLedger: number;
  inspectedPlayer: string;
  entries: TtlEntryReading[];
}

export function formatLedgersDuration(ledgers: number): string {
  if (ledgers <= 0) return "Expirado / Sin entrada";
  const totalSeconds = ledgers * 5;
  const days = totalSeconds / 86_400;
  if (days >= 2) {
    return `~${days.toFixed(1)} días`;
  }
  const hours = totalSeconds / 3_600;
  if (hours >= 1) {
    return `~${hours.toFixed(1)} horas`;
  }
  const minutes = Math.max(1, Math.round(totalSeconds / 60));
  return `~${minutes} min`;
}

async function safeGetLiveUntil(
  server: StellarSdk.rpc.Server,
  keyScVal: StellarSdk.xdr.ScVal,
  durability: StellarSdk.rpc.Durability
): Promise<number | null> {
  try {
    const res = await server.getContractData(CONTRACT_ID, keyScVal, durability);
    return res.liveUntilLedgerSeq ?? null;
  } catch {
    return null;
  }
}

export async function inspectContractTtls(
  playerAddress?: string | null
): Promise<LiveTtlSnapshot> {
  const server = new StellarSdk.rpc.Server(TESTNET_RPC_URL);
  const inspectedPlayer = playerAddress || READ_ONLY_SOURCE;

  const latest = await server.getLatestLedger();
  const currentSeq = latest.sequence;

  const contractObj = new StellarSdk.Contract(CONTRACT_ID);
  const instanceFootprintKey = contractObj.getFootprint();

  const playerScVal = new StellarSdk.Address(inspectedPlayer).toScVal();
  const careerKey = StellarSdk.xdr.ScVal.scvVec([
    StellarSdk.xdr.ScVal.scvSymbol("Career"),
    playerScVal,
  ]);
  const seriesKey = StellarSdk.xdr.ScVal.scvVec([
    StellarSdk.xdr.ScVal.scvSymbol("Series"),
    playerScVal,
  ]);
  const recapKey = StellarSdk.xdr.ScVal.scvVec([
    StellarSdk.xdr.ScVal.scvSymbol("Recap"),
    playerScVal,
  ]);

  const [instRes, careerUntil, seriesUntil, recapUntil] = await Promise.all([
    server.getLedgerEntries(instanceFootprintKey).catch(() => ({ entries: [] })),
    safeGetLiveUntil(server, careerKey, StellarSdk.rpc.Durability.Persistent),
    safeGetLiveUntil(server, seriesKey, StellarSdk.rpc.Durability.Temporary),
    safeGetLiveUntil(server, recapKey, StellarSdk.rpc.Durability.Temporary),
  ]);

  const instUntil = instRes.entries[0]?.liveUntilLedgerSeq ?? null;

  const buildEntry = (
    id: TtlEntryReading["id"],
    tier: TtlEntryReading["tier"],
    keyLabel: string,
    liveUntil: number | null,
    maxTargetLedgers: number,
    policyNote: string
  ): TtlEntryReading => {
    const remaining =
      liveUntil !== null ? Math.max(0, liveUntil - currentSeq) : 0;
    const pct =
      liveUntil !== null
        ? Math.min(100, Math.max(3, Math.round((remaining / maxTargetLedgers) * 100)))
        : 0;
    return {
      id,
      tier,
      keyLabel,
      active: liveUntil !== null && remaining > 0,
      liveUntilLedger: liveUntil,
      remainingLedgers: remaining,
      maxTargetLedgers,
      percentRemaining: pct,
      humanRemaining:
        liveUntil !== null ? formatLedgersDuration(remaining) : "Sin entrada activa",
      policyNote,
    };
  };

  return {
    latestLedger: currentSeq,
    inspectedPlayer,
    entries: [
      buildEntry(
        "series",
        "Temporary",
        "DataKey::Series(player) · Tanda, sesión y duelos",
        seriesUntil,
        SERIES_MAX_LEDGERS,
        "Guarda la tanda activa y la llave efímera con expiración explícita por ledger (720 ledgers): auto-liquida en el 5.º penal y revoca la sesión al instante. Los Duelos 1v1 (DataKey::Duel) usan el mismo tier Temporary (~48h)."
      ),
      buildEntry(
        "recap",
        "Temporary",
        "DataKey::Recap(player) · Repetición 24h",
        recapUntil,
        RECAP_MAX_LEDGERS,
        "Guarda los 5 tiros recién jugados (incluyendo dificultad y duelo) por ~24h (17,280 ledgers) y expira automáticamente."
      ),
      buildEntry(
        "career",
        "Persistent",
        "DataKey::Career(player) · Trofeos y carrera",
        careerUntil,
        CAREER_MAX_LEDGERS,
        "Récord histórico irremplazable: cada 5.º penal auto-liquidado lo extiende a ~120 días (2,073,600 ledgers)."
      ),
      buildEntry(
        "instance",
        "Instance",
        "ContractInstance · Pozo XLM, escrow y Top 5",
        instUntil,
        INSTANCE_MAX_LEDGERS,
        "Comparte 1 único TTL económico con el Wasm del contrato (~30 días = 518,400 ledgers) protegiendo el pozo, el escrow 1v1 y el Top 5."
      ),
    ],
  };
}
