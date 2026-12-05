import test from "node:test";
import assert from "node:assert/strict";
import {
  BALL_ORIGIN,
  GOAL_LINE_Y,
  GOAL_TARGETS,
  computeShotFrame,
  getFlightDurationMs,
  getShotEndpoints,
  getTotalAnimationMs,
} from "../src/lib/shotPhysics.ts";

function makeKick(
  overrides: Partial<{
    kick_number: number;
    aim: number;
    power: number;
    keeper_dive: number;
    outcome: number;
    points_awarded: number;
  }> = {}
) {
  return {
    kick_number: 1,
    aim: 0,
    power: 0,
    keeper_dive: 3,
    outcome: 0,
    points_awarded: 115,
    ...overrides,
  };
}

test("v4 exposes all 5 real goalmouth target zones (0..=4) with proper left/center/right geometry", () => {
  assert.equal(Object.keys(GOAL_TARGETS).length, 5);
  assert.ok(GOAL_TARGETS[0].x < GOAL_TARGETS[2].x && GOAL_TARGETS[2].x < GOAL_TARGETS[3].x);
  assert.ok(GOAL_TARGETS[0].yPlaced < GOAL_TARGETS[1].yPlaced, "Top-left must sit higher than bottom-left");
  assert.ok(GOAL_TARGETS[3].yPlaced < GOAL_TARGETS[4].yPlaced, "Top-right must sit higher than bottom-right");
  assert.equal(GOAL_TARGETS[2].side, "center");
});

test("flight duration reflects Fierrazo (340ms), Colocado (470ms) and Panenka (620ms at aim=2)", () => {
  assert.equal(getFlightDurationMs(makeKick({ aim: 0, power: 1 })), 340);
  assert.equal(getFlightDurationMs(makeKick({ aim: 3, power: 0 })), 470);
  assert.equal(getFlightDurationMs(makeKick({ aim: 4, power: 0 })), 470);
  assert.equal(getFlightDurationMs(makeKick({ aim: 2, power: 0 })), 620);
  assert.equal(
    getTotalAnimationMs(makeKick({ aim: 2, power: 0 })),
    620 + 1850
  );
});

test("ball starts exactly at penalty spot and shrinks smoothly in perspective during flight", () => {
  const kick = makeKick({ aim: 3, power: 0, outcome: 0 });
  const start = computeShotFrame(kick, 0);
  assert.equal(start.phase, "flight");
  assert.equal(start.ballX, BALL_ORIGIN.x);
  assert.equal(start.ballY, BALL_ORIGIN.y);
  assert.equal(start.ballScaleX, 1);
  assert.equal(start.ballScaleY, 1);

  const mid = computeShotFrame(kick, 235);
  assert.equal(mid.phase, "flight");
  assert.ok(mid.ballScaleX < 0.85 && mid.ballScaleX > 0.5);
  assert.ok(mid.trail.length > 0);
  assert.ok(mid.ballRotDeg > 0);
});

test("Panenka lob (aim=2, power=0) arcs high with negative backspin and clear ground-shadow separation", () => {
  const panenka = makeKick({ aim: 2, power: 0, keeper_dive: 0, outcome: 0 });
  const ep = getShotEndpoints(panenka);
  assert.equal(ep.isPanenka, true);
  assert.ok(ep.ctrlY < 100, "Panenka control point must lob high");

  const apex = computeShotFrame(panenka, 310);
  assert.ok(apex.ballRotDeg < 0, "Panenka must spin backward (backspin)");
  assert.ok(
    apex.shadowY - apex.ballY > 180,
    "Panenka shadow must separate dramatically beneath the lobbed ball"
  );
  assert.ok(apex.shadowOpacity < 0.35);
});

test("Goal impact triggers damped net ripple, confetti particles, and ball dropping inside goal", () => {
  const kick = makeKick({ aim: 0, power: 0, keeper_dive: 4, outcome: 0 });
  const flightMs = getFlightDurationMs(kick);

  const atImpact = computeShotFrame(kick, flightMs + 60);
  assert.equal(atImpact.phase, "impact");
  assert.equal(atImpact.netRipple.active, true);
  assert.equal(atImpact.impactRing.visible, true);
  assert.equal(atImpact.particles.length, 16);
  assert.ok(atImpact.goalFlashOpacity > 0);

  const settled = computeShotFrame(kick, flightMs + 1400);
  assert.ok(
    settled.ballY <= 345 && settled.ballY >= 300,
    "Goal ball must settle on the turf inside the goal mouth"
  );
  assert.equal(settled.ballOpacity, 1);
});

test("Save impact triggers outward diagonal deflection and keeper celebratory mood", () => {
  const kick = makeKick({ aim: 3, power: 0, keeper_dive: 3, outcome: 1, points_awarded: 0 });
  const flightMs = getFlightDurationMs(kick);

  const parry = computeShotFrame(kick, flightMs + 120);
  assert.equal(parry.phase, "impact");
  assert.equal(parry.keeper.mood, "saved");
  assert.equal(parry.netRipple.active, false);
  assert.equal(parry.particles.length, 10);

  const deflected = computeShotFrame(kick, flightMs + 500);
  assert.ok(
    deflected.ballX > GOAL_TARGETS[3].x,
    "Right-corner save must deflect outward to the right"
  );
});

test("Crossbar clang impacts at y=136, shakes crossbar & stage, and ricochets upward", () => {
  const kick = makeKick({ aim: 2, power: 1, keeper_dive: 0, outcome: 2, points_awarded: 0 });
  const flightMs = getFlightDurationMs(kick);
  const ep = getShotEndpoints(kick);
  assert.equal(ep.endY, 136);

  const clang = computeShotFrame(kick, flightMs + 35);
  assert.equal(clang.phase, "impact");
  assert.equal(clang.particles.length, 12);
  assert.ok(
    Math.abs(clang.crossbarShakeY) > 0 || Math.abs(clang.screenShakeX) > 0,
    "Crossbar hit must produce tangible vibration"
  );
  assert.ok(clang.ballY < 136, "Ball must ricochet upward off the crossbar");
});

test("High dives vs. low grass-skimming dives produce distinct keeper vertical heights", () => {
  const highKick = makeKick({ aim: 0, keeper_dive: 0, power: 0, outcome: 1 });
  const lowKick = makeKick({ aim: 1, keeper_dive: 1, power: 0, outcome: 1 });
  const flightMs = getFlightDurationMs(highKick);

  const highPeak = computeShotFrame(highKick, flightMs * 0.85);
  const lowPeak = computeShotFrame(lowKick, flightMs * 0.85);

  assert.ok(
    highPeak.keeper.ty < lowPeak.keeper.ty,
    `Top-corner dive ty (${highPeak.keeper.ty}) must fly higher than low-corner dive ty (${lowPeak.keeper.ty})`
  );
});

test("Regression: goalkeeper dive stays strictly inside goalposts (300..820) and grounded for ALL 5 dives", () => {
  for (const dive of [0, 1, 2, 3, 4]) {
    for (const outcome of [0, 1, 2]) {
      const kick = makeKick({ aim: dive, keeper_dive: dive, power: 1, outcome });
      const total = getTotalAnimationMs(kick);
      for (let t = 0; t <= total; t += 45) {
        const frame = computeShotFrame(kick, t);
        const centerX = 560 + frame.keeper.tx;
        const centerY = 286 + frame.keeper.ty;
        assert.ok(
          centerX >= 400 && centerX <= 720,
          `Keeper center X (${centerX}) stayed within safe goalpost bounds for dive=${dive} t=${t}`
        );
        assert.ok(
          centerY >= 210 && centerY <= 355,
          `Keeper center Y (${centerY}) stayed grounded for dive=${dive} t=${t}`
        );
        assert.ok(
          Math.abs(frame.keeper.rotDeg) <= 82,
          `Keeper rotation (${frame.keeper.rotDeg}) must stay within realistic dive arc`
        );
      }
    }
  }
});

test("prefersReducedMotion disables screen shake, trails, boot swing, and goal flash", () => {
  const blastGoal = makeKick({ aim: 0, power: 1, keeper_dive: 3, outcome: 0 });
  const flightMs = getFlightDurationMs(blastGoal);

  const mid = computeShotFrame(blastGoal, 140, true);
  assert.equal(mid.trail.length, 0);
  assert.equal(mid.boot.visible, false);

  const impact = computeShotFrame(blastGoal, flightMs + 40, true);
  assert.equal(impact.screenShakeX, 0);
  assert.equal(impact.screenShakeY, 0);
  assert.equal(impact.goalFlashOpacity, 0);
  assert.equal(impact.impactRing.visible, false);

  const postHit = computeShotFrame(
    makeKick({ aim: 3, power: 1, keeper_dive: 0, outcome: 2 }),
    flightMs + 40,
    true
  );
  assert.equal(postHit.crossbarShakeY, 0);
  assert.equal(postHit.screenShakeX, 0);
});

test("ground shadow remains anchored on turf plane (GOAL_LINE_Y..BALL_ORIGIN+30) during flight", () => {
  const kick = makeKick({ aim: 0, power: 0, outcome: 0 });
  for (let t = 0; t < getFlightDurationMs(kick); t += 50) {
    const f = computeShotFrame(kick, t);
    assert.ok(
      f.shadowY >= GOAL_LINE_Y && f.shadowY <= BALL_ORIGIN.y + 32,
      `Shadow Y (${f.shadowY}) must track turf plane`
    );
  }
});
