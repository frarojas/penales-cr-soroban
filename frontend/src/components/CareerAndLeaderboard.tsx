import { useEffect, useState, type FormEvent } from "react";
import {
  Award,
  Check,
  Coins,
  Crown,
  Medal,
  Sparkles,
  Tag,
  Trophy,
} from "lucide-react";
import {
  BADGE_CATALOG,
  countUnlockedBadges,
  shortenAddress,
  stroopsToXlm,
  type RawLastRecap,
  type RawPlayerCareer,
  type RawSeasonChampion,
  type RawSeasonInfo,
} from "../lib/penalesMeta";

export interface LeaderboardRow {
  player: string;
  nickname: string;
  badges: number;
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
  season: RawSeasonInfo | null;
  hallOfFame: RawSeasonChampion[];
  latestLedger: number | null;
  overviewLoaded: boolean;
  totalSeries: number | null;
  totalGoals: number | null;
  isSeedingPot: boolean;
  isSavingNickname: boolean;
  isAdvancingSeason: boolean;
  onSeedPot: () => void;
  onSaveNickname: (nickname: string) => void;
  onAdvanceSeason: () => void;
  onConnectWallet: () => void;
}

export function CareerAndLeaderboard({
  walletAddress,
  career,
  lastRecap,
  leaderboard,
  season,
  hallOfFame,
  latestLedger,
  overviewLoaded,
  totalSeries,
  totalGoals,
  isSeedingPot,
  isSavingNickname,
  isAdvancingSeason,
  onSeedPot,
  onSaveNickname,
  onAdvanceSeason,
  onConnectWallet,
}: CareerAndLeaderboardProps) {
  const [nickInput, setNickInput] = useState(career?.nickname ?? "");

  useEffect(() => {
    setNickInput(career?.nickname ?? "");
  }, [career?.nickname, walletAddress]);

  const handleNickSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nickInput.trim();
    if (trimmed.length < 2 || trimmed.length > 16 || isSavingNickname) return;
    onSaveNickname(trimmed);
  };

  const unlockedCount = career ? countUnlockedBadges(career.badges) : 0;
  const seasonLedgersLeft =
    season && latestLedger ? Math.max(0, season.ends_ledger - latestLedger) : null;
  const seasonDaysLeft =
    seasonLedgersLeft !== null ? (seasonLedgersLeft * 5) / 86_400 : null;
  const canCloseSeason = Boolean(
    season &&
      latestLedger &&
      latestLedger >= season.ends_ledger &&
      leaderboard.length > 0
  );

  return (
    <div className="clubhouse-grid">
      <section className="clubhouse-ledger" aria-labelledby="career-heading">
        <div className="section-head">
          <div className="section-head__title-group">
            <h2 id="career-heading" className="section-title">
              <Award size={22} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {career?.nickname
                  ? `Vitrina de ${career.nickname}`
                  : "Vitrina del Jugador"}
              </span>
            </h2>
            <p className="section-desc">
              {walletAddress
                ? `Historial permanente de ${shortenAddress(walletAddress)} renovado a 120 días en cada tanda liquidada.`
                : "Conectá tu wallet en Testnet para guardar tu apodo, logros, trofeos 5/5 Oro y premios XLM."}
            </p>
          </div>
        </div>

        {walletAddress && (
          <form className="nickname-form" onSubmit={handleNickSubmit}>
            <label htmlFor="tico-nickname-input" className="nickname-form__label">
              <Tag size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Tu apodo tico en el Top 5 (2–16 caracteres)</span>
            </label>
            <div className="nickname-form__row">
              <input
                id="tico-nickname-input"
                type="text"
                className="nickname-form__input"
                value={nickInput}
                onChange={(e) => setNickInput(e.target.value)}
                minLength={2}
                maxLength={16}
                placeholder="Ej. Saprissa10, TicoCR…"
                disabled={isSavingNickname}
              />
              <button
                type="submit"
                className="btn-nickname-save"
                disabled={
                  isSavingNickname ||
                  nickInput.trim().length < 2 ||
                  nickInput.trim() === (career?.nickname ?? "")
                }
              >
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                <span>{isSavingNickname ? "Guardando…" : "Guardar"}</span>
              </button>
            </div>
          </form>
        )}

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

            <div className="badges-shelf">
              <div className="badges-shelf__head">
                <h3 className="recap-band__title">
                  Logros on-chain ({unlockedCount}/{BADGE_CATALOG.length})
                </h3>
              </div>
              <ul className="badges-grid">
                {BADGE_CATALOG.map((badge) => {
                  const unlocked = (career.badges & badge.bit) !== 0;
                  return (
                    <li
                      key={badge.bit}
                      className={`badge-card${
                        unlocked ? " badge-card--unlocked" : ""
                      }`}
                    >
                      <span className="badge-card__title">
                        <Sparkles
                          size={14}
                          strokeWidth={2.3}
                          aria-hidden="true"
                        />
                        <strong>{badge.label}</strong>
                      </span>
                      <span className="badge-card__desc">{badge.desc}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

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
              oficial en Testnet. Jugá 5 penales en Modo Libre, Modo Pozo o
              Duelo 1v1 para estrenar tu vitrina y logros.
            </p>
          </div>
        ) : (
          <div className="empty-locker">
            <p>
              Podés practicar todo lo que querás en Calentamiento arriba, y
              cuando conectés tu wallet tu apodo, logros y récords quedarán
              grabados en la blockchain por 120 días renovables.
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
              <span>
                {season
                  ? `Copa Pura Vida #${season.season_id} · Top 5`
                  : "Goleadores Top 5 en Testnet"}
              </span>
            </h2>
            <p className="section-desc">
              {overviewLoaded && totalSeries !== null && totalGoals !== null
                ? `${totalSeries} tandas oficiales · ${totalGoals} goles en cadena${
                    seasonDaysLeft !== null
                      ? seasonDaysLeft > 0
                        ? ` · Cierra en ~${seasonDaysLeft.toFixed(1)} días (20% del pozo al #1).`
                        : " · ¡Copa lista para cerrar y premiar al #1!"
                      : "."
                  }`
                : "Consultando estadísticas globales en Stellar Soroban Testnet…"}
            </p>
          </div>

          <div className="board-head-actions">
            {canCloseSeason && (
              <button
                type="button"
                className="btn-lobby-accept"
                disabled={isAdvancingSeason}
                onClick={onAdvanceSeason}
              >
                <Crown size={15} strokeWidth={2.3} aria-hidden="true" />
                <span>
                  {isAdvancingSeason ? "Cerrando…" : "Coronar Campeón"}
                </span>
              </button>
            )}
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
                  const rowBadgeCount = countUnlockedBadges(row.badges);
                  return (
                    <tr
                      key={row.player}
                      className={isMe ? "stadium-table__me" : undefined}
                    >
                      <th scope="row" data-label="Jugador">
                        <span className="rank-num">#{idx + 1}</span>
                        <span className="leaderboard-player-id">
                          {row.nickname ? (
                            <>
                              <strong className="leaderboard-nick">
                                {row.nickname}
                              </strong>
                              <code className="leaderboard-addr-sub">
                                {shortenAddress(row.player, 4, 4)}
                              </code>
                            </>
                          ) : (
                            <code>{shortenAddress(row.player, 5, 4)}</code>
                          )}
                          {rowBadgeCount > 0 && (
                            <span
                              className="leaderboard-badges-pill"
                              title={`${rowBadgeCount} de ${BADGE_CATALOG.length} logros on-chain`}
                            >
                              {rowBadgeCount}/{BADGE_CATALOG.length}
                            </span>
                          )}
                        </span>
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

        {hallOfFame.length > 0 && (
          <div className="hof-strip">
            <h3 className="recap-band__title">
              <Crown size={15} strokeWidth={2.3} aria-hidden="true" />{" "}
              Salón de la Fama (Campeones de Copa)
            </h3>
            <ul className="hof-list">
              {hallOfFame.map((c) => (
                <li key={c.season_id} className="hof-pill">
                  <strong>Copa #{c.season_id}</strong>:{" "}
                  <span>
                    {c.nickname || shortenAddress(c.champion, 4, 4)} (
                    {c.best_score} pts)
                  </span>
                  {c.prize_awarded > 0n && (
                    <em>+{stroopsToXlm(c.prize_awarded).toFixed(2)} XLM</em>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
