let sharedCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let noiseCache: AudioBuffer | null = null;
let pinkNoiseCache: AudioBuffer | null = null;
let unlockHooked = false;
let onAudioUnlockedCallback: (() => void) | null = null;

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
  const length = Math.floor(ctx.sampleRate * 3.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  noiseCache = buffer;
  return buffer;
}

/**
 * Generates a warm, 4-second seamless pink-noise buffer (Paul Kellet's filter)
 * ideal for realistic crowd ambience and natural rain without harsh hiss or looping seams.
 */
function getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (pinkNoiseCache && pinkNoiseCache.sampleRate === ctx.sampleRate) {
    return pinkNoiseCache;
  }
  const length = Math.floor(ctx.sampleRate * 4.0);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    channel[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  // Crossfade last 0.15s into start for a clickless loop
  const fadeSamples = Math.floor(ctx.sampleRate * 0.15);
  for (let i = 0; i < fadeSamples; i += 1) {
    const t = i / fadeSamples;
    channel[length - fadeSamples + i] =
      channel[length - fadeSamples + i] * (1 - t) + channel[i] * t;
  }
  pinkNoiseCache = buffer;
  return buffer;
}

/**
 * Unlocks Web Audio synchronously inside a direct user gesture (pointerdown / click / keydown).
 */
export function unlockStadiumAudio(): void {
  const graph = ensureGraph();
  if (!graph) return;
  const { ctx } = graph;
  const notifyUnlocked = () => {
    if (onAudioUnlockedCallback) {
      onAudioUnlockedCallback();
    }
  };
  if (ctx.state === "suspended") {
    void ctx.resume().then(notifyUnlocked).catch(() => {});
  } else {
    notifyUnlocked();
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

export function installGlobalAudioUnlock(onUnlocked?: () => void): void {
  if (onUnlocked) {
    onAudioUnlockedCallback = onUnlocked;
  }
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
    osc.frequency.exponentialRampToValueAtTime(
      isBlast ? 1040 : 680,
      now + 0.045
    );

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
      crowd.buffer = getPinkNoiseBuffer(ctx);
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = "bandpass";
      crowdFilter.frequency.setValueAtTime(520, now);
      crowdFilter.frequency.linearRampToValueAtTime(1280, now + 0.28);
      crowdFilter.frequency.linearRampToValueAtTime(760, now + 1.25);
      crowdFilter.Q.setValueAtTime(0.75, now);

      const crowdGain = ctx.createGain();
      crowdGain.gain.setValueAtTime(0.001, now);
      crowdGain.gain.linearRampToValueAtTime(0.55, now + 0.14);
      crowdGain.gain.setValueAtTime(0.46, now + 0.65);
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
    groan.buffer = getPinkNoiseBuffer(ctx);
    const groanFilter = ctx.createBiquadFilter();
    groanFilter.type = "bandpass";
    groanFilter.frequency.setValueAtTime(460, now + 0.04);
    groanFilter.frequency.exponentialRampToValueAtTime(240, now + 0.52);
    groanFilter.Q.setValueAtTime(2.0, now);
    const groanGain = ctx.createGain();
    groanGain.gain.setValueAtTime(0.001, now + 0.04);
    groanGain.gain.linearRampToValueAtTime(0.42, now + 0.14);
    groanGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    groan.connect(groanFilter);
    groanFilter.connect(groanGain);
    groanGain.connect(bus);
    groan.start(now + 0.04);
    groan.stop(now + 0.6);
  });
}

// =========================================================
// Living Stadium Crowd Ambience Bed & Night Rain Shower Audio
// =========================================================

let crowdStarted = false;
let crowdMasterGain: GainNode | null = null;

let rainStarted = false;
let rainMasterGain: GainNode | null = null;

/**
 * Starts or smoothly fades out a layered, breathing night-stadium crowd murmur
 * (deep stand rumble + animated vocal murmur with slow wave LFO).
 */
export function setStadiumAmbience(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (!enabled) {
    if (crowdMasterGain && sharedCtx) {
      try {
        crowdMasterGain.gain.cancelScheduledValues(sharedCtx.currentTime);
        crowdMasterGain.gain.setTargetAtTime(0.0001, sharedCtx.currentTime, 0.12);
      } catch {
        // Ignore fade errors
      }
    }
    return;
  }

  const graph = ensureGraph();
  if (!graph) return;
  const { ctx, bus } = graph;

  const startOrFadeIn = () => {
    try {
      if (!crowdStarted) {
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.24, ctx.currentTime + 0.55);
        master.connect(bus);

        // Layer 1: Warm deep stadium bowl rumble (~260 Hz)
        const lowSrc = ctx.createBufferSource();
        lowSrc.buffer = getPinkNoiseBuffer(ctx);
        lowSrc.loop = true;

        const lowFilter = ctx.createBiquadFilter();
        lowFilter.type = "bandpass";
        lowFilter.frequency.setValueAtTime(260, ctx.currentTime);
        lowFilter.Q.setValueAtTime(0.9, ctx.currentTime);

        const lowGain = ctx.createGain();
        lowGain.gain.setValueAtTime(0.65, ctx.currentTime);

        lowSrc.connect(lowFilter);
        lowFilter.connect(lowGain);
        lowGain.connect(master);

        // Layer 2: Distant vocal crowd murmur (~760 Hz) with slow breathing wave LFO
        const midSrc = ctx.createBufferSource();
        midSrc.buffer = getPinkNoiseBuffer(ctx);
        midSrc.loop = true;

        const midFilter = ctx.createBiquadFilter();
        midFilter.type = "bandpass";
        midFilter.frequency.setValueAtTime(760, ctx.currentTime);
        midFilter.Q.setValueAtTime(1.4, ctx.currentTime);

        const midGain = ctx.createGain();
        midGain.gain.setValueAtTime(0.45, ctx.currentTime);

        const waveLfo = ctx.createOscillator();
        waveLfo.type = "sine";
        waveLfo.frequency.setValueAtTime(0.19, ctx.currentTime);
        const waveFreqGain = ctx.createGain();
        waveFreqGain.gain.setValueAtTime(190, ctx.currentTime);
        waveLfo.connect(waveFreqGain);
        waveFreqGain.connect(midFilter.frequency);

        midSrc.connect(midFilter);
        midFilter.connect(midGain);
        midGain.connect(master);

        lowSrc.start(0);
        midSrc.start(0, 1.7); // Offset start so layers never phase-align
        waveLfo.start(0);

        crowdStarted = true;
        crowdMasterGain = master;
      } else if (crowdMasterGain) {
        crowdMasterGain.gain.cancelScheduledValues(ctx.currentTime);
        crowdMasterGain.gain.setTargetAtTime(0.24, ctx.currentTime, 0.2);
      }
    } catch {
      // Ignore browser autoplay blocks
    }
  };

  if (ctx.state === "running") {
    startOrFadeIn();
  } else {
    void ctx.resume().then(startOrFadeIn).catch(() => {});
  }
}

/**
 * Starts or fades out a gentle Costa Rican night rain shower sound
 * (steady rainfall on roof + soft high-frequency wet turf patter with breeze modulation).
 */
export function setRainAmbience(enabled: boolean): void {
  if (typeof window === "undefined") return;
  if (!enabled) {
    if (rainMasterGain && sharedCtx) {
      try {
        rainMasterGain.gain.cancelScheduledValues(sharedCtx.currentTime);
        rainMasterGain.gain.setTargetAtTime(0.0001, sharedCtx.currentTime, 0.14);
      } catch {
        // Ignore fade errors
      }
    }
    return;
  }

  const graph = ensureGraph();
  if (!graph) return;
  const { ctx, bus } = graph;

  const startOrFadeIn = () => {
    try {
      if (!rainStarted) {
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.45);
        master.connect(bus);

        // Layer 1: Steady rain shower body (1400..3600 Hz bandpass with gentle breeze swell)
        const bodySrc = ctx.createBufferSource();
        bodySrc.buffer = getPinkNoiseBuffer(ctx);
        bodySrc.loop = true;

        const bodyFilter = ctx.createBiquadFilter();
        bodyFilter.type = "bandpass";
        bodyFilter.frequency.setValueAtTime(2100, ctx.currentTime);
        bodyFilter.Q.setValueAtTime(0.55, ctx.currentTime);

        const breezeLfo = ctx.createOscillator();
        breezeLfo.type = "sine";
        breezeLfo.frequency.setValueAtTime(0.14, ctx.currentTime);
        const breezeDepth = ctx.createGain();
        breezeDepth.gain.setValueAtTime(420, ctx.currentTime);
        breezeLfo.connect(breezeDepth);
        breezeDepth.connect(bodyFilter.frequency);

        const bodyGain = ctx.createGain();
        bodyGain.gain.setValueAtTime(0.75, ctx.currentTime);

        bodySrc.connect(bodyFilter);
        bodyFilter.connect(bodyGain);
        bodyGain.connect(master);

        // Layer 2: Crisp light raindrop patter on wet turf & roof (highpass > 3400 Hz)
        const patterSrc = ctx.createBufferSource();
        patterSrc.buffer = getWhiteNoiseBuffer(ctx);
        patterSrc.loop = true;

        const patterFilter = ctx.createBiquadFilter();
        patterFilter.type = "highpass";
        patterFilter.frequency.setValueAtTime(3400, ctx.currentTime);

        const patterShelf = ctx.createBiquadFilter();
        patterShelf.type = "lowpass";
        patterShelf.frequency.setValueAtTime(7600, ctx.currentTime);

        const patterGain = ctx.createGain();
        patterGain.gain.setValueAtTime(0.22, ctx.currentTime);

        patterSrc.connect(patterFilter);
        patterFilter.connect(patterShelf);
        patterShelf.connect(patterGain);
        patterGain.connect(master);

        bodySrc.start(0, 0.6);
        patterSrc.start(0);
        breezeLfo.start(0);

        rainStarted = true;
        rainMasterGain = master;
      } else if (rainMasterGain) {
        rainMasterGain.gain.cancelScheduledValues(ctx.currentTime);
        rainMasterGain.gain.setTargetAtTime(0.18, ctx.currentTime, 0.2);
      }
    } catch {
      // Ignore browser autoplay blocks
    }
  };

  if (ctx.state === "running") {
    startOrFadeIn();
  } else {
    void ctx.resume().then(startOrFadeIn).catch(() => {});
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
