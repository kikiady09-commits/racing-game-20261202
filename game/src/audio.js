// Tiny WebAudio sound: an engine hum that follows the player's speed, countdown
// beeps and a finish jingle. All synthesized, no audio files. Silent until the
// first user gesture creates the AudioContext; M mutes.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(value) {
  muted = value;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

export function isMuted() {
  return muted;
}

/** Call every frame while racing: the hum follows speed (0..1). */
export function engineSound(speedRatio, racing) {
  if (!ctx || muted || !engineGain) return;
  const target = racing ? 0.015 + speedRatio * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, ctx.currentTime, 0.08);
}

function beep(freq, at, dur) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
  gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + at);
  osc.stop(ctx.currentTime + at + dur + 0.05);
}

export function countdownBeeps(light) {
  ensure();
  beep(light >= 3 ? 880 : 440, 0, 0.16);
}

export function finishJingle() {
  ensure();
  [523, 659, 784, 1046].forEach((f, i) => beep(f, i * 0.14, 0.22));
}
