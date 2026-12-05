import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type {
  AimZone,
  DifficultyMode,
  RawKickRecord,
  ShotPowerMode,
} from "../lib/penalesMeta";
import {
  BALL_ORIGIN,
  GOAL_TARGETS,
  computeShotFrame,
  getFlightDurationMs,
  getTotalAnimationMs,
  type ShotAnimationFrame,
} from "../lib/shotPhysics";
import { playAimTickSound, unlockStadiumAudio } from "../lib/stadiumAudio";

function outcomeBannerInfo(
  kick: RawKickRecord,
  difficulty: DifficultyMode
): { headline: string; detail: string; tone: "goal" | "saved" | "post" } {
  const zoneLabel = GOAL_TARGETS[kick.aim as AimZone]?.label ?? "Centro";
  const keeperLabel =
    GOAL_TARGETS[kick.keeper_dive as AimZone]?.label ?? "Centro";

  if (kick.outcome === 0) {
    const isPanenka = kick.aim === 2 && kick.power === 0;
    const isHandBreaker =
      kick.power === 1 && kick.aim === kick.keeper_dive;
    return {
      headline: isPanenka
        ? "¡PANENKA CON SANGRE FRÍA!"
        : isHandBreaker
          ? "¡LE ROMPIÓ LAS MANOS!"
          : kick.power === 1
            ? "¡AL PURO ÁNGULO, NI CON ESCALERA!"
            : difficulty === 1
              ? "¡GOLAZO CONTRA KEYLOR!"
              : "¡GOOOOL PURA VIDA!",
      detail: `Tiro #${kick.kick_number} a ${zoneLabel.toLowerCase()} · arquero voló a ${keeperLabel.toLowerCase()} (+${kick.points_awarded} pts${difficulty === 1 ? " · 1.5×" : ""})`,
      tone: "goal",
    };
  }

  if (kick.outcome === 2) {
    return {
      headline: "¡TEMBLÓ EL NACIONAL EN EL TRAVESAÑO!",
      detail: `Tiro #${kick.kick_number}: fierrazo estrellado en el horizontal`,
      tone: "post",
    };
  }

  return {
    headline:
      difficulty === 1 ? "¡KEYLOR SE VISTIÓ DE HÉROE!" : "¡ATAJADÓN FELINO!",
    detail: `Tiro #${kick.kick_number}: el arquero leyó ${keeperLabel.toLowerCase()} y desvió el balón`,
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
  difficulty: DifficultyMode;
  selectedAim: AimZone;
  selectedPower: ShotPowerMode;
  onSelectAim: (aim: AimZone) => void;
  onSelectPower: (power: ShotPowerMode) => void;
  onShoot: (aimOverride?: AimZone, powerOverride?: ShotPowerMode) => void;
  onShotLaunch?: (kick: RawKickRecord) => void;
  onShotImpact?: (kick: RawKickRecord) => void;
  isShooting: boolean;
  kicks: RawKickRecord[];
  lastKick: RawKickRecord | null;
  shotSeq: number;
  muted: boolean;
  nightRain?: boolean;
  sunsetMode?: boolean;
  prizePotXlm: number | null;
  statusPrompt: string;
}

const CROWD_FANS = [
  -136, -88, -42, 4, 48, 92, 138, 184, 232, 276, 842, 888, 934, 982, 1028, 1074,
  1120, 1166, 1212, 1258,
];

const CAMERA_FLASHES = [
  { x: 112, y: 242, delay: "0s" },
  { x: 244, y: 230, delay: "1.4s" },
  { x: 874, y: 236, delay: "0.6s" },
  { x: 1018, y: 246, delay: "2.1s" },
  { x: 178, y: 262, delay: "3.0s" },
  { x: 948, y: 258, delay: "1.1s" },
];

const FIFTH_KICK_FLASHES = [
  { x: 54, y: 232, delay: "0.2s" },
  { x: 318, y: 224, delay: "0.8s" },
  { x: 432, y: 218, delay: "0.4s" },
  { x: 696, y: 218, delay: "1.0s" },
  { x: 808, y: 226, delay: "0.5s" },
  { x: 1076, y: 234, delay: "1.3s" },
];

const NIGHT_RAIN_STREAKS = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  x: 40 + ((i * 53) % 1040),
  y: 95 + ((i * 79) % 360),
  len: 26 + (i % 3) * 10,
  delay: `${((i * 0.13) % 1.1).toFixed(2)}s`,
  duration: `${(0.75 + (i % 4) * 0.12).toFixed(2)}s`,
}));

export function PitchArena({
  canShootNow,
  isWarmupMode,
  difficulty,
  selectedAim,
  selectedPower,
  onSelectAim,
  onSelectPower,
  onShoot,
  onShotLaunch,
  onShotImpact,
  isShooting,
  kicks,
  lastKick,
  shotSeq,
  muted,
  nightRain = false,
  sunsetMode = false,
  prizePotXlm,
  statusPrompt,
}: PitchArenaProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastPreviewZoneRef = useRef<string>("");
  const lastKickRef = useRef<RawKickRecord | null>(lastKick);
  const onShotLaunchRef = useRef(onShotLaunch);
  const onShotImpactRef = useRef(onShotImpact);
  lastKickRef.current = lastKick;
  onShotLaunchRef.current = onShotLaunch;
  onShotImpactRef.current = onShotImpact;

  const [dragState, setDragState] = useState<DragVectorState | null>(null);
  const [keyboardAimVisible, setKeyboardAimVisible] = useState(false);
  const [animFrame, setAnimFrame] = useState<ShotAnimationFrame | null>(null);
  const [animKick, setAnimKick] = useState<RawKickRecord | null>(null);
  const [replayableKick, setReplayableKick] = useState<RawKickRecord | null>(
    null
  );
  const [isSlowMoReplay, setIsSlowMoReplay] = useState(false);
  const [replayTrigger, setReplayTrigger] = useState(0);
  const [showCoachmark, setShowCoachmark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("penales_cr_seen_coachmark") !== "1";
    } catch {
      return false;
    }
  });
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 640px)").matches
      : false
  );
  const prefersReducedMotionRef = useRef<boolean>(
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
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

    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onRmChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = ev.matches;
    };
    prefersReducedMotionRef.current = rmq.matches;
    rmq.addEventListener("change", onRmChange);

    return () => {
      mq.removeEventListener("change", onChange);
      rmq.removeEventListener("change", onRmChange);
    };
  }, []);

  const playbackReqRef = useRef<{
    kick: RawKickRecord | null;
    speed: number;
    isReplay: boolean;
  }>({ kick: null, speed: 1, isReplay: false });

  // Normal live kick trigger — keyed strictly on `shotSeq` so RPC refreshes NEVER replay!
  useEffect(() => {
    const kick = lastKickRef.current;
    if (!kick || shotSeq === 0) {
      playbackReqRef.current = { kick: null, speed: 1, isReplay: false };
      setAnimFrame(null);
      setAnimKick(null);
      setIsSlowMoReplay(false);
      if (shotSeq === 0) setReplayableKick(null);
      return;
    }
    setReplayableKick(kick);
    playbackReqRef.current = { kick, speed: 1, isReplay: false };
    setReplayTrigger((n) => n + 1);
  }, [shotSeq]);

  const handleStartSlowMoReplay = () => {
    if (!replayableKick || isShooting) return;
    unlockStadiumAudio();
    playbackReqRef.current = {
      kick: replayableKick,
      speed: 0.4,
      isReplay: true,
    };
    setReplayTrigger((n) => n + 1);
  };

  // Unified 60fps requestAnimationFrame timeline (runs at 1.0x live or 0.4x slow-mo replay)
  useEffect(() => {
    const req = playbackReqRef.current;
    const kick = req.kick;
    if (!kick || replayTrigger === 0) return;

    setKeyboardAimVisible(false);
    setAnimKick(kick);
    setIsSlowMoReplay(req.isReplay);
    if (showCoachmark) {
      setShowCoachmark(false);
      try {
        window.localStorage.setItem("penales_cr_seen_coachmark", "1");
      } catch {
        // Ignore storage errors
      }
    }
    const flightMs = getFlightDurationMs(kick);
    const totalMs = getTotalAnimationMs(kick);
    const baseSpeed = req.speed;
    const isDecisiveSlowMo =
      !req.isReplay &&
      kick.kick_number === 5 &&
      !prefersReducedMotionRef.current;

    let lastTs: number | null = null;
    let simElapsed = 0;
    let rafId = 0;
    let impactFired = false;

    onShotLaunchRef.current?.(kick);
    setAnimFrame(computeShotFrame(kick, 0, prefersReducedMotionRef.current));

    const tick = (now: number) => {
      if (lastTs === null) lastTs = now;
      const dt = Math.min(48, Math.max(0, now - lastTs));
      lastTs = now;

      // Smooth dramatic 0.55x slow-motion during final approach of decisive 5th kick!
      const inDramaticWindow =
        isDecisiveSlowMo &&
        simElapsed >= flightMs * 0.55 &&
        simElapsed <= flightMs + 260;
      const effectiveSpeed = inDramaticWindow ? 0.55 : baseSpeed;
      simElapsed += dt * effectiveSpeed;

      const frame = computeShotFrame(
        kick,
        simElapsed,
        prefersReducedMotionRef.current
      );
      setAnimFrame(frame);

      if (!impactFired && frame.phase === "impact") {
        impactFired = true;
        onShotImpactRef.current?.(kick);
      }

      if (simElapsed < totalMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setAnimFrame(null);
        setAnimKick(null);
        setIsSlowMoReplay(false);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [replayTrigger]);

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
      } else if (e.key === "2") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(1);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key === "3" || e.key === "ArrowUp") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(2);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key === "4" || e.key === "ArrowRight") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(3);
        playAimTickSound(muted, selectedPower === 1);
      } else if (e.key === "5" || e.key === "ArrowDown") {
        e.preventDefault();
        setKeyboardAimVisible(true);
        onSelectAim(4);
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
        projX = BALL_ORIGIN.x + (pt.x - origin.startX) * 1.28;
        projY = BALL_ORIGIN.y + (pt.y - origin.startY) * 1.25;
      }

      const clampedX = Math.max(308, Math.min(812, projX));
      const clampedY = Math.max(142, Math.min(485, projY));

      // Map continuous drag coordinates into the 5 real goalmouth target zones
      let aim: AimZone = 2;
      if (clampedX < 475) {
        aim = clampedY < 248 ? 0 : 1;
      } else if (clampedX > 645) {
        aim = clampedY < 248 ? 3 : 4;
      }

      const forwardSpan = Math.max(0, BALL_ORIGIN.y - clampedY);
      const radialSpan = Math.hypot(
        clampedX - BALL_ORIGIN.x,
        BALL_ORIGIN.y - clampedY
      );
      const powerPct = Math.max(
        0,
        Math.min(100, Math.round((radialSpan / 348) * 100))
      );
      const power: ShotPowerMode = powerPct >= 72 ? 1 : 0;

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
    unlockStadiumAudio();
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

  const isAnimatingShot = Boolean(animFrame && animKick);
  const impactLanded = Boolean(
    animFrame && animFrame.phase === "impact" && animKick
  );
  const isDraggingLive = Boolean(dragState?.active && dragState.movedDist >= 8);
  const showAimOverlay =
    canShootNow &&
    !isShooting &&
    !isAnimatingShot &&
    (isDraggingLive || keyboardAimVisible);

  const activeAim = isDraggingLive ? dragState!.aim : selectedAim;
  const activePower = isDraggingLive ? dragState!.power : selectedPower;
  const lockedZone = GOAL_TARGETS[activeAim];

  const aimEndX = isDraggingLive ? dragState!.pointerX : lockedZone.x;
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
        ? -84
        : lateralDelta > 40
          ? 84
          : 0
      : lateralDelta * 0.08;
  const ctrlX = (BALL_ORIGIN.x + aimEndX) / 2 + curveBend;
  const ctrlY =
    activeAim === 2 && activePower === 0
      ? Math.min(aimEndY - 56, 108)
      : (BALL_ORIGIN.y + aimEndY) / 2 - (activePower === 1 ? 18 : 62);

  // Banner & celebration sync strictly to the IMPACT frame (when ball reaches net/gloves/bar)!
  const banner =
    impactLanded && animKick ? outcomeBannerInfo(animKick, difficulty) : null;
  const goalCelebration = Boolean(
    impactLanded && animKick && animKick.outcome === 0
  );

  // Keeper live eye tracking (both horizontal and vertical!)
  const animDiveSide = animKick
    ? GOAL_TARGETS[animKick.keeper_dive as AimZone]?.side
    : "center";
  const pupilShiftX = isAnimatingShot
    ? animDiveSide === "left"
      ? -3.5
      : animDiveSide === "right"
        ? 3.5
        : 0
    : showAimOverlay
      ? Math.max(-4.2, Math.min(4.2, (aimEndX - 560) / 52))
      : 0;
  const pupilShiftY =
    showAimOverlay && !isAnimatingShot
      ? Math.max(-2.5, Math.min(2.5, (aimEndY - 240) / 85))
      : 0;

  const keeperMood = animFrame ? animFrame.keeper.mood : "idle";
  const keeperIdleClass = isAnimatingShot
    ? ""
    : isShooting
      ? "keeper-rig--anticipate"
      : isDraggingLive && activePower === 1
        ? "keeper-rig--alert"
        : "keeper-rig--idle";

  // Ball wind-up squash when dragging hard before release
  const windupRatio = showAimOverlay ? gaugePct / 100 : 0;
  const windupScaleX = 1 + windupRatio * 0.065;
  const windupScaleY = 1 - windupRatio * 0.075;

  // Current ball & shadow transforms (either 60fps physics frame or idle spot)
  const ballX = animFrame ? animFrame.ballX : BALL_ORIGIN.x;
  const ballY = animFrame ? animFrame.ballY : BALL_ORIGIN.y;
  const ballScaleX = animFrame ? animFrame.ballScaleX : windupScaleX;
  const ballScaleY = animFrame ? animFrame.ballScaleY : windupScaleY;
  const ballRotDeg = animFrame ? animFrame.ballRotDeg : 0;
  const ballOpacity = animFrame ? animFrame.ballOpacity : 1;

  const shadowX = animFrame ? animFrame.shadowX : BALL_ORIGIN.x;
  const shadowY = animFrame ? animFrame.shadowY : BALL_ORIGIN.y + 30;
  const shadowScale = animFrame ? animFrame.shadowScale : 1 + windupRatio * 0.05;
  const shadowOpacity = animFrame ? animFrame.shadowOpacity : 0.42;

  // Render ball behind the front crossbar & posts once it passes into the goal on a GOAL
  const ballBehindGoalFrame = Boolean(
    impactLanded && animKick && animKick.outcome === 0
  );

  // Net billow transforms driven by damped spring oscillation on goal impact
  const netTransform =
    animFrame && animFrame.netRipple.active
      ? `translate(560, 136) skewX(${animFrame.netRipple.skewDeg.toFixed(2)}) scale(1, ${animFrame.netRipple.scaleY.toFixed(4)}) translate(-560, -136)`
      : undefined;

  const crossbarTransform =
    animFrame && Math.abs(animFrame.crossbarShakeY) > 0.05
      ? `translate(0, ${animFrame.crossbarShakeY.toFixed(2)})`
      : undefined;

  const stageShakeStyle =
    animFrame &&
    (Math.abs(animFrame.screenShakeX) > 0.05 ||
      Math.abs(animFrame.screenShakeY) > 0.05)
      ? ({
          transform: `translate3d(${animFrame.screenShakeX.toFixed(1)}px, ${animFrame.screenShakeY.toFixed(1)}px, 0)`,
        } as React.CSSProperties)
      : undefined;

  const svgViewBox = isCompactViewport
    ? "284 94 552 470"
    : "0 88 1120 484";

  const potBoardLabel =
    prizePotXlm !== null
      ? `POZO ${prizePotXlm.toFixed(2)} XLM`
      : "SOROBAN TESTNET";

  const renderSoccerBallActor = () => (
    <g
      className={
        !isAnimatingShot && isShooting
          ? "soccer-ball-actor soccer-ball-actor--charging"
          : "soccer-ball-actor"
      }
      opacity={ballOpacity}
      transform={`translate(${ballX.toFixed(2)}, ${ballY.toFixed(2)}) scale(${ballScaleX.toFixed(3)}, ${ballScaleY.toFixed(3)}) rotate(${ballRotDeg.toFixed(1)})`}
    >
      {/* Fierrazo heat rim aura during flight or full charge */}
      {((isAnimatingShot && animKick?.power === 1 && animFrame?.phase === "flight") ||
        (showAimOverlay && activePower === 1)) && (
        <circle
          cx="0"
          cy="0"
          r="37"
          fill="none"
          stroke="#fb7185"
          strokeWidth="4"
          opacity="0.72"
          className="ball-power-aura"
        />
      )}
      <circle
        cx="0"
        cy="0"
        r="31"
        fill="url(#ball-shade)"
        stroke="#0f172a"
        strokeWidth="4.5"
      />
      <polygon
        points="0,-14 13,-4 8,11 -8,11 -13,-4"
        fill="#0f172a"
      />
      <path
        d="M 0 -14 L 0 -30 M 13 -4 L 28 -10 M -13 -4 L -28 -10 M 8 11 L 20 24 M -8 11 L -20 24"
        stroke="#0f172a"
        strokeWidth="3"
      />
      {/* Specular glossy highlight */}
      <ellipse
        cx="-10"
        cy="-11"
        rx="8"
        ry="5"
        transform="rotate(-24 -10 -11)"
        fill="rgba(255, 255, 255, 0.72)"
      />
    </g>
  );

  const keeperJerseyFill = difficulty === 1 ? "#facc15" : "#e11d48";
  const keeperAccentFill = difficulty === 1 ? "#0f172a" : "#facc15";
  const isDecisiveFifthKick = Boolean(
    kicks.length === 4 && canShootNow && !isAnimatingShot
  );

  // Keylor tactical provocation bubble when shooter repeats a corner or aims back at last corner
  const lastShotAim = kicks.length > 0 ? kicks[kicks.length - 1].aim : null;
  const repeatedTwice =
    kicks.length >= 2 &&
    kicks[kicks.length - 1].aim === kicks[kicks.length - 2].aim;
  const keylorTauntText =
    difficulty === 1 && canShootNow && !isAnimatingShot && !isShooting
      ? repeatedTwice
        ? "¡Ya te leí esa esquina!"
        : showAimOverlay && lastShotAim !== null && activeAim === lastShotAim
          ? "¿Otra vez al mismo palo?"
          : null
      : null;

  return (
    <div className="flash-stage-wrap" style={stageShakeStyle}>
      {isSlowMoReplay ? (
        <div className="replay-live-pill" aria-live="polite">
          <span className="pulse-dot" aria-hidden="true" />
          <span>REPETICIÓN 0.4×</span>
        </div>
      ) : isDecisiveFifthKick ? (
        <div className="fifth-kick-drama-pill" aria-live="polite">
          <span className="pulse-dot" aria-hidden="true" />
          <span>PENAL DECISIVO #5</span>
        </div>
      ) : null}

      {!isAnimatingShot && !isShooting && replayableKick && (
        <button
          type="button"
          className="btn-stage-replay"
          onClick={handleStartSlowMoReplay}
          title="Ver repetición en cámara lenta (0.4×) del último penal"
        >
          <RotateCcw size={15} strokeWidth={2.4} aria-hidden="true" />
          <span>Replay 0.4×</span>
        </button>
      )}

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
                  : activeAim === 2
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
            <stop offset="0%" stopColor={sunsetMode ? "#311042" : "#102a6b"} />
            <stop offset="56%" stopColor={sunsetMode ? "#9a3412" : "#1d4ed8"} />
            <stop offset="100%" stopColor={sunsetMode ? "#fb923c" : "#f59e0b"} />
          </linearGradient>

          <linearGradient id="flood-beam-left" x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0%"
              stopColor={
                sunsetMode
                  ? "rgba(253, 186, 116, 0.42)"
                  : "rgba(254, 249, 195, 0.38)"
              }
            />
            <stop offset="100%" stopColor="rgba(254, 249, 195, 0)" />
          </linearGradient>

          <linearGradient id="flood-beam-right" x1="1" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={
                sunsetMode
                  ? "rgba(253, 186, 116, 0.42)"
                  : "rgba(254, 249, 195, 0.38)"
              }
            />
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

          <radialGradient id="ball-shade" cx="34%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="70%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>

          <radialGradient id="net-impact-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(250, 204, 21, 0.55)" />
            <stop offset="100%" stopColor="rgba(250, 204, 21, 0)" />
          </radialGradient>

          <linearGradient id="keylor-jersey-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="48%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>

          <linearGradient id="keylor-skin-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f0bd92" />
            <stop offset="100%" stopColor="#d99a6c" />
          </linearGradient>

          <radialGradient id="keylor-aura-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(250, 204, 21, 0.42)" />
            <stop offset="65%" stopColor="rgba(250, 204, 21, 0.12)" />
            <stop offset="100%" stopColor="rgba(250, 204, 21, 0)" />
          </radialGradient>
        </defs>

        {/* 1. Full-Bleed Stadium Sky & Dynamic Shimmering Floodlights */}
        <rect
          x="-360"
          y="-280"
          width="1840"
          height="640"
          fill="url(#stadium-sky)"
        />
        <g
          className={`floodlight-beams${
            goalCelebration
              ? " floodlight-beams--celebrate"
              : isShooting || isDecisiveFifthKick
                ? " floodlight-beams--tense"
                : ""
          }`}
        >
          <polygon
            points="88,96 210,96 500,356 180,356"
            fill="url(#flood-beam-left)"
          />
          <polygon
            points="910,96 1032,96 940,356 620,356"
            fill="url(#flood-beam-right)"
          />
        </g>

        <g stroke="#0f172a" strokeWidth="4">
          <line x1="138" y1="124" x2="122" y2="235" strokeWidth="8" />
          <rect x="102" y="98" width="76" height="26" rx="6" fill="#fef08a" />
          <line x1="982" y1="124" x2="998" y2="235" strokeWidth="8" />
          <rect x="942" y="98" width="76" height="26" rx="6" fill="#fef08a" />
        </g>

        {/* 2. Stadium Grandstands, Ambient Camera Flashes & Staggered Cheering Crowd */}
        <path
          d="M -360 226 Q 220 198 560 212 T 1480 222 L 1480 322 L -360 322 Z"
          fill="#0f172a"
        />
        <path
          d="M -360 264 Q 260 246 560 254 T 1480 260 L 1480 324 L -360 324 Z"
          fill="#1e293b"
        />

        {/* Subtle Stadium Camera Flashes in the Stands (intensified on decisive 5th kick & goals) */}
        <g aria-hidden="true">
          {(isDecisiveFifthKick || goalCelebration
            ? [...CAMERA_FLASHES, ...FIFTH_KICK_FLASHES]
            : CAMERA_FLASHES
          ).map((fl, idx) => (
            <g key={idx} transform={`translate(${fl.x}, ${fl.y})`}>
              <g
                className={`stadium-cam-flash${
                  goalCelebration || isDecisiveFifthKick
                    ? " stadium-cam-flash--fast"
                    : ""
                }`}
                style={{ animationDelay: fl.delay }}
              >
                <circle r="4.5" fill="#ffffff" />
                <path
                  d="M -10 0 L 10 0 M 0 -10 L 0 10"
                  stroke="#fef08a"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            </g>
          ))}
        </g>

        {/* Three Staggered Crowd Wave Groups */}
        {[0, 1, 2].map((waveGroup) => (
          <g
            key={waveGroup}
            className={`crowd-wave crowd-wave--${waveGroup}${
              goalCelebration ? " crowd-wave--celebrate" : ""
            }`}
          >
            {CROWD_FANS.filter((_, idx) => idx % 3 === waveGroup).map(
              (cx, i) => {
                const fanIndex = i * 3 + waveGroup;
                return (
                  <g key={cx}>
                    <circle
                      cx={cx}
                      cy={256 + waveGroup * 8}
                      r="8"
                      fill={
                        fanIndex % 3 === 0
                          ? "#e11d48"
                          : fanIndex % 3 === 1
                            ? "#facc15"
                            : "#f8fafc"
                      }
                    />
                    <rect
                      x={cx - 10}
                      y={266 + waveGroup * 8}
                      width="20"
                      height="22"
                      rx="6"
                      fill={fanIndex % 2 === 0 ? "#1d4ed8" : "#e11d48"}
                    />
                    {/* Raised cheering arms on goal celebration */}
                    {goalCelebration && (
                      <path
                        d={`M ${cx - 10} ${272 + waveGroup * 8} L ${cx - 16} ${254 + waveGroup * 8} M ${cx + 10} ${272 + waveGroup * 8} L ${cx + 16} ${254 + waveGroup * 8}`}
                        stroke={fanIndex % 2 === 0 ? "#1d4ed8" : "#e11d48"}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                );
              }
            )}
          </g>
        ))}

        {/* 3. Perimeter LED Stadium Boards */}
        <rect
          x="-360"
          y="320"
          width="1840"
          height="36"
          fill={goalCelebration ? "#1ca650" : "#e11d48"}
          stroke="#0f172a"
          strokeWidth="3"
          className="led-perimeter-board"
        />
        <g
          fontFamily="Barlow Condensed, sans-serif"
          fontWeight="700"
          fontSize="21"
          letterSpacing="1.2"
        >
          <text x="150" y="345" textAnchor="middle" fill="#ffffff">
            {goalCelebration
              ? "¡GOOOOL DE LA SELE!"
              : difficulty === 1
                ? "MODO KEYLOR · 1.5× PTS"
                : "TANDA DE PENALES CR"}
          </text>
          <text x="970" y="345" textAnchor="middle" fill="#facc15">
            {goalCelebration ? "¡PURA VIDA GOLAZO!" : potBoardLabel}
          </text>
        </g>

        {/* 4. 2.5D Perspective Mowed Emerald Turf */}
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

        {/* 5. Deep 3D Trapezoidal Goal Netting with Physics-Driven Damped Ripple */}
        <g transform={netTransform}>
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
          {/* Localized glowing net bulge right where the ball slams the mesh */}
          {animFrame && animFrame.netRipple.active && (
            <circle
              cx={animFrame.netRipple.bulgeX}
              cy={animFrame.netRipple.bulgeY}
              r={36 + Math.abs(animFrame.netRipple.intensity) * 34}
              fill="url(#net-impact-glow)"
              opacity={Math.min(1, Math.abs(animFrame.netRipple.intensity) * 2.2)}
            />
          )}
        </g>

        {/* Ball renders INSIDE the goal behind the white posts once a GOAL crosses the line! */}
        {ballBehindGoalFrame && (
          <>
            <ellipse
              cx={shadowX}
              cy={shadowY}
              rx={34 * shadowScale}
              ry={10 * shadowScale}
              fill="rgba(15, 23, 42, 0.45)"
              opacity={shadowOpacity}
            />
            {renderSoccerBallActor()}
          </>
        )}

        {/* Front Cylindrical Goalposts & Crossbar (shudders on crossbar clang!) */}
        <g transform={crossbarTransform}>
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
        </g>

        {/* 6. 5-Zone Goal Target Markers (Angulo Izq, Raso Izq, Panenka, Angulo Der, Raso Der) */}
        {canShootNow &&
          !isShooting &&
          !isAnimatingShot &&
          ([0, 1, 2, 3, 4] as AimZone[]).map((zone) => {
            const info = GOAL_TARGETS[zone];
            const cy =
              showAimOverlay && activePower === 1
                ? info.yBlast
                : info.yPlaced;
            const isLocked = showAimOverlay && activeAim === zone;
            return (
              <g
                key={zone}
                className={`goal-zone-ring${
                  isLocked ? " goal-zone-ring--locked" : ""
                }`}
              >
                <circle
                  cx={info.x}
                  cy={cy}
                  r={isLocked ? 34 : 23}
                  fill={
                    isLocked
                      ? activePower === 1
                        ? "rgba(225, 29, 72, 0.36)"
                        : "rgba(250, 204, 21, 0.3)"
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
                  y={
                    zone === 2
                      ? 115
                      : info.height === "top"
                        ? cy - (isLocked ? 42 : 30)
                        : cy + (isLocked ? 48 : 38)
                  }
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="4"
                  paintOrder="stroke"
                  fontFamily="Barlow Condensed, sans-serif"
                  fontWeight="700"
                  fontSize={isCompactViewport ? "19" : "16"}
                >
                  {info.shortLabel}
                </text>
              </g>
            );
          })}

        {/* 7. Expressive Articulated Goalkeeper + Turf Slide Dust */}
        <ellipse
          cx={560 + (animFrame ? animFrame.keeper.shadowTx : 0)}
          cy="362"
          rx={58 * (animFrame ? animFrame.keeper.shadowScaleX : 1)}
          ry="11"
          fill="rgba(15, 23, 42, 0.42)"
          opacity={animFrame ? animFrame.keeper.shadowOpacity : 0.38}
        />

        {/* Keeper Landing Turf Dust Cloud */}
        {animFrame && animFrame.keeper.dustOpacity > 0.02 && (
          <g
            transform={`translate(${animFrame.keeper.dustX.toFixed(1)}, ${animFrame.keeper.dustY.toFixed(1)}) scale(${animFrame.keeper.dustScale.toFixed(2)})`}
            opacity={animFrame.keeper.dustOpacity}
            aria-hidden="true"
          >
            <circle cx="-16" cy="0" r="14" fill="rgba(220, 252, 231, 0.72)" />
            <circle cx="4" cy="-6" r="18" fill="rgba(255, 255, 255, 0.65)" />
            <circle cx="20" cy="2" r="12" fill="rgba(187, 247, 208, 0.72)" />
          </g>
        )}

        {/* Outer <g> drives 60fps SVG dive transform in pure root SVG coords (no CSS transform-box conflict!);
            Inner <g> drives idle/alert CSS animations when not diving. */}
        <g
          transform={
            animFrame
              ? `translate(${(560 + animFrame.keeper.tx).toFixed(2)}, ${(286 + animFrame.keeper.ty).toFixed(2)}) rotate(${animFrame.keeper.rotDeg.toFixed(2)}) scale(${animFrame.keeper.scaleX.toFixed(3)}, ${animFrame.keeper.scaleY.toFixed(3)}) translate(-560, -286)`
              : undefined
          }
        >
          <g className={keeperIdleClass ? `keeper-rig ${keeperIdleClass}` : undefined}>
          {difficulty === 1 ? (
            <>
              {/* === MODO KEYLOR ("EL HALCÓN" #1) PRO KEEPER DESIGN === */}
              <ellipse
                cx="560"
                cy="264"
                rx="78"
                ry="88"
                fill="url(#keylor-aura-grad)"
                className="keylor-aura"
              />

              {/* Athletic Legs, Tricolor Socks & Gold Pro Cleats */}
              <path
                d="M 542 308 L 527 354 M 578 308 L 593 354"
                stroke="#f8fafc"
                strokeWidth="13"
                strokeLinecap="round"
              />
              {/* Costa Rica sock bands */}
              <path
                d="M 532 337 L 537 339 M 588 337 L 583 339"
                stroke="#e11d48"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M 530 343 L 536 345 M 590 343 L 584 345"
                stroke="#1d4ed8"
                strokeWidth="4"
                strokeLinecap="round"
              />
              {/* Pro Navy Goalkeeper Shorts with Gold Trim */}
              <path
                d="M 530 306 L 590 306 L 596 334 L 574 335 L 560 321 L 546 335 L 524 334 Z"
                fill="#0f172a"
                stroke="#0f172a"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <path
                d="M 530 310 L 526 331 M 590 310 L 594 331"
                stroke="#facc15"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Gold/Crimson Pro Cleats */}
              <ellipse
                cx="523"
                cy="356"
                rx="13.5"
                ry="6.5"
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="3.2"
              />
              <path d="M 516 355 L 530 355" stroke="#e11d48" strokeWidth="2.6" />
              <ellipse
                cx="597"
                cy="356"
                rx="13.5"
                ry="6.5"
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="3.2"
              />
              <path d="M 590 355 L 604 355" stroke="#e11d48" strokeWidth="2.6" />

              {/* Broad-Shouldered Sculpted Keylor Jersey #1 */}
              <path
                d="M 519 246 Q 524 236 544 236 L 576 236 Q 596 236 601 246 L 592 311 Q 560 316 528 311 Z"
                fill="url(#keylor-jersey-grad)"
                stroke="#0f172a"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              {/* Falcon-Wing Shoulder Chevrons (Navy & La Sele Crimson) */}
              <path
                d="M 522 252 L 546 264 L 542 271 L 523 262 Z M 598 252 L 574 264 L 578 271 L 597 262 Z"
                fill="#0f172a"
              />
              <path
                d="M 524 264 L 542 273 L 540 278 L 525 271 Z M 596 264 L 578 273 L 580 278 L 595 271 Z"
                fill="#e11d48"
              />
              {/* Costa Rica Tricolor V-Collar */}
              <path
                d="M 541 238 L 560 255 L 579 238"
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path
                d="M 544 238 L 560 252 L 576 238"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path
                d="M 548 238 L 560 248 L 572 238"
                fill="none"
                stroke="#e11d48"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* CR Crest Shield on Left Chest */}
              <path
                d="M 575 247 L 585 247 L 585 256 Q 580 261 575 256 Z"
                fill="#1d4ed8"
                stroke="#0f172a"
                strokeWidth="2"
              />
              <path
                d="M 576 251 L 584 251"
                stroke="#e11d48"
                strokeWidth="3"
              />
              {/* Iconic #1 with Crisp Highlight */}
              <text
                x="560"
                y="296"
                textAnchor="middle"
                fill="#0f172a"
                fontFamily="Jockey One, sans-serif"
                fontSize="32"
              >
                1
              </text>
              <text
                x="560"
                y="307"
                textAnchor="middle"
                fill="#0f172a"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="700"
                fontSize="10.5"
                letterSpacing="1.2"
              >
                NAVAS
              </text>

              {/* Articulated Left Arm, Captain Armband & Pro Sculpted Glove */}
              <g
                className="keeper-arm keeper-arm--left"
                transform={
                  animFrame
                    ? `translate(524, 254) rotate(${animFrame.keeper.leftArmDeg.toFixed(1)}) scale(${animFrame.keeper.leftArmScale.toFixed(2)}, 1) translate(-524, -254)`
                    : undefined
                }
              >
                <path
                  d="M 524 254 Q 486 244 460 222"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="20"
                  strokeLinecap="round"
                />
                <path
                  d="M 524 254 Q 486 244 460 222"
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="13.5"
                  strokeLinecap="round"
                />
                {/* Captain's Armband ("C") */}
                <g transform="translate(499, 245) rotate(18)">
                  <rect
                    x="-7"
                    y="-9"
                    width="14"
                    height="18"
                    rx="3"
                    fill="#e11d48"
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill="#facc15"
                    fontFamily="Barlow Condensed, sans-serif"
                    fontWeight="700"
                    fontSize="12"
                  >
                    C
                  </text>
                </g>
                {/* Sculpted Pro Goalkeeper Glove (Left) */}
                <g transform="translate(451, 214) rotate(-14)">
                  {/* Wrist strap */}
                  <rect
                    x="-9"
                    y="11"
                    width="18"
                    height="9"
                    rx="3"
                    fill="#facc15"
                    stroke="#0f172a"
                    strokeWidth="2.8"
                  />
                  {/* Palm + 4 fingers + thumb */}
                  <path
                    d="M -14 12 L -16 -5 C -16 -12 -10 -12 -9 -5 L -8 -11 C -8 -18 -2 -18 -1 -10 L 0 -13 C 1 -20 7 -20 7 -11 L 9 -8 C 11 -15 16 -13 15 -4 L 14 2 L 21 -2 C 25 -4 27 2 22 6 L 13 13 Z"
                    fill="#0f172a"
                    stroke="#0f172a"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                  />
                  {/* Latex grip palm highlight & gold cuff */}
                  <path
                    d="M -11 8 L -11 -4 M -4 7 L -4 -9 M 3 7 L 3 -10 M 10 8 L 10 -4"
                    stroke="#f8fafc"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <ellipse cx="0" cy="4" rx="9" ry="6" fill="#ffffff" />
                  <path
                    d="M -6 4 L 6 4"
                    stroke="#e11d48"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              {/* Articulated Right Arm & Pro Sculpted Glove */}
              <g
                className="keeper-arm keeper-arm--right"
                transform={
                  animFrame
                    ? `translate(596, 254) rotate(${animFrame.keeper.rightArmDeg.toFixed(1)}) scale(${animFrame.keeper.rightArmScale.toFixed(2)}, 1) translate(-596, -254)`
                    : undefined
                }
              >
                <path
                  d="M 596 254 Q 634 244 660 222"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="20"
                  strokeLinecap="round"
                />
                <path
                  d="M 596 254 Q 634 244 660 222"
                  fill="none"
                  stroke="#facc15"
                  strokeWidth="13.5"
                  strokeLinecap="round"
                />
                {/* Sculpted Pro Goalkeeper Glove (Right) */}
                <g transform="translate(669, 214) rotate(14) scale(-1, 1)">
                  <rect
                    x="-9"
                    y="11"
                    width="18"
                    height="9"
                    rx="3"
                    fill="#facc15"
                    stroke="#0f172a"
                    strokeWidth="2.8"
                  />
                  <path
                    d="M -14 12 L -16 -5 C -16 -12 -10 -12 -9 -5 L -8 -11 C -8 -18 -2 -18 -1 -10 L 0 -13 C 1 -20 7 -20 7 -11 L 9 -8 C 11 -15 16 -13 15 -4 L 14 2 L 21 -2 C 25 -4 27 2 22 6 L 13 13 Z"
                    fill="#0f172a"
                    stroke="#0f172a"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M -11 8 L -11 -4 M -4 7 L -4 -9 M 3 7 L 3 -10 M 10 8 L 10 -4"
                    stroke="#f8fafc"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <ellipse cx="0" cy="4" rx="9" ry="6" fill="#ffffff" />
                  <path
                    d="M -6 4 L 6 4"
                    stroke="#e11d48"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              {/* Sculpted Keylor Head, Neck, Ears, Fade Hair & Short Beard */}
              <rect
                x="552"
                y="224"
                width="16"
                height="16"
                rx="6"
                fill="#d99a6c"
                stroke="#0f172a"
                strokeWidth="3.5"
              />
              <circle
                cx="535"
                cy="209"
                r="5.5"
                fill="#e2a577"
                stroke="#0f172a"
                strokeWidth="3"
              />
              <circle
                cx="585"
                cy="209"
                r="5.5"
                fill="#e2a577"
                stroke="#0f172a"
                strokeWidth="3"
              />
              {/* Athletic Jaw & Face */}
              <path
                d="M 536 204 C 536 184 584 184 584 204 C 584 221 574 233 560 234 C 546 233 536 221 536 204 Z"
                fill="url(#keylor-skin-grad)"
                stroke="#0f172a"
                strokeWidth="4.2"
              />
              {/* Signature Keylor Short Beard & Chin Contour */}
              <path
                d="M 539 213 C 541 226 550 233 560 234 C 570 233 579 226 581 213 C 577 221 571 226 560 227 C 549 226 543 221 539 213 Z"
                fill="#29221e"
                opacity="0.92"
              />
              {/* Signature Styled Fade Hair with Swept Textured Top */}
              <path
                d="M 535 203 C 534 187 544 176 560 175 C 574 174 586 184 585 203 C 581 194 574 191 562 192 C 550 192 541 195 535 203 Z"
                fill="#1e1b18"
                stroke="#0f172a"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              {/* Textured Swept Hair Spike Highlights */}
              <path
                d="M 547 183 Q 560 175 574 182 M 552 187 Q 563 182 572 187"
                fill="none"
                stroke="#4b443e"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Hawk-Focused Expressive Eyes */}
              {keeperMood === "saved" ? (
                <>
                  <path
                    d="M 544 209 Q 550 202 556 209"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 564 209 Q 570 202 576 209"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  {/* Golden Champion Sparkle near head on save */}
                  <path
                    d="M 594 184 L 597 190 L 603 193 L 597 196 L 594 202 L 591 196 L 585 193 L 591 190 Z"
                    fill="#facc15"
                    stroke="#0f172a"
                    strokeWidth="1.6"
                  />
                </>
              ) : keeperMood === "conceded" ? (
                <>
                  <circle
                    cx="550"
                    cy="208"
                    r="5.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <circle cx="550" cy="208" r="2.2" fill="#0f172a" />
                  <circle
                    cx="570"
                    cy="208"
                    r="5.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <circle cx="570" cy="208" r="2.2" fill="#0f172a" />
                </>
              ) : (
                <>
                  {/* White sclera + tracking pupils + catchlight */}
                  <ellipse
                    cx="550"
                    cy="208"
                    rx="5.4"
                    ry="4.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="1.8"
                  />
                  <ellipse
                    cx="570"
                    cy="208"
                    rx="5.4"
                    ry="4.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={550 + pupilShiftX * 0.7}
                    cy={208 + pupilShiftY * 0.6}
                    r="2.8"
                    fill="#0f172a"
                  />
                  <circle
                    cx={570 + pupilShiftX * 0.7}
                    cy={208 + pupilShiftY * 0.6}
                    r="2.8"
                    fill="#0f172a"
                  />
                  <circle
                    cx={549 + pupilShiftX * 0.7}
                    cy={207 + pupilShiftY * 0.6}
                    r="1"
                    fill="#ffffff"
                  />
                  <circle
                    cx={569 + pupilShiftX * 0.7}
                    cy={207 + pupilShiftY * 0.6}
                    r="1"
                    fill="#ffffff"
                  />
                  {/* Determined Hawk-Eye Brows (always sharp, fiercer on Fierrazo!) */}
                  <path
                    d={
                      showAimOverlay && activePower === 1
                        ? "M 542 200 L 556 204 M 578 200 L 564 204"
                        : "M 543 201 L 556 203 M 577 201 L 564 203"
                    }
                    stroke="#0f172a"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  {/* Ice-Cold Golden Hawk Glint instead of nervous sweat when player charges Fierrazo! */}
                  {showAimOverlay && activePower === 1 && !isAnimatingShot && (
                    <path
                      className="keylor-glint"
                      d="M 594 192 L 596 198 L 602 200 L 596 202 L 594 208 L 592 202 L 586 200 L 592 198 Z"
                      fill="#fde047"
                      stroke="#0f172a"
                      strokeWidth="1.4"
                    />
                  )}
                </>
              )}

              {/* Expressive Mouth */}
              {keeperMood === "saved" ? (
                <path
                  d="M 550 219 Q 560 229 570 219 Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />
              ) : keeperMood === "conceded" ? (
                <ellipse cx="560" cy="222" rx="5.5" ry="4.5" fill="#0f172a" />
              ) : (
                <path
                  d={
                    showAimOverlay && activePower === 1
                      ? "M 552 221 Q 560 219 569 218"
                      : "M 552 220 Q 560 224 568 219"
                  }
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
            </>
          ) : (
            <>
              {/* === MEJENGA CLASSIC KEEPER === */}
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
                fill={keeperJerseyFill}
                stroke="#0f172a"
                strokeWidth="4.5"
              />
              <path
                d="M 542 242 L 560 256 L 578 242"
                fill="none"
                stroke={keeperAccentFill}
                strokeWidth="4"
              />
              <text
                x="560"
                y="286"
                textAnchor="middle"
                fill={keeperAccentFill}
                fontFamily="Jockey One, sans-serif"
                fontSize="28"
              >
                1
              </text>

              <g
                className="keeper-arm keeper-arm--left"
                transform={
                  animFrame
                    ? `translate(526, 256) rotate(${animFrame.keeper.leftArmDeg.toFixed(1)}) scale(${animFrame.keeper.leftArmScale.toFixed(2)}, 1) translate(-526, -256)`
                    : undefined
                }
              >
                <path
                  d="M 526 256 Q 488 244 462 224"
                  fill="none"
                  stroke={keeperJerseyFill}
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

              <g
                className="keeper-arm keeper-arm--right"
                transform={
                  animFrame
                    ? `translate(594, 256) rotate(${animFrame.keeper.rightArmDeg.toFixed(1)}) scale(${animFrame.keeper.rightArmScale.toFixed(2)}, 1) translate(-594, -256)`
                    : undefined
                }
              >
                <path
                  d="M 594 256 Q 632 244 658 224"
                  fill="none"
                  stroke={keeperJerseyFill}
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

              {keeperMood === "saved" ? (
                <>
                  <path
                    d="M 545 212 Q 551 206 557 212"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 563 212 Q 569 206 575 212"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                  />
                </>
              ) : keeperMood === "conceded" ? (
                <>
                  <circle
                    cx="551"
                    cy="212"
                    r="5.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <circle cx="551" cy="212" r="2.1" fill="#0f172a" />
                  <circle
                    cx="569"
                    cy="212"
                    r="5.2"
                    fill="#ffffff"
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <circle cx="569" cy="212" r="2.1" fill="#0f172a" />
                </>
              ) : (
                <>
                  <circle
                    cx={551 + pupilShiftX}
                    cy={212 + pupilShiftY}
                    r="3.8"
                    fill="#0f172a"
                  />
                  <circle
                    cx={569 + pupilShiftX}
                    cy={212 + pupilShiftY}
                    r="3.8"
                    fill="#0f172a"
                  />
                  {showAimOverlay && activePower === 1 && (
                    <path
                      d="M 544 205 L 556 208 M 576 205 L 564 208"
                      stroke="#0f172a"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}

              {keeperMood === "saved" ? (
                <path
                  d="M 549 221 Q 560 232 571 221 Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                />
              ) : keeperMood === "conceded" ? (
                <ellipse cx="560" cy="224" rx="6" ry="5" fill="#0f172a" />
              ) : (
                <path
                  d={
                    showAimOverlay && activePower === 1
                      ? "M 551 225 Q 560 220 569 225"
                      : "M 552 223 Q 560 228 568 223"
                  }
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              )}

              {showAimOverlay && activePower === 1 && !isAnimatingShot && (
                <path
                  className="keeper-sweat-drop"
                  d="M 592 195 C 596 203 596 209 592 211 C 588 209 588 203 592 195 Z"
                  fill="#38bdf8"
                  stroke="#0f172a"
                  strokeWidth="2"
                />
              )}
            </>
          )}
          </g>
        </g>

        {/* 8. Continuous Pointer-Stretched Trajectory & Spinning Reticle */}
        {showAimOverlay && !isAnimatingShot && (
          <g className="trajectory-preview">
            <path
              d={`M ${BALL_ORIGIN.x} ${BALL_ORIGIN.y} Q ${ctrlX} ${ctrlY} ${aimEndX} ${aimEndY}`}
              fill="none"
              stroke="rgba(15, 23, 42, 0.45)"
              strokeWidth={activePower === 1 ? 12 : 10}
              strokeLinecap="round"
            />
            <path
              className={`trajectory-arc${
                activePower === 1 ? " trajectory-arc--blast" : ""
              }`}
              d={`M ${BALL_ORIGIN.x} ${BALL_ORIGIN.y} Q ${ctrlX} ${ctrlY} ${aimEndX} ${aimEndY}`}
              fill="none"
              stroke={activePower === 1 ? "#fb7185" : "#facc15"}
              strokeWidth={activePower === 1 ? 8 : 6.5}
              strokeDasharray={activePower === 1 ? "18 10" : "12 10"}
              strokeLinecap="round"
            />
            <g transform={`translate(${aimEndX}, ${aimEndY})`}>
              <circle
                className="reticle-spin-ring"
                r="24"
                fill="none"
                stroke={activePower === 1 ? "#fb7185" : "#facc15"}
                strokeWidth="3"
                strokeDasharray="10 8"
              />
              <circle
                r="16"
                fill={
                  activePower === 1
                    ? "rgba(225, 29, 72, 0.48)"
                    : "rgba(250, 204, 21, 0.42)"
                }
                stroke="#ffffff"
                strokeWidth="3"
              />
              <line
                x1="-10"
                y1="0"
                x2="10"
                y2="0"
                stroke="#ffffff"
                strokeWidth="2.5"
              />
              <line
                x1="0"
                y1="-10"
                x2="0"
                y2="10"
                stroke="#ffffff"
                strokeWidth="2.5"
              />
            </g>
          </g>
        )}

        {/* Live Power Gauge beside Ball */}
        {showAimOverlay && !isAnimatingShot && (
          <g transform="translate(622, 486)" aria-hidden="true">
            <rect
              x="0"
              y="0"
              width="164"
              height="54"
              rx="14"
              fill="rgba(15, 23, 42, 0.88)"
              stroke={
                activePower === 1
                  ? "#fb7185"
                  : "rgba(255, 255, 255, 0.45)"
              }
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
        {canShootNow && !isShooting && !isAnimatingShot && !showAimOverlay && (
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
            <g className="drag-hint-arrow">
              <path
                d="M 560 468 L 560 426 M 548 438 L 560 424 L 572 438"
                fill="none"
                stroke="#facc15"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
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
            {/* First-time animated swipe arc toward top-right corner */}
            {showCoachmark && (
              <g className="coachmark-swipe-arc" aria-hidden="true">
                <path
                  d="M 568 498 Q 668 354 736 198"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="3.5"
                  strokeDasharray="10 8"
                  strokeLinecap="round"
                  opacity="0.88"
                />
                <circle
                  cx="744"
                  cy="186"
                  r="14"
                  fill="rgba(250, 204, 21, 0.28)"
                  stroke="#fde047"
                  strokeWidth="2.5"
                />
              </g>
            )}
          </g>
        )}

        {/* Tactical Net Heatmap Markers (shows prior kicks in the current shootout) */}
        {kicks.length > 0 && !isAnimatingShot && (
          <g className="tactical-net-heatmap" aria-hidden="true">
            {kicks.map((k, idx) => {
              const target = GOAL_TARGETS[k.aim as AimZone] ?? GOAL_TARGETS[2];
              const jitterX = ((idx % 3) - 1) * 14;
              const jitterY = idx >= 3 ? 14 : -6;
              const mx = target.x + jitterX;
              const my =
                (k.power === 1 ? target.yBlast : target.yPlaced) + jitterY;
              const fill =
                k.outcome === 0
                  ? "#22c55e"
                  : k.outcome === 2
                    ? "#facc15"
                    : "#e11d48";
              const textCol = k.outcome === 2 ? "#0f172a" : "#ffffff";
              return (
                <g key={k.kick_number} opacity="0.88">
                  <circle
                    cx={mx}
                    cy={my}
                    r="11"
                    fill={fill}
                    stroke="#0f172a"
                    strokeWidth="2.2"
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    fill={textCol}
                    fontFamily="Barlow Condensed, sans-serif"
                    fontWeight="800"
                    fontSize="13"
                  >
                    {k.kick_number}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Keylor Tactical Provocation Bubble */}
        {keylorTauntText && (
          <g className="keylor-taunt-bubble" aria-hidden="true">
            <rect
              x="448"
              y="148"
              width="224"
              height="32"
              rx="16"
              fill="#facc15"
              stroke="#0f172a"
              strokeWidth="3"
            />
            <polygon
              points="552,180 568,180 560,192"
              fill="#facc15"
              stroke="#0f172a"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <text
              x="560"
              y="169"
              textAnchor="middle"
              fill="#0f172a"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="16"
              letterSpacing="0.3"
            >
              {keylorTauntText}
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

        {/* Dynamic Turf Divot & Flying Grass Blades right on Strike */}
        {animFrame && animFrame.divotProgress < 1 && (
          <g
            opacity={1 - animFrame.divotProgress}
            aria-hidden="true"
          >
            <ellipse
              cx={BALL_ORIGIN.x}
              cy={BALL_ORIGIN.y + 26}
              rx={16 + animFrame.divotProgress * 34}
              ry={6 + animFrame.divotProgress * 12}
              fill="none"
              stroke="rgba(255, 255, 255, 0.75)"
              strokeWidth="3"
            />
            {[
              { dx: -44, dy: -28, c: "#bbf7d0" },
              { dx: -18, dy: -42, c: "#4ade80" },
              { dx: 18, dy: -40, c: "#bbf7d0" },
              { dx: 44, dy: -26, c: "#4ade80" },
              { dx: 0, dy: -48, c: "#ffffff" },
            ].map((blade, i) => (
              <circle
                key={i}
                cx={BALL_ORIGIN.x + blade.dx * animFrame.divotProgress}
                cy={
                  BALL_ORIGIN.y +
                  24 +
                  blade.dy * animFrame.divotProgress +
                  22 * animFrame.divotProgress * animFrame.divotProgress
                }
                r={4.2 * (1 - animFrame.divotProgress * 0.5)}
                fill={blade.c}
              />
            ))}
          </g>
        )}

        {/* 9. Motion Comet Trail behind the Flying Ball */}
        {animFrame && animFrame.trail.length > 0 && (
          <g aria-hidden="true">
            {animFrame.trail.map((sample, idx) => (
              <circle
                key={idx}
                cx={sample.x}
                cy={sample.y}
                r={sample.radius}
                fill={animKick?.power === 1 ? "#fb7185" : "#facc15"}
                opacity={sample.opacity}
              />
            ))}
          </g>
        )}

        {/* Ball & Ground Shadow (in front of goalposts during flight, save, post, or idle) */}
        {!ballBehindGoalFrame && (
          <>
            <ellipse
              cx={shadowX}
              cy={shadowY}
              rx={34 * shadowScale}
              ry={10 * shadowScale}
              fill="rgba(15, 23, 42, 0.44)"
              opacity={shadowOpacity}
            />
            {renderSoccerBallActor()}
          </>
        )}

        {/* 10. Classic Flash Striker Cleat Swing on Kick Launch */}
        {animFrame && animFrame.boot.visible && (
          <g aria-hidden="true">
            {/* Motion swoop arc */}
            <path
              d="M 484 560 Q 528 548 576 500"
              fill="none"
              stroke="rgba(255, 255, 255, 0.85)"
              strokeWidth="9"
              strokeLinecap="round"
              opacity={animFrame.boot.swoopOpacity}
            />
            <g
              opacity={animFrame.boot.opacity}
              transform={`translate(${animFrame.boot.x.toFixed(1)}, ${animFrame.boot.y.toFixed(1)}) rotate(${animFrame.boot.rotDeg.toFixed(1)})`}
            >
              {/* Ankle & White Sock */}
              <rect
                x="-34"
                y="-36"
                width="20"
                height="30"
                rx="8"
                fill="#f8fafc"
                stroke="#0f172a"
                strokeWidth="3.5"
              />
              {/* Costa Rica Crimson Cleat */}
              <path
                d="M -36 -10 L 18 -6 C 32 -4 38 6 34 15 C 30 22 14 23 -32 22 C -40 22 -42 12 -36 -10 Z"
                fill="#e11d48"
                stroke="#0f172a"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              {/* Gold Cleat Stripe & Studs */}
              <path
                d="M -18 4 L 16 7"
                stroke="#facc15"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M -22 23 L -22 29 M -6 23 L -6 29 M 12 22 L 12 28 M 24 20 L 24 26"
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
          </g>
        )}

        {/* 11. Impact Shockwave Ring & Radial Confetti / Metallic Sparks / Parry Burst */}
        {animFrame && animFrame.impactRing.visible && (
          <circle
            cx={animFrame.impactRing.x}
            cy={animFrame.impactRing.y}
            r={animFrame.impactRing.radius}
            fill="none"
            stroke={animFrame.impactRing.color}
            strokeWidth="5"
            opacity={animFrame.impactRing.opacity}
            aria-hidden="true"
          />
        )}

        {animFrame && animFrame.particles.length > 0 && (
          <g aria-hidden="true">
            {animFrame.particles.map((sp) =>
              sp.shape === "rect" ? (
                <rect
                  key={sp.id}
                  x={-sp.size / 2}
                  y={-sp.size * 0.35}
                  width={sp.size * 1.35}
                  height={sp.size * 0.72}
                  rx="2"
                  fill={sp.color}
                  opacity={sp.opacity}
                  transform={`translate(${sp.x.toFixed(1)}, ${sp.y.toFixed(1)}) rotate(${sp.rotation.toFixed(0)})`}
                />
              ) : sp.shape === "star" ? (
                <path
                  key={sp.id}
                  d={`M 0 ${-sp.size} L ${sp.size * 0.32} ${-sp.size * 0.32} L ${sp.size} 0 L ${sp.size * 0.32} ${sp.size * 0.32} L 0 ${sp.size} L ${-sp.size * 0.32} ${sp.size * 0.32} L ${-sp.size} 0 L ${-sp.size * 0.32} ${-sp.size * 0.32} Z`}
                  fill={sp.color}
                  opacity={sp.opacity}
                  transform={`translate(${sp.x.toFixed(1)}, ${sp.y.toFixed(1)}) rotate(${sp.rotation.toFixed(0)})`}
                />
              ) : (
                <circle
                  key={sp.id}
                  cx={sp.x}
                  cy={sp.y}
                  r={sp.size * 0.65}
                  fill={sp.color}
                  opacity={sp.opacity}
                />
              )
            )}
          </g>
        )}

        {/* Optional Costa Rican Night Rain Overlay (disabled automatically under prefers-reduced-motion) */}
        {nightRain && (
          <g className="stadium-rain-layer" aria-hidden="true" pointerEvents="none">
            {NIGHT_RAIN_STREAKS.map((drop) => (
              <line
                key={drop.id}
                x1={drop.x}
                y1={drop.y}
                x2={drop.x - 8}
                y2={drop.y + drop.len}
                stroke="rgba(186, 230, 253, 0.36)"
                strokeWidth="1.6"
                strokeLinecap="round"
                className="stadium-rain-streak"
                style={{
                  animationDelay: drop.delay,
                  animationDuration: drop.duration,
                }}
              />
            ))}
          </g>
        )}

        {/* Brief Golden Floodlight Celebration Flash on Goal Impact */}
        {animFrame && animFrame.goalFlashOpacity > 0.01 && (
          <rect
            x="-360"
            y="-280"
            width="1840"
            height="1220"
            fill="#fef08a"
            opacity={animFrame.goalFlashOpacity}
            pointerEvents="none"
          />
        )}
      </svg>

      {/* Quiet keyboard-shortcut legend only when pitch is shootable */}
      {canShootNow && (
        <div className="pitch-gesture-legend">
          <span>
            <strong>Gesto:</strong> arrastrá el balón hacia el ángulo (corto =
            Colocado / Panenka · alto = Fierrazo) y soltá.
          </span>
          <span className="pitch-gesture-legend__kbd">
            Teclado: <kbd>1</kbd>–<kbd>5</kbd> zonas ·{" "}
            <kbd>Q</kbd>/<kbd>W</kbd> potencia · <kbd>Espacio</kbd> patear
          </span>
        </div>
      )}
    </div>
  );
}
