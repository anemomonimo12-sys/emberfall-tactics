// Emberfall Tactics — tiny synthesized sound effects (WebAudio, no audio files).
// Every cue is a short oscillator blip; the game is fully playable muted.

let ctx = null;
let enabled = true;

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle'),
  move: () => tone(300, 0.12, 'sine', 0.07, 420),
  swing: () => tone(900, 0.14, 'sawtooth', 0.05, 240),
  shoot: () => tone(1200, 0.16, 'square', 0.045, 500),
  hit: () => { tone(160, 0.18, 'square', 0.14, 70); tone(90, 0.22, 'sine', 0.16, 55); },
  crit: () => { tone(1400, 0.1, 'square', 0.1); tone(180, 0.25, 'square', 0.16, 60, 0.06); },
  miss: () => tone(500, 0.18, 'sine', 0.08, 900),
  heal: () => { tone(523, 0.16, 'sine', 0.1); tone(784, 0.22, 'sine', 0.1, null, 0.1); },
  nova: () => tone(220, 0.45, 'sawtooth', 0.14, 40),
  death: () => tone(320, 0.4, 'triangle', 0.12, 60),
  turn: () => { tone(440, 0.12, 'triangle', 0.1); tone(587, 0.16, 'triangle', 0.1, null, 0.1); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'triangle', 0.12, null, i * 0.16)),
};

export function toggleSound() {
  enabled = !enabled;
  return enabled;
}
