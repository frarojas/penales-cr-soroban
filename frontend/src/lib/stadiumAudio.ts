let sharedCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let noiseCache: AudioBuffer | null = null;
let unlockHooked = false;

function ensureGraph(): { ctx: AudioContext; bus: GainNode } | null {
  if (typeof window === "undefined") return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
    const compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(18, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(6, sharedCtx.currentTime);
    compressor.attack.setValueAtTime(0.004, sharedCtx.currentTime);
    compressor.release.setValueAtTime(0.18, sharedCtx.currentTime);

    masterBus = sharedCtx.createGain();
    masterBus.gain.setValueAtTime(0.92, sharedCtx.currentTime);
    masterBus.connect(compressor);
    compressor.connect(sharedCtx.destination);
  }

  return sharedCtx && masterBus ? { ctx: sharedCtx, bus: masterBus } : null;
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseCache && noiseCache.sampleRate === ctx.sampleRate) {
    return noiseCache;
  }
  const length = Math.floor(ctx.sampleRate * 1.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  noiseCache = buffer;
  return buffer;
}

/**
 * Unlocks Web Audio synchronously inside a direct user gesture (pointerdown / click / keydown).
 */
export function unlockStadiumAudio(): void {
  const graph = ensureGraph();
  if (!graph) return;
  const { ctx } = graph;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  try {
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore if browser rejects early unlock
  }
}

export function installGlobalAudioUnlock(): void {
  if (unlockHooked || typeof window === "undefined") return;
  unlockHooked = true;
  const handler = () => {
    unlockStadiumAudio();
  };
  window.addEventListener("pointerdown", handler, { passive: true });
  window.addEventListener("keydown", handler, { passive: true });
  window.addEventListener("click", handler, { passive: true });
}

function withRunningAudio(
  muted: boolean,
  schedule: (ctx: AudioContext, bus: GainNode, now: number) => void
): void {
  if (muted) return;
  const graph = ensureGraph();
  if (!graph) return;
  const { ctx, bus } = graph;

  const fire = () => {
    try {
      schedule(ctx, bus, ctx.currentTime + 0.005);
    } catch {
      // Never break gameplay on audio errors
    }
  };

  if (ctx.state === "running") {
    fire();
  } else {
    void ctx.resume().then(fire).catch(() => {});
  }
}

export function playWhistleSound(muted: boolean): void {
  withRunningAudio(muted, (ctx, bus, now) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.025);
    gain.gain.setValueAtTime(0.34, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    gain.connect(bus);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.setValueAtTime(2720, now);
    oscB.frequency.setValueAtTime(2915, now);

    lfo.frequency.setValueAtTime(38, now);
    lfoGain.gain.setValueAtTime(110, now);
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    oscA.connect(gain);
    oscB.connect(gain);

    oscA.start(now);
    oscB.start(now);
    lfo.start(now);
    oscA.stop(now + 0.45);
    oscB.stop(now + 0.45);
    lfo.stop(now + 0.45);
  });
}

export function playAimTickSound(muted: boolean, isBlast: boolean): void {
  withRunningAudio(muted, (ctx, bus, now) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = isBlast ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(isBlast ? 760 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(isBlast ? 1040 : 680, now + 0.045);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, now);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.06);
  });
}

export function playKickStrikeSound(muted: boolean, isBlast: boolean): void {
  withRunningAudio(muted, (ctx, bus, now) => {
    // Punchy leather ball thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(isBlast ? 215 : 165, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.17);

    thumpGain.gain.setValueAtTime(isBlast ? 0.82 : 0.62, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    thump.connect(thumpGain);
    thumpGain.connect(bus);
    thump.start(now);
    thump.stop(now + 0.2);

    // Boot-on-leather crack transient
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(isBlast ? 1350 : 980, now);
    filter.Q.setValueAtTime(1.2, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isBlast ? 0.56 : 0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(bus);
    noise.start(now);
    noise.stop(now + 0.08);
  });
}

export function playShotOutcomeSound(
  muted: boolean,
  outcome: 0 | 1 | 2
): void {
  withRunningAudio(muted, (ctx, bus, now) => {
    if (outcome === 0) {
      // 1. Crisp net ripple swish
      const swish = ctx.createBufferSource();
      swish.buffer = getWhiteNoiseBuffer(ctx);
      const swishFilter = ctx.createBiquadFilter();
      swishFilter.type = "bandpass";
      swishFilter.frequency.setValueAtTime(2100, now);
      swishFilter.frequency.exponentialRampToValueAtTime(650, now + 0.22);
      const swishGain = ctx.createGain();
      swishGain.gain.setValueAtTime(0.32, now);
      swishGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      swish.connect(swishFilter);
      swishFilter.connect(swishGain);
      swishGain.connect(bus);
      swish.start(now);
      swish.stop(now + 0.25);

      // 2. Stadium crowd roar swell
      const crowd = ctx.createBufferSource();
      crowd.buffer = getWhiteNoiseBuffer(ctx);
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = "bandpass";
      crowdFilter.frequency.setValueAtTime(520, now);
      crowdFilter.frequency.linearRampToValueAtTime(1280, now + 0.28);
      crowdFilter.frequency.linearRampToValueAtTime(760, now + 1.25);
      crowdFilter.Q.setValueAtTime(0.85, now);

      const crowdGain = ctx.createGain();
      crowdGain.gain.setValueAtTime(0.001, now);
      crowdGain.gain.linearRampToValueAtTime(0.42, now + 0.14);
      crowdGain.gain.setValueAtTime(0.36, now + 0.65);
      crowdGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

      crowd.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(bus);
      crowd.start(now);
      crowd.stop(now + 1.38);

      // 3. Stadium goal fanfare horn arpeggio (C5 - E5 - G5 - C6)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const hornFilter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const t = now + idx * 0.07;

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        hornFilter.type = "lowpass";
        hornFilter.frequency.setValueAtTime(2400, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

        osc.connect(hornFilter);
        hornFilter.connect(gain);
        gain.connect(bus);
        osc.start(t);
        osc.stop(t + 0.44);
      });
      return;
    }

    if (outcome === 2) {
      // Loud metallic crossbar clang + crowd gasp
      [525, 792, 1230, 1685].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.44 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(gain);
        gain.connect(bus);
        osc.start(now);
        osc.stop(now + 0.65);
      });
      return;
    }

    // Goalkeeper padded glove parry + low crowd "oooh!"
    const glove = ctx.createOscillator();
    const gloveGain = ctx.createGain();
    glove.type = "triangle";
    glove.frequency.setValueAtTime(145, now);
    glove.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    gloveGain.gain.setValueAtTime(0.65, now);
    gloveGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    glove.connect(gloveGain);
    gloveGain.connect(bus);
    glove.start(now);
    glove.stop(now + 0.19);

    const groan = ctx.createBufferSource();
    groan.buffer = getWhiteNoiseBuffer(ctx);
    const groanFilter = ctx.createBiquadFilter();
    groanFilter.type = "bandpass";
    groanFilter.frequency.setValueAtTime(460, now + 0.04);
    groanFilter.frequency.exponentialRampToValueAtTime(240, now + 0.52);
    groanFilter.Q.setValueAtTime(2.2, now);
    const groanGain = ctx.createGain();
    groanGain.gain.setValueAtTime(0.001, now + 0.04);
    groanGain.gain.linearRampToValueAtTime(0.32, now + 0.14);
    groanGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    groan.connect(groanFilter);
    groanFilter.connect(groanGain);
    groanGain.connect(bus);
    groan.start(now + 0.04);
    groan.stop(now + 0.6);
  });
}

// =========================================================
// Subtle Stadium Crowd Ambience Bed & Mobile Haptics
// =========================================================

let ambienceNode: AudioBufferSourceNode | null = null;
let ambienceGain: GainNode | null = null;

/**
 * Gently starts or stops a low-volume, warm night-stadium crowd hum
 * whenever sound is enabled.
 */
export function setStadiumAmbience(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (!enabled) {
    if (ambienceGain && sharedCtx) {
      try {
        ambienceGain.gain.setTargetAtTime(0.0001, sharedCtx.currentTime, 0.12);
      } catch {
        // Ignore fade errors
      }
    }
    return;
  }

  const graph = ensureGraph();
  if (!graph) return;
  const { ctx, bus } = graph;

  const startLoop = () => {
    try {
      if (!ambienceNode) {
        const src = ctx.createBufferSource();
        src.buffer = getWhiteNoiseBuffer(ctx);
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(340, ctx.currentTime);
        filter.Q.setValueAtTime(1.1, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 0.6);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(bus);
        src.start();

        ambienceNode = src;
        ambienceGain = gain;
      } else if (ambienceGain) {
        ambienceGain.gain.setTargetAtTime(0.045, ctx.currentTime, 0.25);
      }
    } catch {
      // Ignore browser autoplay blocks
    }
  };

  if (ctx.state === "running") {
    startLoop();
  } else {
    void ctx.resume().then(startLoop).catch(() => {});
  }
}

/**
 * Tactile mobile vibration feedback (`navigator.vibrate`) synchronized with shots & impacts.
 */
export function triggerHaptic(
  kind: "kick" | "goal" | "saved" | "post"
): void {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.vibrate !== "function"
  ) {
    return;
  }
  try {
    if (kind === "kick") navigator.vibrate(18);
    else if (kind === "goal") navigator.vibrate([28, 45, 55]);
    else if (kind === "post") navigator.vibrate([40, 25, 40, 25, 25]);
    else navigator.vibrate(32);
  } catch {
    // Ignore unsupported platforms
  }
}
