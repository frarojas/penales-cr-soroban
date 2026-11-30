import { Clock, Database, RefreshCw } from "lucide-react";
import { shortenAddress } from "../lib/penalesContract";
import type { LiveTtlSnapshot } from "../lib/ttlInspector";

interface TtlMonitorPanelProps {
  ttlSnapshot: LiveTtlSnapshot | null;
  isLoading: boolean;
  onRefresh: () => void;
}

export function TtlMonitorPanel({
  ttlSnapshot,
  isLoading,
  onRefresh,
}: TtlMonitorPanelProps) {
  return (
    <section
      className="panel-card ttl-panel"
      aria-labelledby="ttl-monitor-heading"
    >
      <div className="panel-header">
        <div>
          <h2 id="ttl-monitor-heading" className="panel-title">
            <Database size={20} strokeWidth={2.1} aria-hidden="true" />
            <span>Monitor de TTL en Vivo (Soroban RPC)</span>
          </h2>
          <p className="panel-subtitle">
            Lectura directa de <code>liveUntilLedgerSeq</code> en Testnet
            {ttlSnapshot
              ? ` · Ledger actual #${ttlSnapshot.latestLedger.toLocaleString("en-US")} · Jugador: ${shortenAddress(ttlSnapshot.inspectedPlayer)}`
              : " · Consultando ledgers…"}
          </p>
        </div>

        <button
          type="button"
          className="btn-secondary-sm"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <RefreshCw
            size={15}
            strokeWidth={2}
            className={isLoading ? "spin-opt-in" : undefined}
            aria-hidden="true"
          />
          <span>{isLoading ? "Leyendo…" : "Refrescar TTL"}</span>
        </button>
      </div>

      <div className="ttl-grid">
        {(ttlSnapshot?.entries ?? []).map((entry) => (
          <article
            key={entry.id}
            className={`ttl-item ttl-item--${entry.tier.toLowerCase()}${
              entry.active ? " ttl-item--active" : " ttl-item--idle"
            }`}
          >
            <div className="ttl-item__top">
              <span className={`tier-pill tier-pill--${entry.tier.toLowerCase()}`}>
                {entry.tier}
              </span>
              <span className="ttl-item__duration">
                <Clock size={13} strokeWidth={2.2} aria-hidden="true" />
                {entry.humanRemaining}
              </span>
            </div>

            <h3 className="ttl-item__key">{entry.keyLabel}</h3>

            <div
              className="ttl-meter"
              role="progressbar"
              aria-valuenow={entry.percentRemaining}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Vida útil restante de ${entry.keyLabel}`}
            >
              <div
                className="ttl-meter__fill"
                style={{ width: `${entry.percentRemaining}%` }}
              />
            </div>

            <div className="ttl-item__numbers">
              <span>
                {entry.active
                  ? `${entry.remainingLedgers.toLocaleString("en-US")} ledgers restantes`
                  : "0 ledgers (no ocupa espacio en ledger)"}
              </span>
              {entry.liveUntilLedger && (
                <span>
                  Expira #{entry.liveUntilLedger.toLocaleString("en-US")}
                </span>
              )}
            </div>

            <p className="ttl-item__note">{entry.policyNote}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
