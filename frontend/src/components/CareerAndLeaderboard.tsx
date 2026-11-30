import { Award, Coins, Medal, Trophy } from "lucide-react";
import {
  shortenAddress,
  stroopsToXlm,
  type RawLastRecap,
  type RawPlayerCareer,
} from "../lib/penalesContract";

interface LeaderboardRow {
  player: string;
  bestScore: number;
  totalGoals: number;
  seriesWon: number;
  perfectFives: number;
}

interface CareerAndLeaderboardProps {
  walletAddress: string | null;
  career: RawPlayerCareer | null;
  lastRecap: RawLastRecap | null;
  leaderboard: LeaderboardRow[];
  overviewLoaded: boolean;
  totalSeries: number | null;
  totalGoals: number | null;
  isSeedingPot: boolean;
  onSeedPot: () => void;
  onConnectWallet: () => void;
}

export function CareerAndLeaderboard({
  walletAddress,
  career,
  lastRecap,
  leaderboard,
  overviewLoaded,
  totalSeries,
  totalGoals,
  isSeedingPot,
  onSeedPot,
  onConnectWallet,
}: CareerAndLeaderboardProps) {
  return (
    <div className="clubhouse-grid">
      <section className="clubhouse-ledger" aria-labelledby="career-heading">
        <div className="section-head">
          <div className="section-head__title-group">
            <h2 id="career-heading" className="section-title">
              <Award size={22} strokeWidth={2.2} aria-hidden="true" />
              <span>Vitrina del Jugador</span>
            </h2>
            <p className="section-desc">
              {walletAddress
                ? `Historial permanente de ${shortenAddress(walletAddress)} renovado a 120 días en cada tanda liquidada.`
                : "Conectá tu wallet en Testnet para guardar tus goles, trofeos 5/5 Oro y premios XLM."}
            </p>
          </div>
        </div>

        {walletAddress && career ? (
          <>
            <dl className="career-ledger-list">
              <div className="career-ledger-row">
                <dt>Mejor puntaje histórico</dt>
                <dd>{career.best_score} pts</dd>
              </div>
              <div className="career-ledger-row">
                <dt>Goles oficiales anotados</dt>
                <dd>{career.total_goals}</dd>
              </div>
              <div className="career-ledger-row">
                <dt>Tandas ganadas (3+ goles)</dt>
                <dd>
                  {career.series_won} de {career.series_played}
                </dd>
              </div>
              <div className="career-ledger-row">
                <dt>Trofeos 5/5 Oro Perfecto</dt>
                <dd>{career.perfect_fives}</dd>
              </div>
              <div className="career-ledger-row career-ledger-row--highlight">
                <dt>Premios cobrados del pozo</dt>
                <dd>{stroopsToXlm(career.total_xlm_won).toFixed(2)} XLM</dd>
              </div>
            </dl>

            {lastRecap && (
              <div className="recap-band">
                <h3 className="recap-band__title">
                  Última tanda oficial ({lastRecap.goals}/5 goles ·{" "}
                  {lastRecap.score} pts)
                </h3>
                <div className="recap-chips">
                  {lastRecap.kicks.map((k) => (
                    <span
                      key={k.kick_number}
                      className={`recap-chip recap-chip--${
                        k.outcome === 0
                          ? "goal"
                          : k.outcome === 2
                            ? "post"
                            : "saved"
                      }`}
                    >
                      #{k.kick_number}{" "}
                      {k.outcome === 0
                        ? "Gol"
                        : k.outcome === 2
                          ? "Travesaño"
                          : "Atajada"}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : walletAddress ? (
          <div className="empty-locker">
            <p>
              Ya estás conectado, pero aún no has liquidado tu primera tanda
              oficial en Testnet. Jugá 5 penales en Modo Libre o Modo Pozo para
              estrenar tu vitrina.
            </p>
          </div>
        ) : (
          <div className="empty-locker">
            <p>
              Podés practicar todo lo que querás en Calentamiento arriba, y
              cuando conectés tu wallet tus récords quedarán grabados en la
              blockchain por 120 días renovables.
            </p>
            <button
              type="button"
              className="btn-concrete-action"
              onClick={onConnectWallet}
            >
              Conectar Wallet Testnet
            </button>
          </div>
        )}
      </section>

      <section
        className="clubhouse-board"
        aria-labelledby="leaderboard-heading"
      >
        <div className="section-head">
          <div className="section-head__title-group">
            <h2 id="leaderboard-heading" className="section-title">
              <Trophy size={22} strokeWidth={2.2} aria-hidden="true" />
              <span>Goleadores Top 5 en Testnet</span>
            </h2>
            <p className="section-desc">
              {overviewLoaded && totalSeries !== null && totalGoals !== null
                ? `${totalSeries} tandas oficiales registradas · ${totalGoals} goles anotados en cadena.`
                : "Consultando estadísticas globales en Stellar Soroban Testnet…"}
            </p>
          </div>

          <button
            type="button"
            className="btn-sponsor-pot"
            disabled={isSeedingPot}
            onClick={onSeedPot}
          >
            <Coins size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>{isSeedingPot ? "Aportando…" : "+5 XLM al Pozo"}</span>
          </button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="leaderboard-heading"
          className="table-scroll-region"
        >
          <table className="stadium-table">
            <caption className="sr-only">
              Tabla oficial de los 5 mejores goleadores en Stellar Testnet
            </caption>
            <thead>
              <tr>
                <th scope="col">Jugador</th>
                <th scope="col">Puntaje</th>
                <th scope="col">Goles</th>
                <th scope="col">Ganadas</th>
                <th scope="col">5/5 Oro</th>
              </tr>
            </thead>
            <tbody>
              {!overviewLoaded ? (
                <tr>
                  <td colSpan={5} className="stadium-table__empty">
                    Cargando tabla de goleadores desde Soroban Testnet RPC…
                  </td>
                </tr>
              ) : leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={5} className="stadium-table__empty">
                    Aún no hay goleadores registrados en el Top 5. ¡Liquidá una
                    tanda oficial para estrenar el marcador!
                  </td>
                </tr>
              ) : (
                leaderboard.map((row, idx) => {
                  const isMe = walletAddress === row.player;
                  return (
                    <tr
                      key={row.player}
                      className={isMe ? "stadium-table__me" : undefined}
                    >
                      <th scope="row" data-label="Jugador">
                        <span className="rank-num">#{idx + 1}</span>
                        <code>{shortenAddress(row.player, 5, 4)}</code>
                        {idx === 0 && (
                          <Medal
                            size={16}
                            strokeWidth={2.2}
                            className="leader-medal"
                            aria-hidden="true"
                          />
                        )}
                      </th>
                      <td data-label="Puntaje">
                        <strong>{row.bestScore} pts</strong>
                      </td>
                      <td data-label="Goles">{row.totalGoals}</td>
                      <td data-label="Ganadas">{row.seriesWon}</td>
                      <td data-label="5/5 Oro">{row.perfectFives}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
