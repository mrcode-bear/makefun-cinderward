// Cinderward sound: every noise is synthesized in the browser, so the
// game ships no audio files and asks the network for nothing. A soft
// wind-and-ember bed under short, readable cues for each deed.

let ctx = null;
let master = null;
let muted = false;
let bedStarted = false;

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export const isMuted = () => muted;

function ensure() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone({ freq = 440, to = null, type = "sine", dur = 0.18, gain = 0.2, delay = 0 }) {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise({ dur = 0.2, gain = 0.15, freq = 1200, q = 0.8, delay = 0, sweepTo = null }) {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, t);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

// The pass at dusk: filtered wind, and now and then a distant ember pop.
export function startBed() {
  if (bedStarted || !ensure()) return;
  bedStarted = true;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start();
  lfo.start();
}

export const sfx = {
  select() { tone({ freq: 660, to: 880, type: "triangle", dur: 0.09, gain: 0.08 }); },
  step() { noise({ dur: 0.07, gain: 0.05, freq: 500, q: 1.4 }); },
  confirm() { tone({ freq: 523, type: "triangle", dur: 0.1, gain: 0.1 }); tone({ freq: 784, type: "triangle", dur: 0.14, gain: 0.1, delay: 0.07 }); },
  cancel() { tone({ freq: 392, to: 262, type: "triangle", dur: 0.12, gain: 0.08 }); },
  sword() { noise({ dur: 0.16, gain: 0.16, freq: 2600, q: 2.2, sweepTo: 700 }); tone({ freq: 190, to: 90, type: "square", dur: 0.12, gain: 0.05 }); },
  bow() { noise({ dur: 0.12, gain: 0.1, freq: 1800, q: 3, sweepTo: 3200 }); tone({ freq: 240, to: 480, type: "sawtooth", dur: 0.08, gain: 0.03 }); },
  magic() { tone({ freq: 880, to: 1760, type: "sine", dur: 0.28, gain: 0.09 }); tone({ freq: 1320, to: 660, type: "triangle", dur: 0.3, gain: 0.06, delay: 0.05 }); },
  nova() { noise({ dur: 0.5, gain: 0.24, freq: 300, q: 0.6, sweepTo: 90 }); tone({ freq: 120, to: 45, type: "sine", dur: 0.5, gain: 0.22 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone({ freq: f, type: "sine", dur: 0.32, gain: 0.07, delay: i * 0.09 })); },
  hurt() { tone({ freq: 220, to: 130, type: "square", dur: 0.14, gain: 0.07 }); },
  miss() { noise({ dur: 0.14, gain: 0.07, freq: 3200, q: 2.5, sweepTo: 1400 }); },
  death() { tone({ freq: 330, to: 55, type: "sawtooth", dur: 0.55, gain: 0.09 }); noise({ dur: 0.4, gain: 0.08, freq: 600, sweepTo: 150 }); },
  horn() { tone({ freq: 196, type: "sawtooth", dur: 0.5, gain: 0.07 }); tone({ freq: 294, type: "sawtooth", dur: 0.5, gain: 0.05, delay: 0.02 }); },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, type: "triangle", dur: 0.5, gain: 0.1, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: "triangle", dur: 0.6, gain: 0.1, delay: i * 0.18 })); },
};
