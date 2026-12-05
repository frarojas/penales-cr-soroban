import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Link2,
  RotateCcw,
  Share2,
  Swords,
  Trophy,
  X,
} from "lucide-react";
import {
  formatPlayerLabel,
  shortenAddress,
  stroopsToXlm,
  type DifficultyMode,
  type RawDuelMatch,
  type RawKickRecord,
} from "../lib/penalesMeta";
import { downloadMatchPosterPng } from "../lib/shareCardCanvas";

export interface MatchSummaryData {
  mode: "warmup" | "free" | "pot" | "duel";
  difficulty: DifficultyMode;
  goals: number;
  score: number;
  won: boolean;
  perfect: boolean;
  payoutXlm: number;
  kicks: RawKickRecord[];
  txHash?: string;
  duel?: RawDuelMatch | null;
  playerAddress?: string | null;
}

interface MatchSummaryModalProps {
  summary: MatchSummaryData | null;
  nicknameMap: Record<string, string>;
  unlockedBadgesCount?: number;
  onClose: () => void;
  onPlayAgain: () => void;
  onRequestRematch?: (stakeXlm: number, difficulty: DifficultyMode) => void;
}

function kickEmoji(outcome: number): string {
  if (outcome === 0) return "⚽";
  if (outcome === 2) return "🪵";
  return "🧤";
}

function kickLabel(outcome: number): string {
  if (outcome === 0) return "Gol";
  if (outcome === 2) return "Travesaño";
  return "Atajada";
}

export function buildDuelShareUrl(duelId: bigint | number): string {
  if (typeof window === "undefined") {
    return `https://frarojas.github.io/penales-cr-soroban/?duel=${duelId}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("duel", String(duelId));
  return url.toString();
}

export function MatchSummaryModal({
  summary,
  nicknameMap,
  unlockedBadgesCount = 0,
  onClose,
  onPlayAgain,
  onRequestRematch,
}: MatchSummaryModalProps) {
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedDuelLink, setCopiedDuelLink] = useState(false);
  const [downloadedPng, setDownloadedPng] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!summary) return;
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus();
    };
  }, [summary, onClose]);

  if (!summary) return null;

  const strip = summary.kicks.map((k) => kickEmoji(k.outcome)).join("");
  const diffLabel =
    summary.difficulty === 1 ? "Modo Keylor (1.5×)" : "Mejenga";
  const modeLabel =
    summary.mode === "duel"
      ? `Duelo 1v1 #${summary.duel?.duel_id ?? ""}`
      : summary.mode === "pot"
        ? "Modo Pozo XLM"
        : summary.mode === "free"
          ? "Tanda Oficial"
          : "Práctica Libre";

  const duelWaiting =
    summary.mode === "duel" && summary.duel && summary.duel.status === 1;
  const duelCompleted =
    summary.mode === "duel" && summary.duel && summary.duel.status === 3;
  const duelUrl =
    summary.duel && summary.duel.duel_id > 0n
      ? buildDuelShareUrl(summary.duel.duel_id)
      : null;

  let headline = summary.perfect
    ? "¡5/5 ORO PERFECTO!"
    : summary.won
      ? "¡VICTORIA PURA VIDA!"
      : "TANDA COMPLETADA";

  if (duelWaiting) {
    headline = `¡DUELO #${summary.duel!.duel_id} LISTO!`;
  } else if (duelCompleted && summary.duel) {
    if (summary.duel.is_tie) {
      headline = "¡EMPATE EN EL DUELO 1v1!";
    } else if (summary.duel.winner === summary.playerAddress) {
      headline = "¡GANASTE EL DUELO 1v1!";
    } else {
      headline = "EL RIVAL GANÓ EL DUELO";
    }
  }

  const buildShareText = (): string => {
    const lines = [
      `⚽ Tanda de Penales CR · ${modeLabel} (${diffLabel})`,
      `${strip} · ${summary.goals}/5 goles · ${summary.score} pts`,
    ];
    if (duelWaiting && duelUrl) {
      const stakeXlm = stroopsToXlm(summary.duel!.stake);
      lines.push(
        stakeXlm > 0
          ? `⚔️ Te reto en Stellar Testnet por ${stakeXlm.toFixed(2)} XLM. ¿Superás mis ${summary.goals} goles?`
          : `⚔️ Te reto en Stellar Testnet. ¿Superás mis ${summary.goals} goles (${summary.score} pts)?`
      );
      lines.push(`🔗 ${duelUrl}`);
    } else {
      if (summary.payoutXlm > 0) {
        lines.push(`🏆 Premio cobrado: +${summary.payoutXlm.toFixed(2)} XLM`);
      }
      lines.push("🔗 https://frarojas.github.io/penales-cr-soroban/");
    }
    return lines.join("\n");
  };

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadPoster = () => {
    try {
      downloadMatchPosterPng(summary, nicknameMap, unlockedBadgesCount);
      setDownloadedPng(true);
      window.setTimeout(() => setDownloadedPng(false), 2200);
    } catch {
      // Ignore canvas export failures
    }
  };

  const handleCopyDuelLink = async () => {
    if (!duelUrl) return;
    try {
      await navigator.clipboard.writeText(duelUrl);
      setCopiedDuelLink(true);
      window.setTimeout(() => setCopiedDuelLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="summary-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="summary-modal-card">
        <button
          ref={closeBtnRef}
          type="button"
          className="summary-modal-close"
          onClick={onClose}
          aria-label="Cerrar resumen"
        >
          <X size={18} strokeWidth={2.4} aria-hidden="true" />
        </button>

        <div className="summary-modal-header">
          <div className="summary-modal-badges">
            <span className="summary-chip summary-chip--mode">{modeLabel}</span>
            <span
              className={`summary-chip ${
                summary.difficulty === 1
                  ? "summary-chip--keylor"
                  : "summary-chip--normal"
              }`}
            >
              {diffLabel}
            </span>
          </div>
          <h2 id="summary-modal-title" className="summary-modal-title">
            {headline}
          </h2>
        </div>

        {/* Wordle-style 5-kick strip */}
        <div
          className="summary-kicks-strip"
          role="list"
          aria-label="Detalle de los 5 penales"
        >
          {summary.kicks.map((k) => {
            const tone =
              k.outcome === 0 ? "goal" : k.outcome === 2 ? "post" : "saved";
            return (
              <div
                key={k.kick_number}
                role="listitem"
                className={`summary-kick-tile summary-kick-tile--${tone}`}
              >
                <span className="summary-kick-tile__emoji" aria-hidden="true">
                  {kickEmoji(k.outcome)}
                </span>
                <strong className="summary-kick-tile__state">
                  {kickLabel(k.outcome)}
                </strong>
                <span className="summary-kick-tile__pts">
                  {k.points_awarded > 0 ? `+${k.points_awarded}` : "0"} pts
                </span>
              </div>
            );
          })}
        </div>

        {/* Key metrics */}
        <div className="summary-metrics-row">
          <div className="summary-metric">
            <span>Goles</span>
            <strong>{summary.goals}/5</strong>
          </div>
          <div className="summary-metric">
            <span>Puntaje</span>
            <strong>{summary.score}</strong>
          </div>
          <div className="summary-metric">
            <span>Premio XLM</span>
            <strong>
              {summary.payoutXlm > 0
                ? `+${summary.payoutXlm.toFixed(2)}`
                : "0.00"}
            </strong>
          </div>
        </div>

        {/* 1v1 PvP Duel comparison or share link box */}
        {duelWaiting && duelUrl && (
          <div className="summary-duel-box">
            <div className="summary-duel-box__head">
              <Swords size={18} strokeWidth={2.2} aria-hidden="true" />
              <strong>Compartí este enlace para retar a un amigo</strong>
            </div>
            <p className="summary-duel-box__desc">
              Tu marca quedó guardada en Soroban ({summary.goals} goles ·{" "}
              {summary.score} pts). Quien abra el enlace iguala la apuesta (
              {stroopsToXlm(summary.duel!.stake).toFixed(2)} XLM) y el ganador
              cobra al instante en el 5.º penal.
            </p>
            <div className="summary-duel-link-row">
              <code className="summary-duel-url">{duelUrl}</code>
              <button
                type="button"
                className="btn-concrete-action"
                onClick={() => void handleCopyDuelLink()}
              >
                {copiedDuelLink ? (
                  <Check size={16} strokeWidth={2.3} aria-hidden="true" />
                ) : (
                  <Link2 size={16} strokeWidth={2.3} aria-hidden="true" />
                )}
                <span>{copiedDuelLink ? "¡Enlace copiado!" : "Copiar link"}</span>
              </button>
            </div>
          </div>
        )}

        {duelCompleted && summary.duel && (
          <div className="summary-duel-box summary-duel-box--resolved">
            <div className="summary-duel-box__head">
              <Trophy size={18} strokeWidth={2.2} aria-hidden="true" />
              <strong>
                Marcador Oficial del Duelo #{String(summary.duel.duel_id)}
              </strong>
            </div>
            <div className="summary-duel-versus">
              <div>
                <span>
                  Creador (
                  {formatPlayerLabel(summary.duel.creator, nicknameMap, 4, 4)})
                </span>
                <strong>
                  {summary.duel.creator_goals}/5 ({summary.duel.creator_score}{" "}
                  pts)
                </strong>
                {nicknameMap[summary.duel.creator] && (
                  <small className="summary-duel-addr">
                    {shortenAddress(summary.duel.creator, 4, 4)}
                  </small>
                )}
              </div>
              <span className="summary-duel-vs">VS</span>
              <div>
                <span>
                  Retador (
                  {summary.duel.challenger
                    ? formatPlayerLabel(
                        summary.duel.challenger,
                        nicknameMap,
                        4,
                        4
                      )
                    : "—"}
                  )
                </span>
                <strong>
                  {summary.duel.challenger_goals}/5 (
                  {summary.duel.challenger_score} pts)
                </strong>
                {summary.duel.challenger &&
                  nicknameMap[summary.duel.challenger] && (
                    <small className="summary-duel-addr">
                      {shortenAddress(summary.duel.challenger, 4, 4)}
                    </small>
                  )}
              </div>
            </div>
            {summary.duel.sudden_death_rounds > 0 && (
              <p className="summary-sd-banner">
                ⚡ <strong>Muerte Súbita</strong> (
                {summary.duel.sudden_death_rounds}{" "}
                {summary.duel.sudden_death_rounds === 1 ? "ronda" : "rondas"}):{" "}
                {summary.duel.creator_sd_goals} –{" "}
                {summary.duel.challenger_sd_goals}
              </p>
            )}
          </div>
        )}

        {/* Shareable Wordle + PNG Poster + Rematch / Play Again CTA row */}
        <div className="summary-modal-actions">
          <button
            type="button"
            className="btn-primary-dock"
            onClick={() => void handleCopyResult()}
          >
            {copiedCard ? (
              <Check size={17} strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <Share2 size={17} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{copiedCard ? "¡Copiado!" : "Copiar texto"}</span>
          </button>

          <button
            type="button"
            className="btn-poster-download"
            onClick={handleDownloadPoster}
          >
            {downloadedPng ? (
              <Check size={16} strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <Download size={16} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{downloadedPng ? "¡PNG listo!" : "Descargar PNG"}</span>
          </button>

          {duelCompleted && summary.duel && onRequestRematch ? (
            <button
              type="button"
              className="btn-concrete-action"
              onClick={() => {
                onClose();
                onRequestRematch(
                  stroopsToXlm(summary.duel!.stake),
                  (summary.duel!.difficulty === 1 ? 1 : 0) as DifficultyMode
                );
              }}
            >
              <Swords size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Pedir Revancha</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn-concrete-action"
              onClick={() => {
                onClose();
                onPlayAgain();
              }}
            >
              <RotateCcw size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Jugar otra</span>
            </button>
          )}
        </div>

        {summary.txHash && (
          <div className="summary-modal-tx">
            <Copy size={13} aria-hidden="true" />
            <span>Liquidado automáticamente en el 5.º penal ·</span>
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${summary.txHash}`}
              target="_blank"
              rel="noreferrer"
            >
              Ver transacción en Stellar Expert
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
