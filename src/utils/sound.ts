export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle' | 'gameover';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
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
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.72), start + durationSec);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.01);
}

/**
 * Subtle synthesized chess sound effects using the Web Audio API.
 */
export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (type) {
    case 'move':
      playTone(ctx, 260, 0.065, 'triangle', 0.11);
      break;
    case 'capture':
      playTone(ctx, 180, 0.09, 'sawtooth', 0.08);
      playTone(ctx, 320, 0.05, 'triangle', 0.09, 0.01);
      break;
    case 'castle':
      playTone(ctx, 240, 0.06, 'triangle', 0.10, 0);
      playTone(ctx, 290, 0.065, 'triangle', 0.10, 0.09);
      break;
    case 'check':
      playTone(ctx, 540, 0.11, 'sine', 0.12, 0);
      playTone(ctx, 720, 0.12, 'sine', 0.09, 0.06);
      break;
    case 'gameover':
      playTone(ctx, 392, 0.18, 'triangle', 0.10, 0);
      playTone(ctx, 494, 0.18, 'triangle', 0.10, 0.10);
      playTone(ctx, 587, 0.30, 'triangle', 0.11, 0.20);
      break;
  }
}
