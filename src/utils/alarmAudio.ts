import type { AlarmTone } from '../types/smarttask';

let audioCtx: AudioContext | null = null;
let loopTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNote(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.16
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playAlarmToneOnce(tone: AlarmTone = 'warm_chime') {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (tone === 'gentle_bell') {
    // Crisp melodic bell triad
    playNote(ctx, 659.25, 0.0, 0.35, 'triangle', 0.18);
    playNote(ctx, 783.99, 0.22, 0.35, 'triangle', 0.18);
    playNote(ctx, 1046.5, 0.44, 0.6, 'sine', 0.2);
  } else if (tone === 'soft_pulse') {
    // Rhythmic two-pulse alert
    playNote(ctx, 523.25, 0.0, 0.18, 'sine', 0.18);
    playNote(ctx, 523.25, 0.24, 0.18, 'sine', 0.18);
    playNote(ctx, 659.25, 0.5, 0.32, 'sine', 0.2);
  } else {
    // warm_chime (C major 9 arpeggio)
    playNote(ctx, 523.25, 0.0, 0.35, 'sine', 0.15);
    playNote(ctx, 659.25, 0.16, 0.35, 'sine', 0.15);
    playNote(ctx, 783.99, 0.32, 0.4, 'sine', 0.16);
    playNote(ctx, 987.77, 0.48, 0.6, 'sine', 0.14);
  }
}

export function startAlarmLoop(tone: AlarmTone = 'warm_chime') {
  stopAlarmLoop();
  playAlarmToneOnce(tone);
  loopTimer = window.setInterval(() => {
    playAlarmToneOnce(tone);
  }, 2400);
}

export function stopAlarmLoop() {
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
}

export function unlockAudioOnUserGesture() {
  getAudioContext();
}
