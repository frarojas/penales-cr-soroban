import type { AimZone, RawKickRecord, ShotPowerMode } from "./penalesContract";

export const BALL_ORIGIN = { x: 560, y: 520 };
export const GOAL_LINE_Y = 358;

export const GOAL_TARGETS: Record<
  AimZone,
  {
    x: number;
    yPlaced: number;
    yBlast: number;
    label: string;
  }
> = {
  0: {
    x: 382,
    yPlaced: 256,
    yBlast: 180,
    label: "Izquierda",
  },
  1: {
    x: 560,
    yPlaced: 174,
    yBlast: 158,
    label: "Panenka",
  },
  2: {
    x: 738,
    yPlaced: 256,
    yBlast: 180,
    label: "Derecha",
  },
};

export interface TrailSample {
  x: number;
  y: number;
  radius: number;
  opacity: number;
}

export interface SparkParticle {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
  rotation: number;
  shape: "circle" | "rect" | "star";
}

export interface KeeperPose {
  tx: number;
  ty: number;
  rotDeg: number;
  scaleX: number;
  scaleY: number;
  leftArmDeg: number;
  rightArmDeg: number;
  leftArmScale: number;
  rightArmScale: number;
  shadowTx: number;
  shadowScaleX: number;
  shadowOpacity: number;
  dustX: number;
  dustY: number;
  dustScale: number;
  dustOpacity: number;
  mood: "idle" | "diving" | "saved" | "conceded";
}

export interface BootSwingFrame {
  visible: boolean;
  x: number;
  y: number;
  rotDeg: number;
  opacity: number;
  swoopOpacity: number;
}

export interface NetRippleFrame {
  active: boolean;
  bulgeX: number;
  bulgeY: number;
  intensity: number; // -1..1 damped oscillation
  skewDeg: number;
  scaleY: number;
}

export interface ShotAnimationFrame {
  elapsedMs: number;
  flightMs: number;
  phase: "flight" | "impact";
  impactProgress: number; // 0 before impact, 0..1 after impact
  ballX: number;
  ballY: number;
  ballScaleX: number;
  ballScaleY: number;
  ballRotDeg: number;
  ballOpacity: number;
  shadowX: number;
  shadowY: number;
  shadowScale: number;
  shadowOpacity: number;
  trail: TrailSample[];
  boot: BootSwingFrame;
  divotProgress: number; // 0..1 right at takeoff
  keeper: KeeperPose;
  netRipple: NetRippleFrame;
  impactRing: {
    visible: boolean;
    x: number;
    y: number;
    radius: number;
    opacity: number;
    color: string;
  };
  particles: SparkParticle[];
  screenShakeX: number;
  screenShakeY: number;
  crossbarShakeY: number;
  goalFlashOpacity: number;
}

export function getFlightDurationMs(kick: RawKickRecord): number {
  const isPanenka = kick.aim === 1 && kick.power === 0;
  if (kick.power === 1) return 340;
  if (isPanenka) return 620;
  return 470;
}

export function getTotalAnimationMs(kick: RawKickRecord): number {
  return getFlightDurationMs(kick) + 1850;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function easeOutExpo(t: number): number {
  const c = clamp01(t);
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const inv = 1 - t;
  return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
}

export function getShotEndpoints(kick: RawKickRecord): {
  endX: number;
  endY: number;
  ctrlX: number;
  ctrlY: number;
  isPanenka: boolean;
  isBlast: boolean;
} {
  const aim = (kick.aim as AimZone) ?? 1;
  const power = (kick.power as ShotPowerMode) ?? 0;
  const target = GOAL_TARGETS[aim] ?? GOAL_TARGETS[1];
  const isBlast = power === 1;
  const isPanenka = aim === 1 && power === 0;

  let endX = target.x;
  let endY = isBlast ? target.yBlast : target.yPlaced;

  if (kick.outcome === 2) {
    // Crossbar clang!
    endY = 136;
    endX = aim === 0 ? 426 : aim === 2 ? 694 : 560;
  } else if (kick.outcome === 1) {
    // Keeper parry contact point
    endX = aim === 0 ? 396 : aim === 2 ? 724 : 560;
    endY = aim === 1 ? 210 : isBlast ? 214 : 258;
  }

  const lateralDelta = endX - BALL_ORIGIN.x;
  const curveBend = isBlast
    ? lateralDelta * 0.08
    : lateralDelta < -40
      ? -92
      : lateralDelta > 40
        ? 92
        : 0;

  const ctrlX = (BALL_ORIGIN.x + endX) / 2 + curveBend;
  const ctrlY = isPanenka
    ? 86
    : isBlast
      ? (BALL_ORIGIN.y + endY) / 2 - 22
      : (BALL_ORIGIN.y + endY) / 2 - 74;

  return { endX, endY, ctrlX, ctrlY, isPanenka, isBlast };
}

function computeKeeperDive(
  kick: RawKickRecord,
  elapsedMs: number,
  flightMs: number
): KeeperPose {
  const dive = kick.keeper_dive as AimZone;
  const outcome = kick.outcome;
  const uFlight = clamp01(elapsedMs / flightMs);
  const afterMs = Math.max(0, elapsedMs - flightMs);

  // Brief explosive spring crouch before takeoff (first 16% of flight)
  if (uFlight < 0.16) {
    const c = uFlight / 0.16;
    const squat = Math.sin(c * Math.PI);
    return {
      tx: 0,
      ty: squat * 10,
      rotDeg: dive === 0 ? -4 * squat : dive === 2 ? 4 * squat : 0,
      scaleX: 1 + squat * 0.08,
      scaleY: 1 - squat * 0.11,
      leftArmDeg: -10 * squat,
      rightArmDeg: 10 * squat,
      leftArmScale: 1,
      rightArmScale: 1,
      shadowTx: 0,
      shadowScaleX: 1 + squat * 0.09,
      shadowOpacity: 0.42,
      dustX: 560,
      dustY: 362,
      dustScale: 0,
      dustOpacity: 0,
      mood: "diving",
    };
  }

  const airU = clamp01((uFlight - 0.16) / 0.84);
  const airEase = easeOutCubic(airU);

  // Center jump (dive === 1)
  if (dive === 1) {
    const landU = clamp01(afterMs / 340);
    const jumpPeak = -44;
    let ty = lerp(0, jumpPeak, airEase);
    let scaleY = lerp(1.06, 1.03, airEase);
    let scaleX = lerp(0.95, 0.98, airEase);
    let leftArmDeg = lerp(0, 44, airEase);
    let rightArmDeg = lerp(0, -44, airEase);

    if (afterMs > 0) {
      // Gravity drop back onto the turf with springy landing
      if (landU < 0.72) {
        const dropT = landU / 0.72;
        ty = lerp(jumpPeak, 6, dropT * dropT);
        scaleY = lerp(1.03, 0.9, dropT);
        scaleX = lerp(0.98, 1.07, dropT);
      } else {
        const recoverT = (landU - 0.72) / 0.28;
        ty = lerp(6, 0, easeOutCubic(recoverT));
        scaleY = lerp(0.9, 1, easeOutCubic(recoverT));
        scaleX = lerp(1.07, 1, easeOutCubic(recoverT));
      }
      if (outcome === 1) {
        // Saved! Fist pump celebration
        const pump = Math.sin(Math.min(1, afterMs / 500) * Math.PI * 2) * 10;
        leftArmDeg = 52 + pump;
        rightArmDeg = -52 - pump;
      } else {
        // Conceded / crossbar slump
        leftArmDeg = lerp(44, -22, easeOutCubic(clamp01(afterMs / 420)));
        rightArmDeg = lerp(-44, 22, easeOutCubic(clamp01(afterMs / 420)));
      }
    }

    const heightRatio = Math.max(0, -ty / 44);
    return {
      tx: 0,
      ty,
      rotDeg: 0,
      scaleX,
      scaleY,
      leftArmDeg,
      rightArmDeg,
      leftArmScale: 1.05,
      rightArmScale: 1.05,
      shadowTx: 0,
      shadowScaleX: 1 - heightRatio * 0.28,
      shadowOpacity: 0.42 - heightRatio * 0.16,
      dustX: 560,
      dustY: 360,
      dustScale: afterMs > 180 && afterMs < 560 ? lerp(0.4, 1.25, (afterMs - 180) / 380) : 0,
      dustOpacity: afterMs > 180 && afterMs < 560 ? (1 - (afterMs - 180) / 380) * 0.55 : 0,
      mood: afterMs > 60 ? (outcome === 1 ? "saved" : "conceded") : "diving",
    };
  }

  // Side full-extension athletic dive pivoting cleanly around center of mass (560, 286)
  // Keeps the goalkeeper grounded inside the goalposts (300..820) and visible on mobile!
  const dir = dive === 0 ? -1 : 1;
  const airborneTx = dir * 102;
  const airborneTy = kick.power === 1 ? -26 : -10;
  const airborneRot = dir * 56;

  let tx = lerp(0, airborneTx, airEase);
  let ty = lerp(0, airborneTy, Math.sin(airEase * Math.PI * 0.65));
  let rotDeg = lerp(0, airborneRot, airEase);
  let scaleX = lerp(1.04, 1.03, airEase);
  let scaleY = lerp(0.96, 1.04, airEase);

  let leftArmDeg = dir === -1 ? lerp(0, 28, airEase) : lerp(0, -14, airEase);
  let rightArmDeg = dir === 1 ? lerp(0, -28, airEase) : lerp(0, 14, airEase);
  let leftArmScale = dir === -1 ? lerp(1, 1.12, airEase) : 1;
  let rightArmScale = dir === 1 ? lerp(1, 1.12, airEase) : 1;

  let dustScale = 0;
  let dustOpacity = 0;

  if (afterMs > 0) {
    // Landing + controlled turf slide inside the goal mouth
    const landU = clamp01(afterMs / 440);
    const slideEase = easeOutExpo(landU);
    tx = airborneTx + dir * 14 * slideEase;
    ty = lerp(airborneTy, 40, easeOutCubic(clamp01(afterMs / 270)));
    rotDeg = lerp(airborneRot, dir * 74, easeOutCubic(clamp01(afterMs / 290)));
    scaleX = 1.02;
    scaleY = 0.96;

    // Turf dust puff right as keeper hits the grass and slides
    if (afterMs >= 90 && afterMs <= 760) {
      const d = (afterMs - 90) / 670;
      dustScale = lerp(0.35, 1.45, easeOutCubic(d));
      dustOpacity = Math.sin(d * Math.PI) * 0.72;
    }

    if (outcome === 1 && afterMs > 340) {
      // Triumphant fist raise on save
      const celeb = Math.sin(clamp01((afterMs - 340) / 480) * Math.PI) * 14;
      if (dir === -1) leftArmDeg = 36 + celeb;
      else rightArmDeg = -36 - celeb;
    }
  }

  return {
    tx,
    ty,
    rotDeg,
    scaleX,
    scaleY,
    leftArmDeg,
    rightArmDeg,
    leftArmScale,
    rightArmScale,
    shadowTx: tx,
    shadowScaleX: afterMs > 120 ? 1.48 : lerp(1, 1.28, airEase),
    shadowOpacity: afterMs > 120 ? 0.44 : 0.28,
    dustX: 560 + tx - dir * 14,
    dustY: 364,
    dustScale,
    dustOpacity,
    mood: afterMs > 80 ? (outcome === 1 ? "saved" : "conceded") : "diving",
  };
}

function buildParticles(
  kick: RawKickRecord,
  impactX: number,
  impactY: number,
  afterMs: number
): SparkParticle[] {
  if (afterMs <= 0 || afterMs > 1100) return [];

  const t = clamp01(afterMs / 950);
  const particles: SparkParticle[] = [];

  if (kick.outcome === 0) {
    // Goal: vibrant celebratory confetti & gold starburst!
    const colors = [
      "#facc15",
      "#22c55e",
      "#ffffff",
      "#fb7185",
      "#fde047",
      "#38bdf8",
    ];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.14;
      const speed = 78 + (i % 4) * 34;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed - 48;
      const px = impactX + vx * t;
      const py = impactY + vy * t + 135 * t * t;
      particles.push({
        id: i,
        x: px,
        y: py,
        size: i % 3 === 0 ? 8.5 : 6.5,
        color: colors[i % colors.length],
        opacity: Math.max(0, 1 - t * 1.05),
        rotation: (i * 47 + afterMs * 0.55) % 360,
        shape: i % 2 === 0 ? "rect" : "circle",
      });
    }
  } else if (kick.outcome === 2) {
    // Crossbar clang: hot metallic golden-white sparks!
    const colors = ["#ffffff", "#fef08a", "#facc15", "#fb923c"];
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + (i / (count - 1)) * Math.PI * 1.4 - 0.2;
      const speed = 95 + (i % 3) * 42;
      const px = impactX + Math.cos(angle) * speed * t;
      const py = impactY + Math.sin(angle) * speed * t + 180 * t * t;
      particles.push({
        id: i,
        x: px,
        y: py,
        size: 5 + (i % 3) * 1.8,
        color: colors[i % colors.length],
        opacity: Math.max(0, 1 - t * 1.35),
        rotation: (i * 60 + afterMs * 0.8) % 360,
        shape: "star",
      });
    }
  } else {
    // Save: sharp white-cyan glove parry burst!
    const colors = ["#ffffff", "#dbeafe", "#facc15"];
    const count = 10;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 64 + (i % 3) * 26;
      const px = impactX + Math.cos(angle) * speed * t;
      const py = impactY + Math.sin(angle) * speed * t + 65 * t * t;
      particles.push({
        id: i,
        x: px,
        y: py,
        size: 5.5,
        color: colors[i % colors.length],
        opacity: Math.max(0, 1 - t * 1.45),
        rotation: i * 36,
        shape: "circle",
      });
    }
  }

  return particles;
}

export function computeShotFrame(
  kick: RawKickRecord,
  elapsedMs: number,
  reducedMotion = false
): ShotAnimationFrame {
  const flightMs = getFlightDurationMs(kick);
  const { endX, endY, ctrlX, ctrlY, isPanenka, isBlast } =
    getShotEndpoints(kick);
  const keeper = computeKeeperDive(kick, elapsedMs, flightMs);

  // Classic Flash striker cleat swing (0..220ms)
  const bootVisible = !reducedMotion && elapsedMs >= 0 && elapsedMs <= 230;
  let boot: BootSwingFrame = {
    visible: false,
    x: BALL_ORIGIN.x - 42,
    y: BALL_ORIGIN.y + 38,
    rotDeg: -36,
    opacity: 0,
    swoopOpacity: 0,
  };
  if (bootVisible) {
    const bu = clamp01(elapsedMs / 230);
    // Impact occurs right near bu = 0.25
    const swing = easeOutCubic(bu);
    boot = {
      visible: true,
      x: lerp(BALL_ORIGIN.x - 70, BALL_ORIGIN.x + 28, swing),
      y: lerp(BALL_ORIGIN.y + 44, BALL_ORIGIN.y - 26, swing),
      rotDeg: lerp(-48, 38, swing),
      opacity: bu < 0.55 ? 1 : 1 - (bu - 0.55) / 0.45,
      swoopOpacity: bu < 0.65 ? Math.sin((bu / 0.65) * Math.PI) * 0.85 : 0,
    };
  }

  const divotProgress = clamp01(elapsedMs / 320);

  // FLIGHT PHASE (0 .. flightMs)
  if (elapsedMs < flightMs) {
    const rawU = clamp01(elapsedMs / flightMs);
    const u = isBlast
      ? 1 - Math.pow(1 - rawU, 1.25)
      : isPanenka
        ? rawU
        : 1 - Math.pow(1 - rawU, 1.15);

    const ballX = quadBezier(BALL_ORIGIN.x, ctrlX, endX, u);
    const ballY = quadBezier(BALL_ORIGIN.y, ctrlY, endY, u);
    const baseScale = lerp(1.0, 0.46, Math.pow(u, 0.88));

    // Launch squash-and-stretch impulse
    const launchStretch =
      rawU < 0.18 ? Math.sin((rawU / 0.18) * Math.PI) * (isBlast ? 0.18 : 0.1) : 0;
    const ballScaleX = baseScale * (1 - launchStretch * 0.5);
    const ballScaleY = baseScale * (1 + launchStretch);

    const spinRate = isBlast ? 820 : isPanenka ? -280 : 560;
    const ballRotDeg = rawU * spinRate;

    // Ground shadow strictly tracks the grass plane beneath the ball
    const groundY = lerp(BALL_ORIGIN.y + 30, GOAL_LINE_Y + 4, u);
    const altitude = Math.max(0, groundY - ballY);
    const altFactor = clamp01(altitude / 260);

    // Curved fading comet trail behind the flying ball
    const trail: TrailSample[] = [];
    if (!reducedMotion && rawU > 0.04) {
      const steps = isBlast ? 7 : 5;
      const span = isBlast ? 0.34 : 0.24;
      for (let i = 1; i <= steps; i++) {
        const tu = Math.max(0, u - (i / steps) * span);
        const tx = quadBezier(BALL_ORIGIN.x, ctrlX, endX, tu);
        const ty = quadBezier(BALL_ORIGIN.y, ctrlY, endY, tu);
        const tScale = lerp(1.0, 0.46, Math.pow(tu, 0.88));
        trail.push({
          x: tx,
          y: ty,
          radius: 26 * tScale * (1 - i / (steps + 2)),
          opacity: (1 - i / (steps + 1)) * (isBlast ? 0.56 : 0.38),
        });
      }
    }

    return {
      elapsedMs,
      flightMs,
      phase: "flight",
      impactProgress: 0,
      ballX,
      ballY,
      ballScaleX,
      ballScaleY,
      ballRotDeg,
      ballOpacity: 1,
      shadowX: ballX,
      shadowY: groundY,
      shadowScale: baseScale * (1 - altFactor * 0.45),
      shadowOpacity: 0.42 * (1 - altFactor * 0.62),
      trail,
      boot,
      divotProgress,
      keeper,
      netRipple: {
        active: false,
        bulgeX: endX,
        bulgeY: endY,
        intensity: 0,
        skewDeg: 0,
        scaleY: 1,
      },
      impactRing: {
        visible: false,
        x: endX,
        y: endY,
        radius: 0,
        opacity: 0,
        color: "#ffffff",
      },
      particles: [],
      screenShakeX: 0,
      screenShakeY: 0,
      crossbarShakeY: 0,
      goalFlashOpacity: 0,
    };
  }

  // POST-IMPACT PHYSICS PHASE (elapsedMs >= flightMs)
  const afterMs = elapsedMs - flightMs;
  const afterSec = afterMs / 1000;
  const impactProgress = clamp01(afterMs / 1500);
  const spinBase = isBlast ? 820 : isPanenka ? -280 : 560;

  let ballX = endX;
  let ballY = endY;
  let ballScaleX = 0.46;
  let ballScaleY = 0.46;
  let ballRotDeg = spinBase;
  let ballOpacity = 1;
  let shadowX = endX;
  let shadowY = GOAL_LINE_Y + 2;
  let shadowScale = 0.44;
  let shadowOpacity = 0.32;

  let netRipple: NetRippleFrame = {
    active: false,
    bulgeX: endX,
    bulgeY: endY,
    intensity: 0,
    skewDeg: 0,
    scaleY: 1,
  };

  let screenShakeX = 0;
  let screenShakeY = 0;
  let crossbarShakeY = 0;
  let goalFlashOpacity = 0;

  // Impact contact ring right at collision
  const ringU = clamp01(afterMs / 360);
  const impactRing = {
    visible: !reducedMotion && afterMs < 360,
    x: endX,
    y: endY,
    radius: lerp(14, kick.outcome === 0 ? 78 : 66, easeOutCubic(ringU)),
    opacity: (1 - ringU) * 0.9,
    color:
      kick.outcome === 0
        ? "#facc15"
        : kick.outcome === 2
          ? "#fef08a"
          : "#ffffff",
  };

  if (kick.outcome === 0) {
    // GOAL: ball slams back net, net billows with damped spring, then ball drops & bounces on grass inside goal!
    const netOsc =
      afterMs < 900
        ? Math.sin(afterSec * 24) * Math.exp(-afterSec * 4.8)
        : 0;
    const cornerDir = kick.aim === 0 ? -1 : kick.aim === 2 ? 1 : 0;
    netRipple = {
      active: afterMs < 950,
      bulgeX: endX,
      bulgeY: endY,
      intensity: netOsc,
      skewDeg: cornerDir * netOsc * 3.8,
      scaleY: 1 + Math.abs(netOsc) * 0.045,
    };

    // Subtle celebration flash + micro-shake on Fierrazo goal
    goalFlashOpacity =
      !reducedMotion && afterMs < 260 ? (1 - afterMs / 260) * 0.24 : 0;
    if (!reducedMotion && isBlast && afterMs < 240) {
      const damp = 1 - afterMs / 240;
      screenShakeX = Math.sin(afterMs * 0.09) * 5 * damp;
      screenShakeY = Math.cos(afterMs * 0.11) * 3.5 * damp;
    }

    // Ball nestles slightly inward into net then drops with 2 damped turf bounces
    const floorY = 342;
    const driftDir = kick.aim === 0 ? 1 : kick.aim === 2 ? -1 : 0.35;
    ballX = endX + driftDir * Math.min(34, afterSec * 38);

    const dropSpan = Math.max(8, floorY - endY);
    const fallTime = Math.sqrt((2 * dropSpan) / 980);
    if (afterSec < fallTime) {
      ballY = endY + 0.5 * 980 * afterSec * afterSec;
    } else {
      const b1 = afterSec - fallTime;
      const v1 = 980 * fallTime * 0.42;
      const bounce1Dur = (2 * v1) / 980;
      if (b1 < bounce1Dur) {
        ballY = floorY - (v1 * b1 - 0.5 * 980 * b1 * b1);
      } else {
        const b2 = b1 - bounce1Dur;
        const v2 = v1 * 0.42;
        const bounce2Dur = (2 * v2) / 980;
        if (b2 < bounce2Dur) {
          ballY = floorY - (v2 * b2 - 0.5 * 980 * b2 * b2);
        } else {
          ballY = floorY;
        }
      }
    }

    // Brief net squash at very start of impact
    const squash = afterMs < 110 ? Math.sin((afterMs / 110) * Math.PI) * 0.16 : 0;
    ballScaleX = 0.42 * (1 + squash);
    ballScaleY = 0.42 * (1 - squash);
    ballRotDeg = spinBase + afterSec * 220 * Math.exp(-afterSec * 1.4);

    shadowX = ballX;
    shadowY = floorY + 12;
    const alt = Math.max(0, floorY - ballY);
    shadowScale = 0.42 * (1 - clamp01(alt / 180) * 0.35);
    shadowOpacity = 0.35 * (1 - clamp01(alt / 180) * 0.5);
  } else if (kick.outcome === 1) {
    // SAVE: ball hits gloves and deflects outward & diagonally across the penalty box!
    const deflectDir = kick.aim === 0 ? -1 : kick.aim === 2 ? 1 : -0.75;
    const vx = deflectDir * 245;
    const vy0 = -165;
    const gravity = 820;

    // Bounce once on turf at y = 408
    const floorY = 408;
    const rawY = endY + vy0 * afterSec + 0.5 * gravity * afterSec * afterSec;
    ballX = endX + vx * Math.min(afterSec, 1.05);

    if (rawY <= floorY) {
      ballY = rawY;
    } else {
      // Approximate bounce moment
      const tHit =
        (-vy0 + Math.sqrt(vy0 * vy0 + 2 * gravity * Math.max(0, floorY - endY))) /
        gravity;
      const b1 = Math.max(0, afterSec - tHit);
      const vBounce = (vy0 + gravity * tHit) * 0.48;
      const bY = floorY - (vBounce * b1 - 0.5 * gravity * b1 * b1);
      ballY = Math.min(floorY, bY);
    }

    const scaleGrow = lerp(0.46, 0.56, clamp01(afterSec / 0.7));
    const impactSquash =
      afterMs < 95 ? Math.sin((afterMs / 95) * Math.PI) * 0.22 : 0;
    ballScaleX = scaleGrow * (1 - impactSquash);
    ballScaleY = scaleGrow * (1 + impactSquash);
    ballRotDeg = spinBase - deflectDir * afterSec * 580;
    ballOpacity = afterMs > 950 ? clamp01(1 - (afterMs - 950) / 450) : 1;

    shadowX = ballX;
    shadowY = lerp(GOAL_LINE_Y + 6, floorY + 14, clamp01(afterSec / 0.55));
    const alt = Math.max(0, shadowY - ballY);
    shadowScale = scaleGrow * (1 - clamp01(alt / 220) * 0.4);
    shadowOpacity = ballOpacity * 0.34 * (1 - clamp01(alt / 220) * 0.55);

    if (!reducedMotion && afterMs < 200) {
      const d = 1 - afterMs / 200;
      screenShakeX = deflectDir * Math.sin(afterMs * 0.1) * 4 * d;
    }
  } else {
    // CROSSBAR CLANG (outcome === 2): explosive metallic shake + high upward ricochet!
    const bounceDir = kick.aim === 0 ? -1 : kick.aim === 2 ? 1 : 0.5;
    ballX = endX + bounceDir * 155 * afterSec;
    ballY = endY - 310 * afterSec + 680 * afterSec * afterSec;
    const ricochetScale = lerp(0.46, 0.62, clamp01(afterSec / 0.75));
    const clangSquash =
      afterMs < 90 ? Math.sin((afterMs / 90) * Math.PI) * 0.28 : 0;
    ballScaleX = ricochetScale * (1 + clangSquash);
    ballScaleY = ricochetScale * (1 - clangSquash);
    ballRotDeg = spinBase + bounceDir * afterSec * 780;
    ballOpacity = afterMs > 820 ? clamp01(1 - (afterMs - 820) / 380) : 1;

    shadowX = ballX;
    shadowY = lerp(GOAL_LINE_Y + 6, 440, clamp01(afterSec / 0.85));
    shadowScale = 0.28;
    shadowOpacity = ballOpacity * 0.18;

    if (!reducedMotion && afterMs < 420) {
      const d = 1 - afterMs / 420;
      screenShakeX = Math.sin(afterMs * 0.085) * 9 * d;
      screenShakeY = Math.cos(afterMs * 0.11) * 5 * d;
      crossbarShakeY = Math.sin(afterMs * 0.14) * 5.5 * d;
    }
  }

  return {
    elapsedMs,
    flightMs,
    phase: "impact",
    impactProgress,
    ballX,
    ballY,
    ballScaleX,
    ballScaleY,
    ballRotDeg,
    ballOpacity,
    shadowX,
    shadowY,
    shadowScale,
    shadowOpacity,
    trail: [],
    boot,
    divotProgress: 1,
    keeper,
    netRipple,
    impactRing,
    particles: buildParticles(kick, endX, endY, afterMs),
    screenShakeX,
    screenShakeY,
    crossbarShakeY,
    goalFlashOpacity,
  };
}
