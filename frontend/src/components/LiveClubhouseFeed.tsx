import {
  Activity,
  ArrowUpRight,
  RefreshCw,
  Shield,
  Swords,
  XCircle,
} from "lucide-react";
import {
  resolveActivityHeadline,
  shortenAddress,
  stroopsToXlm,
  type OnChainActivityItem,
  type RawDuelMatch,
} from "../lib/penalesMeta";

interface LiveClubhouseFeedProps {
  openDuels: RawDuelMatch[];
  activityItems: OnChainActivityItem[];
  nicknameMap: Record<string, string>;
  walletAddress: string | null;
  isBusy: boolean;
  isLoadingFeed: boolean;
  onAcceptDuel: (duel: RawDuelMatch) => void;
  onCancelDuel: (duelId: bigint) => void;
  onRefreshFeed: () => void;
}

export function LiveClubhouseFeed({
  openDuels,
  activityItems,
  nicknameMap,
  walletAddress,
  isBusy,
  isLoadingFeed,
  onAcceptDuel,
  onCancelDuel,
  onRefreshFeed,
}: LiveClubhouseFeedProps) {
  return (
    <div className="clubhouse-grid clubhouse-feed-grid">
      <section
        className="clubhouse-ledger"
        aria-labelledby="open-duels-heading"
      >
        <div className="section-head">
          <div className="section-head__title-group">
            <h2 id="open-duels-heading" className="section-title">
              <Swords size={22} strokeWidth={2.2} aria-hidden="true" />
              <span>Lobby de Duelos 1v1 Abiertos</span>
            </h2>
            <p className="section-desc">
              Retos listos en Stellar Soroban esperando rival. Aceptá uno en un
              clic y superá la marca del creador en 5 penales.
            </p>
          </div>
          <span className="lobby-count-pill">
            {openDuels.length} {openDuels.length === 1 ? "activo" : "activos"}
          </span>
        </div>

        {openDuels.length === 0 ? (
          <div className="empty-locker">
            <p>
              No hay duelos abiertos en el lobby ahora mismo. Seleccioná la
              pestaña <strong>Duelo 1v1</strong> arriba para abrir el primero
              (amistoso o con apuesta XLM) y aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <ul className="duel-lobby-list">
            {openDuels.map((duel) => {
              const isMine = walletAddress === duel.creator;
              const stakeXlm = stroopsToXlm(duel.stake);
              const isKeylor = duel.difficulty === 1;
              const creatorNick = nicknameMap[duel.creator];
              return (
                <li key={String(duel.duel_id)} className="duel-lobby-row">
                  <div className="duel-lobby-row__info">
                    <div className="duel-lobby-row__top">
                      <span className="duel-lobby-id">
                        Duelo #{String(duel.duel_id)}
                      </span>
                      <span
                        className={`duel-diff-pill${
                          isKeylor ? " duel-diff-pill--keylor" : ""
                        }`}
                      >
                        {isKeylor && (
                          <Shield size={12} strokeWidth={2.4} aria-hidden="true" />
                        )}
                        <span>{isKeylor ? "Keylor 1.5×" : "Mejenga"}</span>
                      </span>
                      <span className="duel-stake-tag">
                        {stakeXlm > 0
                          ? `${stakeXlm.toFixed(2)} XLM`
                          : "Amistoso"}
                      </span>
                    </div>
                    <p className="duel-lobby-row__meta">
                      Creador:{" "}
                      {creatorNick ? (
                        <>
                          <strong>{creatorNick}</strong>{" "}
                          <code>({shortenAddress(duel.creator, 4, 4)})</code>
                        </>
                      ) : (
                        <code>{shortenAddress(duel.creator, 5, 4)}</code>
                      )}{" "}
                      · Meta a vencer:{" "}
                      <strong>
                        {duel.creator_goals}/5 ({duel.creator_score} pts)
                      </strong>
                    </p>
                  </div>

                  <div className="duel-lobby-row__action">
                    {isMine ? (
                      <button
                        type="button"
                        className="btn-lobby-cancel"
                        disabled={isBusy}
                        onClick={() => onCancelDuel(duel.duel_id)}
                      >
                        <XCircle size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-lobby-accept"
                        disabled={isBusy}
                        onClick={() => onAcceptDuel(duel)}
                      >
                        <Swords size={15} strokeWidth={2.3} aria-hidden="true" />
                        <span>
                          {walletAddress ? "Aceptar Reto" : "Conectar y Retar"}
                        </span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        className="clubhouse-board"
        aria-labelledby="activity-feed-heading"
      >
        <div className="section-head">
          <div className="section-head__title-group">
            <h2 id="activity-feed-heading" className="section-title">
              <Activity size={22} strokeWidth={2.2} aria-hidden="true" />
              <span>Actividad en Cadena</span>
            </h2>
            <p className="section-desc">
              Eventos tipados leídos en tiempo real vía{" "}
              <code>server.getEvents()</code> desde Soroban Testnet RPC.
            </p>
          </div>
          <button
            type="button"
            className="btn-refresh-ttl"
            disabled={isLoadingFeed}
            onClick={onRefreshFeed}
          >
            <RefreshCw
              size={15}
              strokeWidth={2.2}
              className={isLoadingFeed ? "spin-icon" : undefined}
              aria-hidden="true"
            />
            <span>{isLoadingFeed ? "Leyendo…" : "Actualizar"}</span>
          </button>
        </div>

        {activityItems.length === 0 ? (
          <div className="empty-locker">
            <p>
              {isLoadingFeed
                ? "Consultando eventos recientes en Soroban Testnet RPC…"
                : "Todavía no hay eventos recientes en las últimas horas. ¡Liquidá una tanda o creá un duelo para estrenar el feed en vivo!"}
            </p>
          </div>
        ) : (
          <ol className="activity-feed-list">
            {activityItems.map((item) => (
              <li
                key={item.id}
                className={`activity-feed-row activity-feed-row--${item.kind}`}
              >
                <div className="activity-feed-row__main">
                  <strong className="activity-feed-row__headline">
                    {resolveActivityHeadline(item, nicknameMap)}
                  </strong>
                  <span className="activity-feed-row__detail">
                    {item.detail}
                  </span>
                </div>
                <div className="activity-feed-row__meta">
                  <span className="activity-ledger-pill">
                    L#{item.ledger}
                  </span>
                  {item.txHash && (
                    <a
                      href={`https://stellar.expert/explorer/testnet/tx/${item.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="activity-tx-link"
                      aria-label={`Ver transacción del ledger ${item.ledger}`}
                    >
                      <span>Tx</span>
                      <ArrowUpRight size={13} strokeWidth={2.3} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
