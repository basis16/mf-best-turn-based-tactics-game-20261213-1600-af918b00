// Lanternfall Wardens — procedural WebAudio sound: soft chimes for the keepers,
// crackle for the storm. No audio files, created on first user gesture.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!context) {
    try { context = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, duration, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'sine', 0.04),
  move: () => tone(330, 0.12, 'triangle', 0.05, 440),
  swing: () => tone(520, 0.14, 'sawtooth', 0.03, 180),
  hit: () => { tone(160, 0.16, 'square', 0.06, 90); tone(880, 0.08, 'sine', 0.03); },
  crit: () => { tone(1180, 0.2, 'sine', 0.07, 1560); tone(160, 0.2, 'square', 0.07, 80); },
  miss: () => tone(700, 0.16, 'sine', 0.04, 980),
  heal: () => { tone(523, 0.18, 'sine', 0.05); tone(784, 0.22, 'sine', 0.05, null, 0.1); },
  shield: () => tone(392, 0.25, 'triangle', 0.06, 587),
  stun: () => tone(1400, 0.18, 'square', 0.03, 300),
  burn: () => tone(240, 0.3, 'sawtooth', 0.035, 90),
  death: () => tone(440, 0.45, 'triangle', 0.06, 110),
  turn: () => tone(587, 0.1, 'sine', 0.035),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'sine', 0.06, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.06, null, i * 0.16)),
};
