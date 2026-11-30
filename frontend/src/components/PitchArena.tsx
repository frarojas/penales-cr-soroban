import { Target, Zap } from "lucide-react";
import type {
  AimZone,
  RawKickRecord,
  ShotPowerMode,
} from "../lib/penalesContract";

const ZONE_LABELS: Record<AimZone, { title: string; subtitle: string }> = {
  0: { title: "Izquierda", subtitle: "Poste izq." },
  1: { title: "Centro", subtitle: "Panenka (+20)" },
  2: { title: "Derecha", subtitle: "Poste der." },
};

function outcomeLabel(outcome: number): {
  text: string;
  tone: "goal" | "saved" | "post";
} {
  if (outcome === 0) return { text: "¡GOL!", tone: "goal" };
  if (outcome === 2) return { text: "¡TRAVESAÑO!", tone: "post" };
  return { text: "ATAJADA", tone: "saved" };
}

interface PitchArenaProps {
  selectedAim: AimZone;
  selectedPower: ShotPowerMode;
  onSelectAim: (aim: AimZone) => void;
  onSelectPower: (power: ShotPowerMode) => void;
  onShoot: () => void;
  hasActiveSeries: boolean;
  seriesComplete: boolean;
  isShooting: boolean;
  kicks: RawKickRecord[];
  lastKick: RawKickRecord | null;
  currentGoals: number;
  currentScore: number;
  currentStreak: number;
}

export function PitchArena({
  selectedAim,
  selectedPower,
  onSelectAim,
  onSelectPower,
  onShoot,
  hasActiveSeries,
  seriesComplete,
  isShooting,
  kicks,
  lastKick,
  currentGoals,
  currentScore,
  currentStreak,
}: PitchArenaProps) {
  const keeperZone = lastKick ? (lastKick.keeper_dive as AimZone) : null;
  const ballZone = lastKick ? (lastKick.aim as AimZone) : null;
  const lastOutcome = lastKick ? outcomeLabel(lastKick.outcome) : null;

  return (
    <div className="pitch-arena">
      <div className="scoreboard-bar" aria-label="Marcador de la tanda actual">
        <div className="scoreboard-stat">
          <span className="scoreboard-kicker">GOLES</span>
          <strong className="scoreboard-num">
            {currentGoals}
            <small>/5</small>
          </strong>
        </div>

        <div className="kick-lights" role="list" aria-label="Tiros de la tanda">
          {[1, 2, 3, 4, 5].map((num) => {
            const kick = kicks.find((k) => k.kick_number === num);
            const state = !kick
              ? "pending"
              : kick.outcome === 0
                ? "goal"
                : kick.outcome === 2
                  ? "post"
                  : "saved";
            const label = !kick
              ? `Tiro ${num}: pendiente`
              : `Tiro ${num}: ${outcomeLabel(kick.outcome).text}`;
            return (
              <div
                key={num}
                role="listitem"
                aria-label={label}
                title={label}
                className={`kick-light kick-light--${state}`}
              >
                <span>{num}</span>
              </div>
            );
          })}
        </div>

        <div className="scoreboard-stat scoreboard-stat--right">
          <span className="scoreboard-kicker">
            PUNTOS {currentStreak >= 2 ? `· RACHA x${currentStreak}` : ""}
          </span>
          <strong className="scoreboard-num scoreboard-num--gold">
            {currentScore}
          </strong>
        </div>
      </div>

      <div className="goal-stage">
        {lastKick && lastOutcome && (
          <div
            key={`${lastKick.kick_number}-${lastKick.outcome}-${lastKick.points_awarded}`}
            className={`shot-banner shot-banner--${lastOutcome.tone}`}
            role="status"
            aria-live="polite"
          >
            <strong>{lastOutcome.text}</strong>
            <span>
              Tiro #{lastKick.kick_number}: pateaste a{" "}
              {ZONE_LABELS[lastKick.aim as AimZone]?.title.toLowerCase()} y el
              portero voló a{" "}
              {ZONE_LABELS[lastKick.keeper_dive as AimZone]?.title.toLowerCase()}
              {lastKick.points_awarded > 0
                ? ` (+${lastKick.points_awarded} pts)`
                : ""}
            </span>
          </div>
        )}

        <div className="goal-frame-wrap">
          <svg
            className="goal-svg"
            viewBox="0 0 600 280"
            role="img"
            aria-label="Arco de fútbol con portero de Soroban"
          >
            <defs>
              <pattern
                id="goal-net"
                width="18"
                height="18"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 0 9 L 9 0 L 18 9 L 9 18 Z"
                  fill="none"
                  stroke="rgba(235, 245, 238, 0.16)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {/* Turf & penalty box lines */}
            <rect x="0" y="210" width="600" height="70" fill="#0d291c" />
            <line
              x1="35"
              y1="210"
              x2="565"
              y2="210"
              stroke="rgba(245, 247, 242, 0.45)"
              strokeWidth="3"
            />
            <circle cx="300" cy="256" r="5" fill="#f5f7f2" opacity="0.85" />

            {/* Goal net & posts */}
            <rect
              x="76"
              y="34"
              width="448"
              height="176"
              fill="url(#goal-net)"
            />
            <path
              d="M 72 210 L 72 30 L 528 30 L 528 210"
              fill="none"
              stroke="#f5f7f2"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Goalkeeper silhouette */}
            <g
              className={`keeper-figure${
                keeperZone !== null ? ` keeper-figure--dive-${keeperZone}` : ""
              }`}
            >
              <circle cx="300" cy="112" r="15" fill="#f5b82e" />
              <rect
                x="282"
                y="129"
                width="36"
                height="44"
                rx="8"
                fill="#ef4b4b"
              />
              <line
                x1="282"
                y1="138"
                x2="248"
                y2="120"
                stroke="#ef4b4b"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <line
                x1="318"
                y1="138"
                x2="352"
                y2="120"
                stroke="#ef4b4b"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <circle cx="245" cy="118" r="7" fill="#f5f7f2" />
              <circle cx="355" cy="118" r="7" fill="#f5f7f2" />
              <line
                x1="290"
                y1="173"
                x2="282"
                y2="208"
                stroke="#132030"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <line
                x1="310"
                y1="173"
                x2="318"
                y2="208"
                stroke="#132030"
                strokeWidth="9"
                strokeLinecap="round"
              />
            </g>

            {/* Soccer ball resting or flying to target */}
            <g
              className={`ball-figure${
                ballZone !== null
                  ? ` ball-figure--zone-${ballZone}${
                      lastKick?.outcome === 2 ? " ball-figure--post" : ""
                    }`
                  : ""
              }`}
            >
              <circle
                cx="300"
                cy="252"
                r="12"
                fill="#f5f7f2"
                stroke="#101a15"
                strokeWidth="2.5"
              />
              <polygon
                points="300,245 306,249 304,256 296,256 294,249"
                fill="#101a15"
              />
            </g>
          </svg>

          <div
            className="aim-zones-overlay"
            role="radiogroup"
            aria-label="Elegí hacia qué zona del arco patear"
          >
            {([0, 1, 2] as AimZone[]).map((zone) => {
              const active = selectedAim === zone;
              return (
                <button
                  key={zone}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isShooting || seriesComplete}
                  className={`aim-zone-btn${active ? " aim-zone-btn--selected" : ""}`}
                  onClick={() => onSelectAim(zone)}
                >
                  <Target size={18} strokeWidth={2.2} aria-hidden="true" />
                  <strong>{ZONE_LABELS[zone].title}</strong>
                  <span>{ZONE_LABELS[zone].subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="shot-controls-row">
        <div
          className="power-toggle"
          role="radiogroup"
          aria-label="Estilo de disparo"
        >
          <button
            type="button"
            role="radio"
            aria-checked={selectedPower === 0}
            className={`power-option${selectedPower === 0 ? " power-option--active" : ""}`}
            disabled={isShooting || seriesComplete}
            onClick={() => onSelectPower(0)}
          >
            <Target size={16} strokeWidth={2.1} aria-hidden="true" />
            <div>
              <strong>Colocado</strong>
              <span>Seguro · 100 pts (120 al centro)</span>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={selectedPower === 1}
            className={`power-option${selectedPower === 1 ? " power-option--active" : ""}`}
            disabled={isShooting || seriesComplete}
            onClick={() => onSelectPower(1)}
          >
            <Zap size={16} strokeWidth={2.1} aria-hidden="true" />
            <div>
              <strong>Fierrazo</strong>
              <span>160 pts · 40% rompe manos · 15% palo</span>
            </div>
          </button>
        </div>

        {hasActiveSeries && !seriesComplete && (
          <button
            type="button"
            className="btn-shoot-primary"
            disabled={isShooting}
            onClick={onShoot}
          >
            {isShooting && <span className="spinner-dot" aria-hidden="true" />}
            <span>
              {isShooting
                ? "Firmando tiro en Soroban…"
                : `Patear penal #${kicks.length + 1} (${ZONE_LABELS[selectedAim].title})`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
