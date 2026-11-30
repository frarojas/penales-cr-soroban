import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AimZone,
  RawKickRecord,
  ShotPowerMode,
} from "../lib/penalesContract";
import { playAimTickSound } from "../lib/stadiumAudio";

const BALL_ORIGIN = { x: 560, y: 520 };

const GOAL_TARGETS: Record<
  AimZone,
  {
    x: number;
    yPlaced: number;
    yBlast: number;
    label: string;
  }
> = {
  0: {
    x: 392,
    yPlaced: 244,
    yBlast: 184,
    label: "Izquierda",
  },
  1: {
    x: 560,
    yPlaced: 170,
    yBlast: 158,
    label: "Panenka",
  },
  2: {
    x: 728,
    yPlaced: 244,
    yBlast: 184,
    label: "Derecha",
  },
};

function outcomeBannerInfo(
  kick: RawKickRecord
): { headline: string; detail: string; tone: "goal" | "saved" | "post" } {
  const zoneLabel = GOAL_TARGETS[kick.aim as AimZone]?.label ?? "Centro";
  const keeperLabel =
    GOAL_TARGETS[kick.keeper_dive as AimZone]?.label ?? "Centro";

  if (kick.outcome === 0) {
    const isPanenka = kick.aim === 1 && kick.power === 0;
    const isHandBreaker =
      kick.power === 1 && kick.aim === kick.keeper_dive;
    return {
      headline: isPanenka
        ? "¡GOLAZO PANENKA!"
        : isHandBreaker
          ? "¡ROMPIÓ LAS MANOS!"
          : kick.power === 1
            ? "¡GOLAZO AL ÁNGULO!"
            : "¡GOOOOL!",
      detail: `Tiro #${kick.kick_number} a ${zoneLabel.toLowerCase()} · arquero voló a ${keeperLabel.toLowerCase()} (+${kick.points_awarded} pts)`,
      tone: "goal",
    };
  }

  if (kick.outcome === 2) {
    return {
      headline: "¡AL TRAVESAÑO!",
      detail: `Tiro #${kick.kick_number}: fierrazo estrellado en el travesaño superior`,
      tone: "post",
    };
  }

  return {
    headline: "¡ATAJADÓN!",
    detail: `Tiro #${kick.kick_number}: el arquero adivinó ${keeperLabel.toLowerCase()} y desvió el balón`,
    tone: "saved",
  };
}

interface DragVectorState {
  active: boolean;
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  movedDist: number;
  powerPct: number;
  willShoot: boolean;
  aim: AimZone;
  power: ShotPowerMode;
}

export interface PitchArenaProps {
  canShootNow: boolean;
  isWarmupMode: boolean;
  selectedAim: AimZone;
  selectedPower: ShotPowerMode;
  onSelectAim: (aim: AimZone) => void;
  onSelectPower: (power: ShotPowerMode) => void;
  onShoot: (aimOverride?: AimZone, powerOverride?: ShotPowerMode) => void;
  isShooting: boolean;
  kicks: RawKickRecord[];
  lastKick: RawKickRecord | null;
  shotSeq: number;
  muted: boolean;
  prizePotXlm: number | null;
  statusPrompt: string;
}

export function PitchArena({
  canShootNow,
  isWarmupMode,
  selectedAim,
  selectedPower,
  onSelectAim,
  onSelectPower,
  onShoot,
  isShooting,
  lastKick,
  shotSeq,
  muted,
  prizePotXlm,
  statusPrompt,
}: PitchArenaProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastPreviewZoneRef = useRef<string>("");
  const [dragState, setDragState] = useState<DragVectorState | null>(null);
  const [keyboardAimVisible, setKeyboardAimVisible] = useState(false);
  const [flightActive, setFlightActive] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 640px)").matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 640px)");
    const onChange = (ev: MediaQueryListEvent) => {
      setIsCompactViewport(ev.matches);
    };
    setIsCompactViewport(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!lastKick || shotSeq === 0) {
      setFlightActive(false);
      return;
    }
    setFlightActive(true);
    setKeyboardAimVisible(false);
    const timer = window.setTimeout(() => {
      setFlightActive(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [lastKick, shotSeq]);

  useEffect(() => {
    if (!canShootNow) {
      setDragState(null);
      setKeyboardAimVisible(false);
    }
  }, [canShootNow]);

  // Keyboard controls for full non-pointer accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!canShootNow || isShooting) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "1" || e.key === "ArrowLeft") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(0);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key === "2" || e.key === "ArrowUp") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(1);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key === "3" || e.key === "ArrowRight") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(2);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key.toLowerCase() === "q") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectPower(0);
        playAimTickSound(muted, false);
      } else if (e.key.toLowerCase() === "w") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectPower(1);
        playAimTickSound(muted, true);
      } else if (e.key === " ") {
        e.preventDefault();
        onShoot(selectedAim, selectedPower);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canShootNow,
    isShooting,
    muted,
    onSelectAim,
    onSelectPower,
    onShoot,
    selectedAim,
    selectedPower,
  ]);

  const toSvgCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    },
    []
  );

  const computeDragAim = useCallback(
    (
      pt: { x: number; y: number },
      origin: { startX: number; startY: number }
    ): DragVectorState => {
      const movedDist = Math.hypot(pt.x - origin.startX, pt.y - origin.startY);
      const dxFromBall = pt.x - BALL_ORIGIN.x;
      const dyFromBall = pt.y - BALL_ORIGIN.y;

      // Support both dragging forward from ball toward the net AND slingshot pull-back
      let projX = pt.x;
      let projY = pt.y;
      if (dyFromBall > 22) {
        projX = BALL_ORIGIN.x - dxFromBall * 1.65;
        projY = BALL_ORIGIN.y - dyFromBall * 2.55;
      } else if (origin.startY > 430) {
        // Started near the ball: stretch proportionally from the ball along the drag vector
        projX = BALL_ORIGIN.x + (pt.x - origin.startX) * 1.28;
        projY = BALL_ORIGIN.y + (pt.y - origin.startY) * 1.25;
      }

      const clampedX = Math.max(308, Math.min(812, projX));
      const clampedY = Math.max(142, Math.min(485, projY));

      let aim: AimZone = 1;
      if (clampedX < 475) aim = 0;
      else if (clampedX > 645) aim = 2;

      const forwardSpan = Math.max(0, BALL_ORIGIN.y - clampedY);
      const powerPct = Math.max(
        0,
        Math.min(100, Math.round((forwardSpan / 338) * 100))
      );
      const power: ShotPowerMode = powerPct >= 70 ? 1 : 0;

      // Require real pointer drag movement (>= 26 SVG units) AND forward aim into the goal area
      const willShoot = movedDist >= 26 && forwardSpan >= 72;

      return {
        active: true,
        startX: origin.startX,
        startY: origin.startY,
        pointerX: clampedX,
        pointerY: clampedY,
        movedDist,
        powerPct,
        willShoot,
        aim,
        power,
      };
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canShootNow || isShooting) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setKeyboardAimVisible(false);
    const initial = computeDragAim(pt, { startX: pt.x, startY: pt.y });
    setDragState(initial);
    lastPreviewZoneRef.current = `${initial.aim}-${initial.power}`;
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState?.active) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    const next = computeDragAim(pt, {
      startX: dragState.startX,
      startY: dragState.startY,
    });
    setDragState(next);

    if (next.movedDist >= 10) {
      onSelectAim(next.aim);
      onSelectPower(next.power);
      const key = `${next.aim}-${next.power}`;
      if (key !== lastPreviewZoneRef.current) {
        lastPreviewZoneRef.current = key;
        playAimTickSound(muted, next.power === 1);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState?.active) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalDrag = dragState;
    setDragState(null);

    if (finalDrag.willShoot && canShootNow && !isShooting) {
      onShoot(finalDrag.aim, finalDrag.power);
    }
  };

  const handlePointerCancel = () => {
    setDragState(null);
  };

  const isDraggingLive = Boolean(dragState?.active && dragState.movedDist >= 8);
  const showAimOverlay =
    canShootNow && !isShooting && (isDraggingLive || keyboardAimVisible);

  const activeAim = isDraggingLive ? dragState!.aim : selectedAim;
  const activePower = isDraggingLive ? dragState!.power : selectedPower;
  const lockedZone = GOAL_TARGETS[activeAim];

  // Live continuous endpoint: follows the user's pointer smoothly during drag!
  const aimEndX = isDraggingLive
    ? dragState!.pointerX
    : lockedZone.x;
  const aimEndY = isDraggingLive
    ? dragState!.pointerY
    : activePower === 1
      ? lockedZone.yBlast
      : lockedZone.yPlaced;

  const gaugePct = isDraggingLive
    ? dragState!.powerPct
    : keyboardAimVisible
      ? activePower === 1
        ? 88
        : 48
      : 0;

  // Dynamic curl: Colocado bends visibly outward; Fierrazo cuts a taut power line
  const lateralDelta = aimEndX - BALL_ORIGIN.x;
  const curveBend =
    activePower === 0
      ? lateralDelta < -40
        ? -74
        : lateralDelta > 40
          ? 74
          : 0
      : lateralDelta * 0.08;
  const ctrlX = (BALL_ORIGIN.x + aimEndX) / 2 + curveBend;
  const ctrlY =
    activeAim === 1 && activePower === 0
      ? Math.min(aimEndY - 38, 152)
      : (BALL_ORIGIN.y + aimEndY) / 2 - (activePower === 1 ? 18 : 52);

  const showDive = Boolean(flightActive && lastKick);
  const keeperDiveClass = showDive
    ? `keeper-rig--dive-${lastKick!.keeper_dive}`
    : isShooting
      ? "keeper-rig--anticipate"
      : "keeper-rig--idle";

  const shotTargetZone = lastKick
    ? GOAL_TARGETS[lastKick.aim as AimZone]
    : lockedZone;
  const shotEndX = lastKick ? shotTargetZone.x : BALL_ORIGIN.x;
  const shotEndY = lastKick
    ? lastKick.outcome === 2
      ? 136
      : lastKick.outcome === 1
        ? 256
        : lastKick.power === 1
          ? shotTargetZone.yBlast
          : shotTargetZone.yPlaced
    : BALL_ORIGIN.y;

  const shadowEndY = Math.min(364, shotEndY + 108);

  const banner = flightActive && lastKick ? outcomeBannerInfo(lastKick) : null;
  const goalCelebration = Boolean(
    flightActive && lastKick && lastKick.outcome === 0
  );
  const netCornerClass =
    goalCelebration && lastKick
      ? `goal-net-group goal-net-group--hit-${lastKick.aim}`
      : "goal-net-group";
  const postShake = Boolean(
    flightActive && lastKick && lastKick.outcome === 2
  );

  const pupilShiftX =
    showDive || !showAimOverlay
      ? 0
      : activeAim === 0
        ? -3.4
        : activeAim === 2
          ? 3.4
          : 0;

  const svgViewBox = isCompactViewport
    ? "284 94 552 470"
    : "0 88 1120 484";

  const potBoardLabel =
    prizePotXlm !== null ? `POZO ${prizePotXlm.toFixed(2)} XLM` : "SOROBAN TESTNET";

  return (
    <div
      className={`flash-stage-wrap${postShake ? " flash-stage-wrap--shake" : ""}`}
    >
      {banner ? (
        <div
          key={`banner-${shotSeq}`}
          className={`flash-callout flash-callout--${banner.tone}`}
          role="status"
          aria-live="polite"
        >
          <strong className="flash-callout__headline">{banner.headline}</strong>
          <span className="flash-callout__detail">{banner.detail}</span>
        </div>
      ) : (
        <div className="pitch-instruction-pill" aria-live="polite">
          {isShooting ? (
            <>
              <span className="pulse-dot" aria-hidden="true" />
              <span>
                {isWarmupMode
                  ? "Pateando…"
                  : "Confirmando penal en Stellar Soroban…"}
              </span>
            </>
          ) : isDraggingLive ? (
            <span>
              Zona: <strong>{lockedZone.label}</strong> ·{" "}
              <strong>
                {activePower === 1
                  ? `¡FIERRAZO! (${gaugePct}%)`
                  : activeAim === 1
                    ? `PANENKA (${gaugePct}%)`
                    : `COLOCADO (${gaugePct}%)`}
              </strong>{" "}
              —{" "}
              {dragState!.willShoot
                ? "¡Soltá para patear!"
                : "Arrastrá más arriba hacia la red para disparar"}
            </span>
          ) : (
            <span>{statusPrompt}</span>
          )}
        </div>
      )}

      <svg
        ref={svgRef}
        className={`flash-pitch-svg${
          canShootNow && !isShooting ? " flash-pitch-svg--interactive" : ""
        }`}
        viewBox={svgViewBox}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Cancha 2.5D de Tanda de Penales CR: presioná y arrastrá desde el balón hacia el arco para apuntar, medir potencia y patear"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <defs>
          <linearGradient id="stadium-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#102a6b" />
            <stop offset="62%" stopColor="#1d4ed8" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>

          <linearGradient id="flood-beam-left" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(254, 249, 195, 0.36)" />
            <stop offset="100%" stopColor="rgba(254, 249, 195, 0)" />
          </linearGradient>

          <linearGradient id="flood-beam-right" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(254, 249, 195, 0.36)" />
            <stop offset="100%" stopColor="rgba(254, 249, 195, 0)" />
          </linearGradient>

          <pattern
            id="net-mesh-3d"
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 0 9 L 9 0 L 18 9 L 9 18 Z"
              fill="none"
              stroke="rgba(255, 255, 255, 0.34)"
              strokeWidth="1.35"
            />
          </pattern>

          <radialGradient id="ball-shade" cx="36%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>
        </defs>

        {/* 1. Full-Bleed Stadium Sky & Floodlights (extends far above y=0 so letterboxing never reveals turf) */}
        <rect
          x="-360"
          y="-280"
          width="1840"
          height="640"
          fill="url(#stadium-sky)"
        />
        <polygon
          points="88,96 210,96 500,356 180,356"
          fill="url(#flood-beam-left)"
        />
        <polygon
          points="910,96 1032,96 940,356 620,356"
          fill="url(#flood-beam-right)"
        />

        <g stroke="#0f172a" strokeWidth="4">
          <line x1="138" y1="124" x2="122" y2="235" strokeWidth="8" />
          <rect x="102" y="98" width="76" height="26" rx="6" fill="#fef08a" />
          <line x1="982" y1="124" x2="998" y2="235" strokeWidth="8" />
          <rect x="942" y="98" width="76" height="26" rx="6" fill="#fef08a" />
        </g>

        {/* 2. Stadium Grandstands & Cheering Crowd */}
        <path
          d="M -360 226 Q 220 198 560 212 T 1480 222 L 1480 322 L -360 322 Z"
          fill="#0f172a"
        />
        <path
          d="M -360 264 Q 260 246 560 254 T 1480 260 L 1480 324 L -360 324 Z"
          fill="#1e293b"
        />
        <g
          className={`crowd-bob${
            goalCelebration ? " crowd-bob--celebrate" : ""
          }`}
        >
          {[
            -136, -88, -42, 4, 48, 92, 138, 184, 232, 276, 842, 888, 934, 982,
            1028, 1074, 1120, 1166, 1212, 1258,
          ].map((cx, i) => (
            <g key={cx}>
              <circle
                cx={cx}
                cy={256 + (i % 3) * 8}
                r="8"
                fill={
                  i % 3 === 0
                    ? "#e11d48"
                    : i % 3 === 1
                      ? "#facc15"
                      : "#f8fafc"
                }
              />
              <rect
                x={cx - 10}
                y={266 + (i % 3) * 8}
                width="20"
                height="22"
                rx="6"
                fill={i % 2 === 0 ? "#1d4ed8" : "#e11d48"}
              />
            </g>
          ))}
        </g>

        {/* 3. Perimeter LED Stadium Boards */}
        <rect
          x="-360"
          y="320"
          width="1840"
          height="36"
          fill="#e11d48"
          stroke="#0f172a"
          strokeWidth="3"
        />
        <g
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="700"
          fontSize="21"
          letterSpacing="1.2"
        >
          <text x="150" y="345" textAnchor="middle" fill="#ffffff">
            TANDA DE PENALES CR
          </text>
          <text x="970" y="345" textAnchor="middle" fill="#facc15">
            {potBoardLabel}
          </text>
        </g>

        {/* 4. 2.5D Perspective Mowed Emerald Turf (extends far below y=564 so mobile vertical fill stays mowed grass) */}
        <rect x="-360" y="356" width="1840" height="580" fill="#1ca650" />
        <polygon points="-360,356 -70,356 -320,920 -360,920" fill="#15843f" />
        <polygon points="40,356 205,356 -15,920 -320,920" fill="#15843f" />
        <polygon points="330,356 485,356 340,920 55,920" fill="#15843f" />
        <polygon points="635,356 790,356 1065,920 780,920" fill="#15843f" />
        <polygon points="915,356 1080,356 1460,920 1135,920" fill="#15843f" />

        {/* Chalk Penalty Box & Goal Line */}
        <line
          x1="-360"
          y1="358"
          x2="1480"
          y2="358"
          stroke="rgba(255, 255, 255, 0.82)"
          strokeWidth="4"
        />
        <polygon
          points="205,358 915,358 1075,588 45,588"
          fill="none"
          stroke="rgba(255, 255, 255, 0.58)"
          strokeWidth="4"
        />
        <polygon
          points="335,358 785,358 845,442 275,442"
          fill="none"
          stroke="rgba(255, 255, 255, 0.45)"
          strokeWidth="3"
        />

        {/* 5. Deep 3D Trapezoidal Goal Netting with Directional Corner Ripple */}
        <g className={netCornerClass}>
          <polygon
            points="300,136 820,136 778,176 342,176"
            fill="rgba(255, 255, 255, 0.16)"
            stroke="rgba(255, 255, 255, 0.4)"
            strokeWidth="2"
          />
          <polygon
            points="300,136 342,176 342,356 300,356"
            fill="url(#net-mesh-3d)"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="2"
          />
          <polygon
            points="820,136 778,176 778,356 820,356"
            fill="url(#net-mesh-3d)"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="2"
          />
          <rect
            x="342"
            y="176"
            width="436"
            height="180"
            fill="url(#net-mesh-3d)"
            stroke="rgba(255, 255, 255, 0.38)"
            strokeWidth="2"
          />
          <path
            d="M 342 356 L 342 176 L 778 176 L 778 356"
            fill="none"
            stroke="rgba(226, 232, 240, 0.62)"
            strokeWidth="5"
            strokeLinejoin="round"
          />
        </g>

        {/* Front Cylindrical Goalposts & Crossbar */}
        <path
          d="M 300 358 L 300 136 L 820 136 L 820 358"
          fill="none"
          stroke="#0f172a"
          strokeWidth="20"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 300 358 L 300 136 L 820 136 L 820 358"
          fill="none"
          stroke="#ffffff"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 6. Goal Zone Markers (only shown when player can shoot; lock highlights during active drag/keyboard aim) */}
        {canShootNow &&
          !isShooting &&
          !showDive &&
          ([0, 1, 2] as AimZone[]).map((zone) => {
            const info = GOAL_TARGETS[zone];
            const cy =
              showAimOverlay && activePower === 1
                ? info.yBlast
                : info.yPlaced;
            const isLocked = showAimOverlay && activeAim === zone;
            return (
              <g key={zone} className="goal-zone-ring">
                <circle
                  cx={info.x}
                  cy={cy}
                  r={isLocked ? 38 : 28}
                  fill={
                    isLocked
                      ? activePower === 1
                        ? "rgba(225, 29, 72, 0.34)"
                        : "rgba(250, 204, 21, 0.28)"
                      : "rgba(15, 23, 42, 0.22)"
                  }
                  stroke={
                    isLocked
                      ? activePower === 1
                        ? "#fb7185"
                        : "#facc15"
                      : "rgba(255, 255, 255, 0.56)"
                  }
                  strokeWidth={isLocked ? 4 : 2}
                  strokeDasharray={isLocked ? undefined : "6 5"}
                />
                <text
                  x={info.x}
                  y={zone === 1 ? 115 : cy + (isLocked ? 54 : 44)}
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="4"
                  paintOrder="stroke"
                  fontFamily="Barlow Condensed, sans-serif"
                  fontWeight="700"
                  fontSize={isCompactViewport ? "22" : "19"}
                >
                  {info.label.toUpperCase()}
                </text>
              </g>
            );
          })}

        {/* 7. Expressive Articulated Goalkeeper */}
        <ellipse
          className={`keeper-shadow${
            showDive ? ` keeper-shadow--dive-${lastKick!.keeper_dive}` : ""
          }`}
          cx="560"
          cy="362"
          rx="58"
          ry="11"
          fill="rgba(15, 23, 42, 0.38)"
        />
        <g className={`keeper-rig ${keeperDiveClass}`}>
          <path
            d="M 542 308 L 528 354 M 578 308 L 592 354"
            stroke="#f8fafc"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <path
            d="M 542 308 L 535 332 M 578 308 L 585 332"
            stroke="#0f172a"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <ellipse cx="524" cy="356" rx="12" ry="6" fill="#0f172a" />
          <ellipse cx="596" cy="356" rx="12" ry="6" fill="#0f172a" />

          <rect
            x="524"
            y="240"
            width="72"
            height="72"
            rx="18"
            fill="#e11d48"
            stroke="#0f172a"
            strokeWidth="4.5"
          />
          <path
            d="M 542 242 L 560 256 L 578 242"
            fill="none"
            stroke="#facc15"
            strokeWidth="4"
          />
          <text
            x="560"
            y="286"
            textAnchor="middle"
            fill="#facc15"
            fontFamily="Jockey One, sans-serif"
            fontSize="28"
          >
            1
          </text>

          {/* Articulated Left Arm & Glove */}
          <g className="keeper-arm keeper-arm--left">
            <path
              d="M 526 256 Q 488 244 462 224"
              fill="none"
              stroke="#e11d48"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <g transform="translate(454, 218)">
              <circle
                r="18"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="4.5"
              />
              <path
                d="M -7 -5 L -7 6 M 0 -7 L 0 6 M 7 -5 L 7 6"
                stroke="#cbd5e1"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* Articulated Right Arm & Glove */}
          <g className="keeper-arm keeper-arm--right">
            <path
              d="M 594 256 Q 632 244 658 224"
              fill="none"
              stroke="#e11d48"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <g transform="translate(666, 218)">
              <circle
                r="18"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="4.5"
              />
              <path
                d="M -7 -5 L -7 6 M 0 -7 L 0 6 M 7 -5 L 7 6"
                stroke="#cbd5e1"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </g>

          <circle
            cx="560"
            cy="210"
            r="25"
            fill="#fed7aa"
            stroke="#0f172a"
            strokeWidth="4.5"
          />
          <path
            d="M 536 202 Q 560 176 584 202 Z"
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth="3.5"
          />
          <rect
            x="536"
            y="197"
            width="48"
            height="7"
            rx="3"
            fill="#1d4ed8"
            stroke="#0f172a"
            strokeWidth="2"
          />
          <circle cx={551 + pupilShiftX} cy="212" r="3.6" fill="#0f172a" />
          <circle cx={569 + pupilShiftX} cy="212" r="3.6" fill="#0f172a" />
          <path
            d={
              showAimOverlay && activePower === 1
                ? "M 552 224 Q 560 220 568 224"
                : "M 552 223 Q 560 228 568 223"
            }
            fill="none"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {showAimOverlay && activePower === 1 && !showDive && (
            <path
              d="M 592 196 C 596 204 596 210 592 212 C 588 210 588 204 592 196 Z"
              fill="#38bdf8"
              stroke="#0f172a"
              strokeWidth="2"
            />
          )}
        </g>

        {/* 8. Continuous Pointer-Stretched Trajectory & Live Crosshair (hidden when idle!) */}
        {showAimOverlay && !showDive && (
          <g className="trajectory-preview">
            <path
              d={`M ${BALL_ORIGIN.x} ${BALL_ORIGIN.y} Q ${ctrlX} ${ctrlY} ${aimEndX} ${aimEndY}`}
              fill="none"
              stroke={activePower === 1 ? "#fb7185" : "#facc15"}
              strokeWidth={activePower === 1 ? 8 : 6.5}
              strokeDasharray={activePower === 1 ? "18 8" : "12 10"}
              strokeLinecap="round"
            />
            <g transform={`translate(${aimEndX}, ${aimEndY})`}>
              <circle
                r="18"
                fill={
                  activePower === 1
                    ? "rgba(225, 29, 72, 0.45)"
                    : "rgba(250, 204, 21, 0.4)"
                }
                stroke="#ffffff"
                strokeWidth="3"
              />
              <line x1="-11" y1="0" x2="11" y2="0" stroke="#ffffff" strokeWidth="2.5" />
              <line x1="0" y1="-11" x2="0" y2="11" stroke="#ffffff" strokeWidth="2.5" />
            </g>
          </g>
        )}

        {/* Live Power Gauge beside Ball (appears dynamically when aiming/dragging) */}
        {showAimOverlay && !showDive && (
          <g transform="translate(622, 486)" aria-hidden="true">
            <rect
              x="0"
              y="0"
              width="164"
              height="54"
              rx="14"
              fill="rgba(15, 23, 42, 0.88)"
              stroke="rgba(255, 255, 255, 0.45)"
              strokeWidth="2"
            />
            <text
              x="14"
              y="21"
              fill="#f8fafc"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="16"
              letterSpacing="0.6"
            >
              {activePower === 1
                ? `FIERRAZO · ${gaugePct}%`
                : `COLOCADO · ${gaugePct}%`}
            </text>
            <rect
              x="14"
              y="30"
              width="136"
              height="12"
              rx="6"
              fill="#1e293b"
            />
            <rect
              x="14"
              y="30"
              width={Math.round((136 * gaugePct) / 100)}
              height="12"
              rx="6"
              fill={activePower === 1 ? "#e11d48" : "#facc15"}
            />
          </g>
        )}

        {/* Idle Drag-Up Invitation Arrow right above the Ball */}
        {canShootNow && !isShooting && !showDive && !showAimOverlay && (
          <g className="drag-hint-cue" aria-hidden="true">
            <circle
              cx={BALL_ORIGIN.x}
              cy={BALL_ORIGIN.y}
              r="44"
              fill="none"
              stroke="#facc15"
              strokeWidth="3"
              strokeDasharray="8 6"
              className="ball-invite-ring"
            />
            <path
              d="M 560 468 L 560 426 M 548 438 L 560 424 L 572 438"
              fill="none"
              stroke="#facc15"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="442"
              y="390"
              width="236"
              height="28"
              rx="14"
              fill="rgba(15, 23, 42, 0.86)"
            />
            <text
              x="560"
              y="409"
              textAnchor="middle"
              fill="#facc15"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="17"
              letterSpacing="0.5"
            >
              ARRASTRÁ EL BALÓN AL ARCO
            </text>
          </g>
        )}

        {/* Chalk Penalty Spot */}
        <ellipse
          cx={BALL_ORIGIN.x}
          cy={BALL_ORIGIN.y + 28}
          rx="14"
          ry="5"
          fill="rgba(255, 255, 255, 0.72)"
        />

        {/* Turf Strike Divot Sparks when Shot Launches */}
        {showDive && (
          <g className="turf-sparks" aria-hidden="true">
            <path
              d="M 536 538 L 520 524 M 560 542 L 560 526 M 584 538 L 600 524"
              stroke="#bbf7d0"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* 9. Synchronized Animated Ground Shadow + 3D Flying Soccer Ball */}
        <ellipse
          cx={BALL_ORIGIN.x}
          cy={BALL_ORIGIN.y + 30}
          rx="34"
          ry="10"
          fill="rgba(15, 23, 42, 0.42)"
          className={`ball-ground-shadow${
            showDive ? " ball-ground-shadow--flying" : ""
          }`}
          style={
            showDive
              ? ({
                  "--shot-dx": `${shotEndX - BALL_ORIGIN.x}px`,
                  "--shadow-dy": `${shadowEndY - (BALL_ORIGIN.y + 30)}px`,
                } as React.CSSProperties)
              : undefined
          }
        />

        <g
          className={`soccer-ball-actor${
            isShooting ? " soccer-ball-actor--charging" : ""
          }${showDive ? " soccer-ball-actor--flying" : ""}`}
          style={
            showDive
              ? ({
                  "--shot-dx": `${shotEndX - BALL_ORIGIN.x}px`,
                  "--shot-dy": `${shotEndY - BALL_ORIGIN.y}px`,
                } as React.CSSProperties)
              : undefined
          }
        >
          <circle
            cx={BALL_ORIGIN.x}
            cy={BALL_ORIGIN.y}
            r="31"
            fill="url(#ball-shade)"
            stroke="#0f172a"
            strokeWidth="4.5"
          />
          <polygon
            points={`${BALL_ORIGIN.x},${BALL_ORIGIN.y - 14} ${BALL_ORIGIN.x + 13},${BALL_ORIGIN.y - 4} ${BALL_ORIGIN.x + 8},${BALL_ORIGIN.y + 11} ${BALL_ORIGIN.x - 8},${BALL_ORIGIN.y + 11} ${BALL_ORIGIN.x - 13},${BALL_ORIGIN.y - 4}`}
            fill="#0f172a"
          />
          <path
            d={`M ${BALL_ORIGIN.x} ${BALL_ORIGIN.y - 14} L ${BALL_ORIGIN.x} ${BALL_ORIGIN.y - 30} M ${BALL_ORIGIN.x + 13} ${BALL_ORIGIN.y - 4} L ${BALL_ORIGIN.x + 28} ${BALL_ORIGIN.y - 10} M ${BALL_ORIGIN.x - 13} ${BALL_ORIGIN.y - 4} L ${BALL_ORIGIN.x - 28} ${BALL_ORIGIN.y - 10} M ${BALL_ORIGIN.x + 8} ${BALL_ORIGIN.y + 11} L ${BALL_ORIGIN.x + 20} ${BALL_ORIGIN.y + 24} M ${BALL_ORIGIN.x - 8} ${BALL_ORIGIN.y + 11} L ${BALL_ORIGIN.x - 20} ${BALL_ORIGIN.y + 24}`}
            stroke="#0f172a"
            strokeWidth="3"
          />
        </g>

        {goalCelebration && (
          <g className="goal-sparks" aria-hidden="true">
            {[
              { x: shotEndX - 52, y: shotEndY - 34, c: "#facc15" },
              { x: shotEndX + 56, y: shotEndY - 28, c: "#22c55e" },
              { x: shotEndX - 38, y: shotEndY + 36, c: "#ffffff" },
              { x: shotEndX + 44, y: shotEndY + 32, c: "#fb7185" },
              { x: shotEndX, y: shotEndY - 54, c: "#facc15" },
            ].map((sp, idx) => (
              <circle key={idx} cx={sp.x} cy={sp.y} r="7" fill={sp.c} />
            ))}
          </g>
        )}
      </svg>

      {/* Quiet keyboard-shortcut legend only when pitch is shootable (no competing form buttons) */}
      {canShootNow && (
        <div className="pitch-gesture-legend">
          <span>
            <strong>Gesto:</strong> arrastrá el balón hacia el ángulo (corto =
            Colocado / Panenka · alto = Fierrazo) y soltá.
          </span>
          <span className="pitch-gesture-legend__kbd">
            Teclado: <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> ángulo ·{" "}
            <kbd>Q</kbd>/<kbd>W</kbd> potencia · <kbd>Espacio</kbd> patear
          </span>
        </div>
      )}
    </div>
  );
}
