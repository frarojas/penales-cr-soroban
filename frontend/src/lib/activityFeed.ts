import * as StellarSdk from "@stellar/stellar-sdk";
import {
  CONTRACT_ID,
  TESTNET_RPC_URL,
  shortenAddress,
  stroopsToXlm,
  type OnChainActivityItem,
} from "./penalesMeta";

export type { OnChainActivityItem } from "./penalesMeta";

function safeNative(scVal: StellarSdk.xdr.ScVal): unknown {
  try {
    return StellarSdk.scValToNative(scVal);
  } catch {
    return null;
  }
}

/**
 * Fetches recent typed `#[contractevent]` logs directly from Stellar Soroban Testnet RPC
 * (`server.getEvents`) for our deployed contract — showcasing real on-chain indexability!
 */
export async function fetchRecentOnChainActivity(
  limit = 8
): Promise<OnChainActivityItem[]> {
  try {
    const server = new StellarSdk.rpc.Server(TESTNET_RPC_URL);
    const latest = await server.getLatestLedger();
    // Look back ~10,000 ledgers (~14 hours) to stay well within RPC retention limits
    const startLedger = Math.max(1, latest.sequence - 10_000);

    const res = await server.getEvents({
      startLedger,
      filters: [
        {
          type: "contract",
          contractIds: [CONTRACT_ID],
        },
      ],
      limit: 40,
    });

    const items: OnChainActivityItem[] = [];

    for (const ev of res.events) {
      const topic0 = ev.topic?.[0] ? String(safeNative(ev.topic[0]) ?? "") : "";
      const topic1 = ev.topic?.[1] ? safeNative(ev.topic[1]) : null;
      const val = ev.value
        ? (safeNative(ev.value) as Record<string, unknown> | null)
        : null;
      const txHash = (ev as unknown as { txHash?: string }).txHash;

      if (topic0 === "pot_seeded" && val) {
        const actorAddress = typeof topic1 === "string" ? topic1 : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Sponsor";
        const amount = stroopsToXlm(BigInt(String(val.amount ?? 0)));
        const total = stroopsToXlm(BigInt(String(val.pot_total ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "pot",
          actorAddress,
          actorShort,
          headline: `${actorShort} sumó +${amount.toFixed(2)} XLM al Pozo`,
          detail: `Pozo acumulado: ${total.toFixed(2)} XLM`,
          txHash,
        });
      } else if (topic0 === "series_settled" && val) {
        const actorAddress = typeof topic1 === "string" ? topic1 : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Jugador";
        const goals = Number(val.goals ?? 0);
        const score = Number(val.score ?? 0);
        const diff = Number(val.difficulty ?? 0) === 1 ? "Modo Keylor" : "Mejenga";
        const payout = stroopsToXlm(BigInt(String(val.payout ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "settled",
          actorAddress,
          actorShort,
          headline: `${actorShort} cerró ${goals}/5 (${score} pts · ${diff})`,
          detail:
            payout > 0
              ? `Cobró +${payout.toFixed(2)} XLM en Testnet`
              : goals === 5
                ? "¡Trofeo 5/5 Oro desbloqueado!"
                : "Récord registrado en Persistent::Career",
          txHash,
        });
      } else if (topic0 === "duel_ready" && val) {
        const duelId = String(topic1 ?? val.duel_id ?? "?");
        const actorAddress =
          typeof val.creator === "string" ? val.creator : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Creador";
        const goals = Number(val.creator_goals ?? 0);
        const stake = stroopsToXlm(BigInt(String(val.stake ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "duel_ready",
          actorAddress,
          actorShort,
          headline: `Duelo #${duelId} abierto por ${actorShort} (${goals}/5)`,
          detail:
            stake > 0
              ? `Apuesta: ${stake.toFixed(2)} XLM · Esperando retador`
              : "Duelo amistoso 0 XLM · Esperando retador",
          txHash,
        });
      } else if (topic0 === "duel_resolved" && val) {
        const duelId = String(topic1 ?? val.duel_id ?? "?");
        const isTie = Boolean(val.is_tie);
        const sdRounds = Number(val.sudden_death_rounds ?? 0);
        const actorAddress =
          typeof val.winner === "string" ? val.winner : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : undefined;
        const total = stroopsToXlm(BigInt(String(val.total_payout ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "duel_resolved",
          actorAddress,
          actorShort,
          headline: isTie
            ? `Duelo #${duelId} terminó en empate`
            : `${actorShort ?? "Ganador"} ganó el Duelo #${duelId}${sdRounds > 0 ? ` en Muerte Súbita (${sdRounds}r)` : ""}`,
          detail:
            total > 0
              ? isTie
                ? "Apuestas devueltas a ambos jugadores"
                : `Premio cobrado: +${total.toFixed(2)} XLM`
              : "Duelo amistoso resuelto en Soroban",
          txHash,
        });
      } else if (topic0 === "keeper_duel_created" && val) {
        const kdId = String(topic1 ?? "?");
        const actorAddress =
          typeof val.shooter === "string" ? val.shooter : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Pateador";
        const stake = stroopsToXlm(BigInt(String(val.stake ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "keeper_duel",
          actorAddress,
          actorShort,
          headline: `Reto Keylor #${kdId} sellado por ${actorShort}`,
          detail:
            stake > 0
              ? `Commit-Reveal SHA-256 · Apuesta ${stake.toFixed(2)} XLM · Busca portero`
              : "Commit-Reveal SHA-256 amistoso · Busca portero",
          txHash,
        });
      } else if (topic0 === "keeper_duel_resolved" && val) {
        const kdId = String(topic1 ?? "?");
        const actorAddress =
          typeof val.winner === "string" ? val.winner : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Ganador";
        const goals = Number(val.shooter_goals ?? 0);
        const saves = Number(val.keeper_saves ?? 0);
        const total = stroopsToXlm(BigInt(String(val.total_payout ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "keeper_duel",
          actorAddress,
          actorShort,
          headline: `${actorShort} ganó el Reto Keylor #${kdId} (${goals} goles / ${saves} atajadas)`,
          detail:
            total > 0
              ? `SHA-256 verificado en Soroban · +${total.toFixed(2)} XLM`
              : "SHA-256 verificado en Soroban · Duelo amistoso",
          txHash,
        });
      } else if (topic0 === "season_closed" && val) {
        const sId = String(topic1 ?? "?");
        const actorAddress =
          typeof val.champion === "string" ? val.champion : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Campeón";
        const score = Number(val.best_score ?? 0);
        const prize = stroopsToXlm(BigInt(String(val.prize_awarded ?? 0)));
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "season",
          actorAddress,
          actorShort,
          headline: `${actorShort} ganó la Copa Pura Vida #${sId} (${score} pts)`,
          detail:
            prize > 0
              ? `Salón de la Fama · Premio de temporada +${prize.toFixed(2)} XLM`
              : "Coronado en el Salón de la Fama on-chain",
          txHash,
        });
      } else if (topic0 === "nickname_updated" && val) {
        const actorAddress = typeof topic1 === "string" ? topic1 : undefined;
        const actorShort = actorAddress
          ? shortenAddress(actorAddress, 4, 4)
          : "Jugador";
        const nick = String(val.nickname ?? "");
        items.push({
          id: ev.id,
          ledger: ev.ledger,
          kind: "nickname",
          actorAddress,
          actorShort,
          headline: `${actorShort} estrenó alias "${nick}"`,
          detail: "Perfil actualizado en Persistent::Career",
          txHash,
        });
      }
    }

    return items.reverse().slice(0, limit);
  } catch {
    return [];
  }
}
