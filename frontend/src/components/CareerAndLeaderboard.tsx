import { Award, Medal, Trophy } from "lucide-react";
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
}

export function CareerAndLeaderboard({
  walletAddress,
  career,
  lastRecap,
  leaderboard,
}: CareerAndLeaderboardProps) {
  return (
    <div className="dual-panels">
      <section className="panel-card" aria-labelledby="career-heading">
        <div className="panel-header">
          <div>
            <h2 id="career-heading" className="panel-title">
              <Award size={20} strokeWidth={2.1} aria-hidden="true" />
              <span>Tu Carrera Persistente (120 días TTL)</span>
            </h2>
            <p className="panel-subtitle">
              {walletAddress
                ? `Guardado en Persistent::Career(${shortenAddress(walletAddress)})`
                : "Conectá tu wallet en Testnet para registrar trofeos y récords propios"}
            </p>
          </div>
        </div>

        {walletAddress && career ? (
          <>
            <dl className="career-stats-grid">
              <div className="career-stat-box">
                <dt>Mejor puntaje</dt>
                <dd>{career.best_score} pts</dd>
              </div>
              <div className="career-stat-box">
                <dt>Goles anotados</dt>
                <dd>{career.total_goals}</dd>
              </div>
              <div className="career-stat-box">
                <dt>Tandas ganadas</dt>
                <dd>
                  {career.series_won} / {career.series_played}
                </dd>
              </div>
              <div className="career-stat-box">
                <dt>Trofeos 5/5 Oro</dt>
                <dd>{career.perfect_fives}</dd>
              </div>
              <div className="career-stat-box career-stat-box--wide">
                <dt>Total ganado del pozo</dt>
                <dd>{stroopsToXlm(career.total_xlm_won).toFixed(2)} XLM</dd>
              </div>
            </dl>

            {lastRecap && (
              <div className="recap-strip">
                <div className="recap-strip__head">
                  <strong>
                    Última tanda cerrada ({lastRecap.goals}/5 goles ·{" "}
                    {lastRecap.score} pts)
                  </strong>
                  <span>Temporary::Recap (~24h TTL)</span>
                </div>
                <div className="recap-pills">
                  {lastRecap.kicks.map((k) => (
                    <span
                      key={k.kick_number}
                      className={`recap-pill recap-pill--${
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
                          ? "Palo"
                          : "Atajada"}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="empty-state-copy">
            Tus goles, tandas perfectas (5/5) y premios en XLM se guardan en
            almacenamiento <code>persistent()</code> cada vez que liquidás una
            tanda.
          </p>
        )}
      </section>

      <section className="panel-card" aria-labelledby="leaderboard-caption">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Trophy size={20} strokeWidth={2.1} aria-hidden="true" />
              <span>Goleadores Top 5 en Testnet</span>
            </h2>
            <p className="panel-subtitle">
              Almacenado en <code>Instance::Board</code> (TTL compartido con el
              contrato)
            </p>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="leaderboard-caption"
          className="table-wrapper"
        >
          <table className="leaderboard-table">
            <caption id="leaderboard-caption" className="sr-only">
              Tabla de los 5 mejores puntajes en Tanda de Penales CR
            </caption>
            <thead>
              <tr>
                <th scope="col">Jugador</th>
                <th scope="col">Mejor puntaje</th>
                <th scope="col">Goles</th>
                <th scope="col">Victorias</th>
                <th scope="col">5/5 Oro</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.length === 0 ? (
                <tr>
                  <th scope="row">Sin registros aún</th>
                  <td>0 pts</td>
                  <td>0</td>
                  <td>0</td>
                  <td>0</td>
                </tr>
              ) : (
                leaderboard.map((row, idx) => {
                  const isMe = walletAddress === row.player;
                  return (
                    <tr
                      key={row.player}
                      className={isMe ? "row-highlight" : undefined}
                    >
                      <th scope="row">
                        <span className="rank-badge">#{idx + 1}</span>
                        <code>{shortenAddress(row.player, 6, 5)}</code>
                        {idx === 0 && (
                          <Medal
                            size={15}
                            strokeWidth={2.2}
                            className="gold-medal-icon"
                            aria-hidden="true"
                          />
                        )}
                      </th>
                      <td>
                        <strong>{row.bestScore} pts</strong>
                      </td>
                      <td>{row.totalGoals}</td>
                      <td>{row.seriesWon}</td>
                      <td>{row.perfectFives}</td>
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
