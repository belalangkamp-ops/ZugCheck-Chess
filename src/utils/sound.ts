export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle' | 'gameover';

let audioCtx: AudioContext | null = null;
let noiseBufferCache: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function getWoodNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  const length = Math.max(1, Math.ceil(ctx.sampleRate * 0.022));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const envelope = Math.exp(-i / (length * 0.22));
    data[i] = (Math.random() * 2 - 1) * envelope;
  }
  noiseBufferCache = buffer;
  return buffer;
}

/**
 * Synthesizes an organic wooden chess-piece knock ("Tock") using a short
 * band-passed wood impact transient + fast-decaying hollow body resonance.
 */
function playWoodTock(
  ctx: AudioContext,
  options: {
    startDelay?: number;
    bodyStartHz?: number;
    bodyEndHz?: number;
    bodyDurationSec?: number;
    bodyGain?: number;
    clickFreqHz?: number;
    clickGain?: number;
  } = {}
): void {
  const {
    startDelay = 0,
    bodyStartHz = 415,
    bodyEndHz = 165,
    bodyDurationSec = 0.052,
    bodyGain = 0.26,
    clickFreqHz = 1280,
    clickGain = 0.22,
  } = options;

  const start = ctx.currentTime + startDelay;

  // 1. Crisp wooden contact tap ("t-")
  const noise = ctx.createBufferSource();
  noise.buffer = getWoodNoiseBuffer(ctx);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(clickFreqHz, start);
  bandpass.Q.setValueAtTime(2.6, start);

  const clickGainNode = ctx.createGain();
  clickGainNode.gain.setValueAtTime(clickGain, start);
  clickGainNode.gain.exponentialRampToValueAtTime(0.0001, start + 0.018);

  noise.connect(bandpass);
  bandpass.connect(clickGainNode);
  clickGainNode.connect(ctx.destination);
  noise.start(start);
  noise.stop(start + 0.022);

  // 2. Primary wooden body thump ("-ock")
  const bodyOsc = ctx.createOscillator();
  const bodyGainNode = ctx.createGain();
  bodyOsc.type = 'sine';
  bodyOsc.frequency.setValueAtTime(bodyStartHz, start);
  bodyOsc.frequency.exponentialRampToValueAtTime(bodyEndHz, start + bodyDurationSec);

  bodyGainNode.gain.setValueAtTime(0.0001, start);
  bodyGainNode.gain.linearRampToValueAtTime(bodyGain, start + 0.0025);
  bodyGainNode.gain.exponentialRampToValueAtTime(0.0001, start + bodyDurationSec);

  bodyOsc.connect(bodyGainNode);
  bodyGainNode.connect(ctx.destination);
  bodyOsc.start(start);
  bodyOsc.stop(start + bodyDurationSec + 0.01);

  // 3. Subtle upper wood shell overtone
  const overtoneOsc = ctx.createOscillator();
  const overtoneGain = ctx.createGain();
  overtoneOsc.type = 'sine';
  overtoneOsc.frequency.setValueAtTime(bodyStartHz * 2.05, start);
  overtoneOsc.frequency.exponentialRampToValueAtTime(
    bodyEndHz * 2.1,
    start + 0.024
  );

  overtoneGain.gain.setValueAtTime(0.0001, start);
  overtoneGain.gain.linearRampToValueAtTime(bodyGain * 0.34, start + 0.002);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.026);

  overtoneOsc.connect(overtoneGain);
  overtoneGain.connect(ctx.destination);
  overtoneOsc.start(start);
  overtoneOsc.stop(start + 0.032);
}

function playSoftTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  startDelay = 0
): void {
  const start = ctx.currentTime + startDelay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.01);
}

/**
 * Classifies a chess move into the matching wooden sound effect.
 */
export function getChessMoveSoundType(move: {
  san?: string;
  flags?: string;
  captured?: unknown;
}): ChessSoundType {
  if (move.san && (move.san.includes('+') || move.san.includes('#'))) {
    return 'check';
  }
  if (
    (move.flags && (move.flags.includes('k') || move.flags.includes('q'))) ||
    move.san === 'O-O' ||
    move.san === 'O-O-O' ||
    move.san === 'O-O+' ||
    move.san === 'O-O-O+'
  ) {
    return 'castle';
  }
  if (
    Boolean(move.captured) ||
    (move.flags && (move.flags.includes('c') || move.flags.includes('e'))) ||
    (move.san && move.san.includes('x'))
  ) {
    return 'capture';
  }
  return 'move';
}

/**
 * Wooden "Tock" chess sound effects using the Web Audio API.
 */
export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (type) {
    case 'move':
      playWoodTock(ctx);
      break;
    case 'capture':
      playWoodTock(ctx, {
        bodyStartHz: 485,
        bodyEndHz: 142,
        bodyDurationSec: 0.062,
        bodyGain: 0.31,
        clickFreqHz: 1580,
        clickGain: 0.30,
      });
      playWoodTock(ctx, {
        startDelay: 0.032,
        bodyStartHz: 330,
        bodyEndHz: 140,
        bodyDurationSec: 0.034,
        bodyGain: 0.12,
        clickFreqHz: 1050,
        clickGain: 0.11,
      });
      break;
    case 'castle':
      playWoodTock(ctx, {
        startDelay: 0,
        bodyStartHz: 395,
        bodyEndHz: 160,
        bodyGain: 0.24,
      });
      playWoodTock(ctx, {
        startDelay: 0.09,
        bodyStartHz: 445,
        bodyEndHz: 178,
        bodyGain: 0.25,
      });
      break;
    case 'check':
      playWoodTock(ctx, {
        bodyStartHz: 455,
        bodyEndHz: 172,
        bodyGain: 0.27,
        clickFreqHz: 1460,
      });
      playSoftTone(ctx, 640, 0.09, 'sine', 0.065, 0.012);
      playSoftTone(ctx, 880, 0.10, 'sine', 0.045, 0.04);
      break;
    case 'gameover':
      playSoftTone(ctx, 392, 0.18, 'triangle', 0.08, 0.08);
      playSoftTone(ctx, 494, 0.18, 'triangle', 0.08, 0.17);
      playSoftTone(ctx, 587, 0.30, 'triangle', 0.09, 0.26);
      break;
  }
}
