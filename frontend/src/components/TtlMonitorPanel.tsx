import { useId } from "react";
import {
  ChevronDown,
  Clock,
  Database,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  CONTRACT_ID,
  EXPLORER_CONTRACT_URL,
  shortenAddress,
  STELLAR_LAB_URL,
} from "../lib/penalesContract";
import type { LiveTtlSnapshot } from "../lib/ttlInspector";
import { CopyIdButton } from "./CopyIdButton";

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
  const contractIdDom = useId();
  const hasRealSnapshot = Boolean(ttlSnapshot && ttlSnapshot.latestLedger > 0);
  const activeCount = hasRealSnapshot
    ? ttlSnapshot!.entries.filter((item) => item.active).length
    : 0;

  return (
    <details className="ttl-drawer">
      <summary className="ttl-drawer__summary">
        <div className="ttl-drawer__title-wrap">
          <Database size={20} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <span className="ttl-drawer__title">
              Inspector Soroban en Vivo · Arquitectura TTL de 3 Capas
            </span>
            <span className="ttl-drawer__meta">
              {hasRealSnapshot
                ? `Ledger Testnet #${ttlSnapshot!.latestLedger.toLocaleString("en-US")} · ${activeCount}/4 llaves activas`
                : isLoading
                  ? "Consultando liveUntilLedgerSeq en Soroban Testnet RPC…"
                  : "Abrí para consultar liveUntilLedgerSeq en tiempo real"}
            </span>
          </div>
        </div>

        <span className="ttl-drawer__toggle-label">
          <span>Inspeccionar TTL y Contrato</span>
          <ChevronDown
            size={18}
            strokeWidth={2.3}
            className="ttl-drawer__chevron"
            aria-hidden="true"
          />
        </span>
      </summary>

      <div className="ttl-drawer__body">
        <div className="ttl-toolbar">
          <div className="contract-proof-bar">
            <span>Contrato Testnet:</span>
            <span id={contractIdDom} className="sr-only">
              {CONTRACT_ID}
            </span>
            <code>{shortenAddress(CONTRACT_ID, 8, 6)}</code>
            <CopyIdButton
              targetId={contractIdDom}
              ariaLabel="Copiar dirección completa del contrato en Testnet"
            />
            <a
              href={STELLAR_LAB_URL}
              target="_blank"
              rel="noreferrer"
              className="proof-inline-link"
            >
              Stellar Lab
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
            </a>
            <a
              href={EXPLORER_CONTRACT_URL}
              target="_blank"
              rel="noreferrer"
              className="proof-inline-link"
            >
              Stellar Expert
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            className="btn-refresh-ttl"
            onClick={onRefresh}
            disabled={isLoading}
          >
            <RefreshCw
              size={15}
              strokeWidth={2.2}
              className={isLoading ? "spin-icon" : undefined}
              aria-hidden="true"
            />
            <span>{isLoading ? "Consultando…" : "Refrescar Ledgers"}</span>
          </button>
        </div>

        {!hasRealSnapshot ? (
          <p className="ttl-loading-state">
            {isLoading
              ? "Consultando entradas reales del ledger en soroban-testnet.stellar.org…"
              : "Aún no se recibieron datos del nodo Soroban Testnet RPC. Usá 'Refrescar Ledgers' para reintentar."}
          </p>
        ) : (
          <div className="ttl-ledger-rows">
            {ttlSnapshot!.entries.map((entry) => (
              <article
                key={entry.id}
                className={`ttl-row ttl-row--${entry.tier.toLowerCase()}${
                  entry.active ? " ttl-row--active" : " ttl-row--idle"
                }`}
              >
                <div className="ttl-row__header">
                  <h3 className="ttl-row__heading">{entry.keyLabel}</h3>
                  <div className="ttl-row__badges">
                    <span
                      className={`ttl-tier-tag ttl-tier-tag--${entry.tier.toLowerCase()}`}
                    >
                      {entry.tier}
                    </span>
                    <span className="ttl-row__clock">
                      <Clock size={13} strokeWidth={2.2} aria-hidden="true" />
                      {entry.humanRemaining}
                    </span>
                  </div>
                </div>

                <div
                  className="ttl-bar"
                  role="progressbar"
                  aria-valuenow={entry.percentRemaining}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Vida útil restante de ${entry.keyLabel}`}
                >
                  <div
                    className="ttl-bar__fill"
                    style={{ width: `${entry.percentRemaining}%` }}
                  />
                </div>

                <div className="ttl-row__stats">
                  <span>
                    {entry.active
                      ? `${entry.remainingLedgers.toLocaleString("en-US")} ledgers restantes`
                      : "0 ledgers (expirada o sin sesión abierta — cero renta)"}
                  </span>
                  {entry.liveUntilLedger && (
                    <span>
                      Vence en ledger #{entry.liveUntilLedger.toLocaleString("en-US")}
                    </span>
                  )}
                </div>

                <p className="ttl-row__policy">{entry.policyNote}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
