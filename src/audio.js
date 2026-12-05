// Synthesized sound effects (WebAudio, nothing loaded from disk). GPL-3.0-or-later.

let ac = null;
let master = null;
let noiseBuf = null;
const lastPlayed = {};

export const audio = {
  enabled: true,
  volume: 0.5,
  unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = this.volume;
      master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  },
  setVolume(v) {
    this.volume = v;
    if (master) master.gain.value = v;
  },
  play(name, pitch = 1) {
    if (!this.enabled || !ac || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (lastPlayed[name] && now - lastPlayed[name] < 0.03) return;
    lastPlayed[name] = now;
    const p = PRESETS[name];
    if (p) p(now, pitch);
  },
};

function tone(t, f0, f1, dur, type = 'square', vol = 0.15) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(t, dur, vol = 0.2, freq = 1200) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(80, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

const PRESETS = {
  blip: (t, p) => tone(t, 660 * p, 660 * p, 0.05, 'square', 0.08),
  select: (t) => { tone(t, 520, 520, 0.06, 'square', 0.1); tone(t + 0.06, 780, 780, 0.08, 'square', 0.1); },
  back: (t) => tone(t, 400, 200, 0.1, 'square', 0.1),
  shoot: (t, p) => tone(t, 900 * p, 220 * p, 0.09, 'square', 0.08),
  laser: (t, p) => tone(t, 1400 * p, 600 * p, 0.12, 'sawtooth', 0.06),
  hit: (t, p) => { tone(t, 300 * p, 90 * p, 0.12, 'square', 0.12); noise(t, 0.08, 0.12, 2000); },
  boom: (t) => { noise(t, 0.45, 0.3, 900); tone(t, 120, 40, 0.4, 'triangle', 0.25); },
  smallboom: (t) => noise(t, 0.18, 0.18, 1600),
  pick: (t, p) => { tone(t, 700 * p, 700 * p, 0.05, 'square', 0.09); tone(t + 0.05, 1050 * p, 1050 * p, 0.07, 'square', 0.09); },
  coin: (t) => { tone(t, 988, 988, 0.06, 'square', 0.1); tone(t + 0.06, 1319, 1319, 0.16, 'square', 0.1); },
  jump: (t) => tone(t, 300, 700, 0.14, 'square', 0.08),
  hop: (t) => tone(t, 500, 800, 0.06, 'square', 0.06),
  die: (t) => { tone(t, 600, 60, 0.6, 'sawtooth', 0.14); noise(t, 0.3, 0.12, 1000); },
  power: (t) => { for (let i = 0; i < 4; i++) tone(t + i * 0.05, 400 + i * 200, 400 + i * 200, 0.06, 'square', 0.08); },
  win: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.1, f, f, 0.18, 'square', 0.1)); },
  lose: (t) => { [392, 330, 262, 196].forEach((f, i) => tone(t + i * 0.14, f, f, 0.22, 'triangle', 0.14)); },
  bounce: (t, p) => tone(t, 440 * p, 440 * p, 0.04, 'square', 0.08),
  engine: (t, p) => tone(t, 60 * p, 70 * p, 0.08, 'sawtooth', 0.03),
  tick: (t) => tone(t, 1800, 1800, 0.02, 'square', 0.04),
  splash: (t) => noise(t, 0.35, 0.2, 2400),
  warn: (t) => { tone(t, 880, 880, 0.08, 'square', 0.08); tone(t + 0.12, 880, 880, 0.08, 'square', 0.08); },
};
