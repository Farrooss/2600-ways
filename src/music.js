// In-game music: an original loop for each game, composed from a style (tempo, scale, chords, bass,
// drums, sounds). Nothing here copies an existing tune: a small seeded composer writes a two-bar
// motif, moves it over the chords and varies it in the second half. GPL-3.0-or-later.

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};
const ROOT = { C: 48, 'C#': 49, D: 50, 'D#': 51, E: 52, F: 53, 'F#': 54, G: 55, 'G#': 56, A: 57, 'A#': 58, B: 59 };

// Drum patterns, one char per 16th: k kick, s snare, h hat, t tom, . nothing.
const DRUMS = {
  rock: 'k.h.s.h.k.hks.h.',
  drive: 'k.hhs.hhk.hhs.hh',
  march: 'k.s.s.s.k.s.ssss',
  jungle: 'k.t.h.tkt.h.t.hh',
  half: 'k.......s.......',
  disco: 'khhhskhhkhhhskhh',
  sparse: 'k.......h.......',
  shuffle: 'k..hs..hk..hs.hh',
  chase: 'k.hsk.hsk.hsk.ss',
  none: '................',
};

// Each game's style. prog: chord roots as scale degrees over 4 bars (played twice).
// bass: pulse | octave | walk | drone | march | creep (chromatic sneak);  arp: none | up | updown | slow;  lead: notes per bar (0..1).
const STYLES = {
  'vine-runners': { bpm: 138, key: 'D', scale: 'dorian', prog: [0, 3, 0, 4], bass: 'octave', arp: 'none', drums: 'jungle', lead: 0.55, wave: 'square' },
  // a light night-garden scamper: bouncing walk bass, bright arpeggios
  'firefly-hedge': { bpm: 128, key: 'E', scale: 'lydian', prog: [0, 3, 4, 0], bass: 'walk', arp: 'updown', drums: 'shuffle', lead: 0.5, wave: 'square' },
  'fuel-river': { bpm: 150, key: 'E', scale: 'minor', prog: [0, 5, 6, 4], bass: 'pulse', arp: 'none', drums: 'drive', lead: 0.5, wave: 'square' },
  'descent-wave': { bpm: 118, key: 'C', scale: 'minor', prog: [0, 0, 5, 4], bass: 'march', arp: 'none', drums: 'half', lead: 0.35, wave: 'square' },
  'skyguard': { bpm: 128, key: 'F', scale: 'phrygian', prog: [0, 1, 0, 6], bass: 'pulse', arp: 'up', drums: 'rock', lead: 0.3, wave: 'sawtooth' },
  'drift-field': { bpm: 88, key: 'G', scale: 'lydian', prog: [0, 1, 0, 4], bass: 'drone', arp: 'updown', drums: 'sparse', lead: 0.2, wave: 'triangle' },
  'iron-yard': { bpm: 108, key: 'D', scale: 'minor', prog: [0, 6, 5, 4], bass: 'march', arp: 'none', drums: 'march', lead: 0.4, wave: 'square' },
  // (Fuse Catch's tune is written out by hand in audio.js; this style is only a fallback)
  'fuse-catch': { bpm: 164, key: 'G', scale: 'major', prog: [0, 3, 4, 0], bass: 'octave', arp: 'none', drums: 'drive', lead: 0.6, wave: 'square' },
  'four-walls': { bpm: 120, key: 'A', scale: 'mixolydian', prog: [0, 6, 3, 0], bass: 'walk', arp: 'none', drums: 'disco', lead: 0.45, wave: 'square' },
  'shaft-rescue': { bpm: 100, key: 'B', scale: 'minor', prog: [0, 5, 3, 4], bass: 'pulse', arp: 'slow', drums: 'half', lead: 0.3, wave: 'triangle' },
  // cops and robbers: a sneaky caper bass that creeps up the scale under a fast chase beat
  'maze-dash': { bpm: 172, key: 'E', scale: 'harmonic', prog: [0, 0, 5, 4], bass: 'creep', arp: 'none', drums: 'chase', lead: 0.4, wave: 'square', stab: true },
  'floe-builder': { bpm: 112, key: 'F', scale: 'major', prog: [0, 5, 3, 4], bass: 'walk', arp: 'up', drums: 'sparse', lead: 0.4, wave: 'triangle' },
  'jungle-strike': { bpm: 146, key: 'E', scale: 'phrygian', prog: [0, 1, 6, 0], bass: 'pulse', arp: 'none', drums: 'march', lead: 0.5, wave: 'sawtooth' },
  // falling bricks: a brisk, bouncy minor dance
  'brick-rain': { bpm: 144, key: 'A', scale: 'harmonic', prog: [0, 4, 5, 4], bass: 'octave', arp: 'up', drums: 'shuffle', lead: 0.55, wave: 'square' },
  'apex-gp': { bpm: 160, key: 'A', scale: 'major', prog: [0, 4, 5, 3], bass: 'pulse', arp: 'none', drums: 'drive', lead: 0.55, wave: 'square' },
  'night-drive': { bpm: 100, key: 'F#', scale: 'minor', prog: [0, 5, 2, 6], bass: 'octave', arp: 'up', drums: 'rock', lead: 0.3, wave: 'sawtooth' },
  'crossing-rush': { bpm: 132, key: 'D', scale: 'major', prog: [0, 3, 4, 4], bass: 'octave', arp: 'none', drums: 'shuffle', lead: 0.5, wave: 'square' },
  'volt-maze': { bpm: 138, key: 'G', scale: 'phrygian', prog: [0, 1, 0, 4], bass: 'pulse', arp: 'up', drums: 'drive', lead: 0.35, wave: 'sawtooth' },
  'rink-rally': { bpm: 126, key: 'B', scale: 'mixolydian', prog: [0, 3, 6, 4], bass: 'walk', arp: 'none', drums: 'disco', lead: 0.45, wave: 'square' },
  // a watery chase down the trench: rolling arpeggios over a steady pulse, a little faster than calm
  'squid-dive': { bpm: 134, key: 'C#', scale: 'dorian', prog: [0, 6, 5, 6], bass: 'octave', arp: 'updown', drums: 'shuffle', lead: 0.4, wave: 'triangle' },
  // the net is on screen: a fast time-attack chase, driving square lead over a pumping bass
  'squid-dive-rush': { bpm: 176, key: 'C#', scale: 'harmonic', prog: [0, 0, 5, 4], bass: 'pulse', arp: 'up', drums: 'chase', lead: 0.6, wave: 'square', stab: true },
  // a greedy little waddle: walking bass, off-beat drums and a cheeky lead
  'pothole-party': { bpm: 122, key: 'F', scale: 'mixolydian', prog: [0, 3, 0, 4], bass: 'walk', arp: 'none', drums: 'shuffle', lead: 0.55, wave: 'square', stab: true },
  // bouncing upward: every bar climbs, light drums and rising arpeggios
  'leaf-leapers': { bpm: 140, key: 'G', scale: 'major', prog: [0, 1, 3, 4], bass: 'octave', arp: 'up', drums: 'shuffle', lead: 0.45, wave: 'triangle' },
  // a sunny afternoon drive round the garden
  'lawn-loop': { bpm: 116, key: 'C', scale: 'lydian', prog: [0, 4, 1, 4], bass: 'march', arp: 'updown', drums: 'disco', lead: 0.4, wave: 'square' },
  // a wobbly little sweet-shop polka: a walking bass under a short, round lead
  'jelly-jumble': { bpm: 118, key: 'A#', scale: 'major', prog: [0, 5, 3, 4], bass: 'walk', arp: 'none', drums: 'shuffle', lead: 0.5, wave: 'triangle', stab: true },
  // a moonlit sea shanty that picks up speed on the way up and in the air (musicRate)
  'lantern-bay': { bpm: 114, key: 'D', scale: 'dorian', prog: [0, 3, 6, 0], bass: 'walk', arp: 'updown', drums: 'shuffle', lead: 0.42, wave: 'triangle' },
  // a bubbly bath-time bounce: walking bass, bright rising arpeggios, an easy off-beat
  'bubble-patrol': { bpm: 126, key: 'A', scale: 'major', prog: [0, 5, 3, 4], bass: 'octave', arp: 'updown', drums: 'shuffle', lead: 0.5, wave: 'triangle' },
  // rolling home in the evening sun: warm and easy, the arpeggio goes over the hills
  'sundown-slide': { bpm: 108, key: 'D', scale: 'major', prog: [0, 5, 3, 4], bass: 'walk', arp: 'updown', drums: 'shuffle', lead: 0.38, wave: 'triangle' },
  // clap along: a skipping major tune with a bouncy bass, quicker in the flower party (musicRate)
  'high-five-garden': { bpm: 130, key: 'F', scale: 'major', prog: [0, 3, 1, 4], bass: 'octave', arp: 'none', drums: 'disco', lead: 0.55, wave: 'square', stab: true },
  'hive-breaker': { bpm: 116, key: 'A#', scale: 'phrygian', prog: [0, 1, 4, 1], bass: 'drone', arp: 'updown', drums: 'half', lead: 0.3, wave: 'sawtooth' },
};

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
function rng(seed) { let r = seed >>> 0 || 1; return () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

export const hasGameMusic = (id) => !!STYLES[id];

// The loop for a game: { bpm, len, lead, arp, bass (frequencies, 0 = rest), drums (chars), waves, gain }.
export function gameTrack(id) {
  const st = STYLES[id];
  if (!st) return null;
  const r = rng(hash(id));
  const sc = SCALES[st.scale], n = sc.length, root = ROOT[st.key];
  const note = (deg, oct) => root + 12 * (oct + Math.floor(deg / n)) + sc[((deg % n) + n) % n];
  const BARS = 8, L = 16 * BARS;
  const lead = new Array(L).fill(0), arp = new Array(L).fill(0), bass = new Array(L).fill(0), drums = [];
  // a two-bar motif: rhythm plus scale steps relative to the chord root
  const motif = (density) => {
    const m = [];
    let d = 2 * Math.floor(r() * 3); // start on root, third or fifth
    for (let i = 0; i < 32; i++) {
      const strong = i % 4 === 0, p = strong ? density + 0.25 : i % 2 === 0 ? density * 0.6 : density * 0.15;
      if (r() < p) {
        d += strong ? [0, 2, -2, 4][Math.floor(r() * 4)] : [1, -1, 2, -2, 1][Math.floor(r() * 5)];
        d = Math.max(-2, Math.min(9, d));
        m[i] = d;
      }
    }
    return m;
  };
  const A = motif(st.lead), B = motif(st.lead);
  for (let bar = 0; bar < BARS; bar++) {
    const deg = st.prog[bar % 4], base = bar * 16;
    // lead: motif A over bars 1-6 (two bars at a time), motif B as the answer in bars 7-8
    const m = bar >= 6 ? B : A, off = (bar % 2) * 16;
    for (let i = 0; i < 16; i++) if (m[off + i] !== undefined) lead[base + i] = hz(note(deg + m[off + i], 2));
    // chord tones for arps and bass
    const ch = [note(deg, 1), note(deg + 2, 1), note(deg + 4, 1), note(deg + 7, 1)];
    for (let i = 0; i < 16; i++) {
      if (st.arp === 'up') arp[base + i] = hz(ch[i % 4]);
      else if (st.arp === 'updown') arp[base + i] = hz(ch[[0, 1, 2, 3, 2, 1][i % 6]]);
      else if (st.arp === 'slow' && i % 4 === 0) arp[base + i] = hz(ch[(i / 4) % 3]);
    }
    const b = note(deg, 0), b5 = note(deg + 4, 0);
    for (let i = 0; i < 16; i++) {
      let f = 0;
      if (st.bass === 'pulse' && i % 2 === 0) f = b;
      else if (st.bass === 'octave' && i % 2 === 0) f = i % 4 === 0 ? b : b + 12;
      else if (st.bass === 'walk' && i % 4 === 0) f = note(deg + [0, 2, 4, 5][i / 4], 0);
      else if (st.bass === 'drone' && i === 0) f = b;
      else if (st.bass === 'march' && i % 4 === 0) f = i % 8 === 0 ? b : b5;
      else if (st.bass === 'creep' && i % 2 === 0) f = b + [0, 0, 3, 4, 7, 6, 5, 3][i / 2];
      bass[base + i] = f ? hz(f) : 0;
    }
  }
  const pat = DRUMS[st.drums] || DRUMS.none;
  for (let i = 0; i < L; i++) drums.push(pat[i % 16] === '.' ? 0 : pat[i % 16]);
  // a fill at the end of the loop
  if (st.drums !== 'none') for (let i = L - 4; i < L; i++) drums[i] = i % 2 ? 's' : 't';
  return {
    bpm: st.bpm, len: L, lead, arp, bass, drums,
    leadWave: st.wave, leadLen: st.stab ? 0.8 : st.bpm < 100 ? 2.6 : 1.6, drone: st.bass === 'drone', gain: 0.2,
  };
}
