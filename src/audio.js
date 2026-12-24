// Synthesized sound effects, menu music and per-game music (src/music.js) (WebAudio, nothing loaded from disk). GPL-3.0-or-later.

import { gameTrack } from './music.js';

let ac = null;
let master = null;
let noiseBuf = null;
const lastPlayed = {};
let musicBus = null;
// Music sits this much louder than each track's own level (players found it too quiet next to the
// sound effects); a compressor on the output keeps the sum from clipping.
const MUSIC_BOOST = 1.8;

export const audio = {
  enabled: true,
  volume: 0.5,
  unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = this.volume * this.duckLevel;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      master.connect(comp);
      comp.connect(ac.destination);
      musicBus = ac.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  },
  setVolume(v) {
    this.volume = v;
    if (master) master.gain.value = v * this.duckLevel;
  },
  // Plays everything at a fraction of the volume (the screensaver uses half) without touching the setting.
  duckLevel: 1,
  duck(f) {
    this.duckLevel = f;
    if (!master) return;
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(this.volume * f, now + 0.3);
  },
  // Menu music: call every frame with the track that should play ('title', 'menu') or null.
  // Tracks are original loops, written below as note strings and played on the synth.
  musicOn: true,
  get playing() { return mus.name; },
  get running() { return !!ac && ac.state === 'running'; },
  // rate: tempo factor (a game can quicken its tune as it gets harder, see Game.musicRate)
  music(name, rate = 1) {
    if (!ac || ac.state !== 'running') return;
    const want = this.musicOn ? name : null; // music has its own switch; `enabled` is the sound effects
    const now = ac.currentTime;
    if (want !== mus.name) {
      mus.name = want;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setValueAtTime(musicBus.gain.value, now);
      musicBus.gain.linearRampToValueAtTime(0, now + 0.4);
      if (want && !trackOf(want)) mus.name = null;
      else if (want) { mus.track = trackOf(want); mus.step = 0; mus.next = now + 0.45; mus.fadeIn = mus.next; }
    }
    if (!mus.name) return;
    if (mus.fadeIn) {
      musicBus.gain.setValueAtTime(0, mus.fadeIn);
      musicBus.gain.linearRampToValueAtTime((mus.track.gain ?? 0.32) * MUSIC_BOOST, mus.fadeIn + 0.6);
      mus.fadeIn = 0;
    }
    if (mus.next < now - 0.5) mus.next = now + 0.05; // came back from a hidden tab: don't catch up
    const T = mus.track, dt = 60 / (T.bpm * (rate || 1)) / 4;
    while (mus.next < now + 0.2) {
      playStep(T, mus.step, mus.next, dt);
      mus.step = (mus.step + 1) % T.len;
      mus.next += dt;
    }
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

function tone(t, f0, f1, dur, type = 'square', vol = 0.15, out = null) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out || master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(t, dur, vol = 0.2, freq = 1200, out = null) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(80, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(out || master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

const PRESETS = {
  // a squishy pop: a round blip that slides up, with a small bright tail
  pop: (t, p) => { tone(t, 210 * p, 620 * p, 0.09, 'sine', 0.24); tone(t + 0.05, 780 * p, 860 * p, 0.05, 'triangle', 0.08); },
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
  // a lost life/bucket comes back: a quick climb and a bright double ping
  extra: (t) => { [587, 740, 880].forEach((f, i) => tone(t + i * 0.06, f, f, 0.07, 'square', 0.09)); tone(t + 0.2, 1175, 1175, 0.08, 'square', 0.1); tone(t + 0.3, 1760, 1760, 0.2, 'triangle', 0.1); },
  warn: (t) => { tone(t, 880, 880, 0.08, 'square', 0.08); tone(t + 0.12, 880, 880, 0.08, 'square', 0.08); },
};

// ---------- menu music ----------
// Each track is a loop of 16th-note steps. A part is a string of tokens, one per step: a note
// (C4, F#5...) starts a note, '.' is silence (notes are short, chip-style). Drums: k kick, s snare,
// h hat, '.' nothing. All melodies here are original.
const mus = { name: null, track: null, step: 0, next: 0, fadeIn: 0 };
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); return m ? 440 * 2 ** ((NOTE[m[1]] + 12 * (+m[2] + 1) - 69) / 12) : 0; };
const part = (str) => str.trim().split(/\s+/).map((x) => (x === '.' ? 0 : x.length === 1 ? x : freq(x)));
function track(bpm, parts) {
  const P = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, part(v)]));
  return { bpm, ...P, len: Math.max(...Object.values(P).map((x) => x.length)) };
}
function playStep(T, i, t, dt) {
  const at = (arr) => (arr ? arr[i % arr.length] : 0);
  const lead = at(T.lead), bass = at(T.bass), arp = at(T.arp), dr = at(T.drums);
  if (lead) tone(t, lead, lead, dt * (T.leadLen || 1.7), T.leadWave || 'square', T.leadWave === 'sawtooth' ? 0.05 : 0.07, musicBus);
  if (arp) tone(t, arp, arp, dt * 0.9, 'triangle', 0.08, musicBus);
  if (bass) tone(t, bass, bass, dt * (T.drone ? 15 : 1.6), 'triangle', 0.2, musicBus);
  if (dr === 'k') tone(t, 150, 45, 0.12, 'sine', 0.35, musicBus);
  if (dr === 's') noise(t, 0.1, 0.12, 3000, musicBus);
  if (dr === 'h') noise(t, 0.03, 0.05, 8000, musicBus);
  if (dr === 't') tone(t, 220, 110, 0.12, 'triangle', 0.2, musicBus);
}
// 'title', 'menu' or 'game:<id>' (composed on first use)
function trackOf(name) {
  if (!TRACKS[name] && name.startsWith('game:')) TRACKS[name] = gameTrack(name.slice(5));
  return TRACKS[name];
}
const bar = (...notes) => notes.join(' ');
const TRACKS = {
  // Title and join screens: bright and quick, A minor, Am F C G.
  title: track(132, {
    lead: bar(
      'A4 . C5 E5 . A5 . G5 E5 . C5 . D5 E5 . .',
      'F5 . E5 C5 . A4 . C5 F5 . E5 . C5 A4 . .',
      'G4 . C5 E5 . G5 . E5 D5 . C5 . E5 G5 . .',
      'B4 . D5 G5 . F5 . D5 B4 . G4 . A4 B4 . .',
      'A4 . C5 E5 . A5 . B5 C6 . B5 . A5 E5 . .',
      'F5 . A5 C6 . A5 . F5 E5 . C5 . A4 C5 . .',
      'E5 . G5 C6 . G5 . E5 D5 . E5 . G5 D5 . .',
      'E5 . . . D5 . . . B4 . . . G#4 . . .'),
    bass: bar(
      'A2 . A3 . A2 . A3 . A2 . A3 . A2 . G2 .',
      'F2 . F3 . F2 . F3 . F2 . F3 . F2 . E2 .',
      'C3 . C4 . C3 . C4 . C3 . C4 . C3 . B2 .',
      'G2 . G3 . G2 . G3 . G2 . G3 . G2 . G#2 .',
      'A2 . A3 . A2 . A3 . A2 . A3 . A2 . G2 .',
      'F2 . F3 . F2 . F3 . F2 . F3 . F2 . E2 .',
      'C3 . C4 . C3 . C4 . G2 . G3 . G2 . G3 .',
      'E2 . E3 . E2 . E3 . E2 . E3 . E2 . E2 .'),
    drums: 'k . h . s . h . k . h k s . h h',
  }),
  // Fuse Catch: a cheeky villain's caper, E minor, oom-pah bass under a sneaking staccato line, the
  // second half climbing like a fuse burning down. Em Em Am B7 | Em C Am-B7 Em. Played faster each wave.
  'game:fuse-catch': track(150, {
    lead: bar(
      'E5 . B4 . E5 . F#5 G5 . . F#5 . E5 . D#5 .',
      'E5 . . . B4 . . . G4 . A4 . B4 . . .',
      'C5 . A4 . C5 . D5 E5 . . D5 . C5 . B4 .',
      'A4 . . . F#4 . A4 . B4 . . . D#5 . . .',
      'E5 . G5 . B5 . A5 G5 . F#5 . G5 E5 . . .',
      'C6 . B5 . G5 . E5 . G5 . B5 . C6 . . .',
      'A5 . G5 . F#5 . E5 . D#5 . E5 . F#5 . B4 .',
      'E5 . . . B4 . . . E4 . . . . . . .'),
    bass: bar(
      'E2 . B2 . E2 . B2 . E2 . B2 . E2 . G2 .',
      'E2 . B2 . E2 . B2 . E2 . B2 . E2 . F#2 .',
      'A2 . E3 . A2 . E3 . A2 . E3 . A2 . G2 .',
      'B2 . F#3 . B2 . F#3 . B2 . A2 . F#2 . D#2 .',
      'E2 . B2 . E2 . B2 . E2 . B2 . E2 . B2 .',
      'C3 . G3 . C3 . G3 . C3 . G3 . C3 . E3 .',
      'A2 . E3 . A2 . E3 . B2 . F#3 . B2 . F#3 .',
      'E2 . B2 . E2 . B2 . E2 . . . B1 . . .'),
    // a ticking fuse on the off-beats
    arp: bar('. . . B5 . . . B5 . . . B5 . . . B5'),
    drums: 'k . h . s . h h k . h . s . h . k . h . s . h h k k h . s . s s',
  }),
  // Maze Dash, Lights out: creepy. Slow, D minor, a low drone sliding down by half steps, a lonely
  // music-box line falling over tritones and half steps, low groans, and a heartbeat for drums.
  'game:maze-dash-dark': Object.assign(track(76, {
    arp: bar(
      'D6 . . . . . A5 . . . . . G#5 . . .',
      '. . . . F5 . . . . . . . E5 . . .',
      'D6 . . . . . A5 . . . . . G#5 . . .',
      '. . . . F5 . . . G#5 . . . . . . .',
      'C#6 . . . . . G#5 . . . . . G5 . . .',
      '. . . . E5 . . . . . . . D#5 . . .',
      'D6 . . . . . A#5 . . . . . A5 . . .',
      '. . . . G#5 . . . . . . . . . . .'),
    lead: bar(
      'D3 . . . . . . . . . . . . . . .',
      '. . . . . . . . C#3 . . . . . . .',
      'D3 . . . . . . . . . . . . . . .',
      '. . . . . . . . G#2 . . . . . . .',
      'C#3 . . . . . . . . . . . . . . .',
      '. . . . . . . . C3 . . . . . . .',
      'A#2 . . . . . . . . . . . . . . .',
      '. . . . . . . . A2 . . . G#2 . . .'),
    bass: bar(
      'D2 . . . . . . . . . . . . . . .',
      'D2 . . . . . . . . . . . . . . .',
      'D2 . . . . . . . . . . . . . . .',
      'D2 . . . . . . . . . . . . . . .',
      'C#2 . . . . . . . . . . . . . . .',
      'C#2 . . . . . . . . . . . . . . .',
      'A#1 . . . . . . . . . . . . . . .',
      'A1 . . . . . . . . . . . . . . .'),
    drums: 'k . k . . . . . . . . . . . . .',
  }), { leadWave: 'triangle', leadLen: 6, drone: true, gain: 0.36 }),
  // Game list: calmer, C major, Cmaj7 Am7 Dm7 G7, with rolling arpeggios.
  menu: track(104, {
    arp: bar(
      'C4 E4 G4 B4 C5 B4 G4 E4 C4 E4 G4 B4 C5 B4 G4 E4',
      'A3 C4 E4 G4 A4 G4 E4 C4 A3 C4 E4 G4 A4 G4 E4 C4',
      'D4 F4 A4 C5 D5 C5 A4 F4 D4 F4 A4 C5 D5 C5 A4 F4',
      'G3 B3 D4 F4 G4 F4 D4 B3 G3 B3 D4 F4 G4 F4 D4 B3'),
    lead: bar(
      'E5 . . . G5 . . . . . D5 . C5 . . .',
      'C5 . . . E5 . . . A4 . . . . . . .',
      'F5 . . . A5 . . . G5 . F5 . D5 . . .',
      'B4 . . . D5 . . . F5 . . . E5 . D5 .',
      'E5 . . . G5 . . . C6 . . . B5 . G5 .',
      'A5 . . . G5 . . . E5 . . . C5 . . .',
      'D5 . . . F5 . . . A5 . . . G5 . F5 .',
      'D5 . . . B4 . . . G4 . . . . . . .'),
    bass: bar(
      'C3 . . . . . . . G2 . . . . . . .',
      'A2 . . . . . . . E2 . . . . . . .',
      'D3 . . . . . . . A2 . . . . . . .',
      'G2 . . . . . . . D3 . . . G2 . . .'),
    drums: 'k . . . h . . . s . . . h . . . k . . . h . k . s . . . h . h .',
  }),
};
