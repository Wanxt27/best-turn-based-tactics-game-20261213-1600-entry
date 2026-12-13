// BARISAN REMBULAN — procedural WebAudio: gamelan-flavoured plucks,
// soft gongs for turn changes, thuds and whooshes for combat. No files.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// Pelog-ish scale degrees for the plucked metallophone voice.
const SCALE = [0, 1, 3, 7, 8, 12, 13, 15];
function pluck(step, when = 0, gain = 0.12, base = 392) {
  const ac = ensure(); if (!ac || muted) return;
  const t = ac.currentTime + when;
  const freq = base * Math.pow(2, SCALE[step % SCALE.length] / 12);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + 0.6);
  const shimmer = ac.createOscillator();
  const sg = ac.createGain();
  shimmer.type = 'sine';
  shimmer.frequency.value = freq * 2.76;
  sg.gain.setValueAtTime(gain * 0.25, t);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  shimmer.connect(sg).connect(ac.destination);
  shimmer.start(t); shimmer.stop(t + 0.3);
}

function noiseBurst(duration, filterFreq, gain = 0.15, type = 'lowpass') {
  const ac = ensure(); if (!ac || muted) return;
  const t = ac.currentTime;
  const buffer = ac.createBuffer(1, ac.sampleRate * duration, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = type; filter.frequency.value = filterFreq;
  const g = ac.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t);
}

function gong(deep = false) {
  const ac = ensure(); if (!ac || muted) return;
  const t = ac.currentTime;
  for (const mult of [1, 1.48, 2.09, 2.94]) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = (deep ? 98 : 147) * mult;
    g.gain.setValueAtTime(0.09 / mult, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    osc.connect(g).connect(ac.destination);
    osc.start(t); osc.stop(t + 1.7);
  }
}

export const sfx = {
  select() { pluck(4, 0, 0.07); },
  move() { pluck(2, 0, 0.05); pluck(3, 0.09, 0.05); },
  confirm() { pluck(5, 0, 0.09); pluck(7, 0.08, 0.09); },
  cancel() { pluck(1, 0, 0.06); },
  swing() { noiseBurst(0.16, 2400, 0.1, 'bandpass'); },
  hit() { noiseBurst(0.2, 500, 0.2); pluck(0, 0, 0.08, 196); },
  crit() { noiseBurst(0.28, 900, 0.24); pluck(7, 0, 0.12, 523); pluck(5, 0.07, 0.1, 523); },
  miss() { noiseBurst(0.22, 3200, 0.07, 'highpass'); },
  heal() { pluck(3, 0, 0.08, 523); pluck(5, 0.1, 0.08, 523); pluck(6, 0.2, 0.09, 523); },
  fire() { noiseBurst(0.45, 800, 0.18); },
  fall() { pluck(2, 0, 0.1, 262); pluck(0, 0.16, 0.11, 196); },
  turnStart() { gong(false); },
  enemyTurn() { gong(true); },
  victory() { [0, 2, 4, 5, 7].forEach((s, i) => pluck(s, i * 0.14, 0.12, 440)); gong(false); },
  defeat() { [4, 3, 1, 0].forEach((s, i) => pluck(s, i * 0.2, 0.1, 330)); gong(true); },
};
