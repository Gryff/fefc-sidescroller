// Generates every sound in public/audio. Original work, no samples.
// Usage: node scripts/generate-audio.mjs [outDir]
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const RATE = 22050;
const OUT = process.argv[2] ?? fileURLToPath(new URL("../public/audio", import.meta.url));

// Seeded, so re-running the script gives identical files. `sound` resets the
// seed, so adding or removing one sound leaves the others unchanged.
let seed = 1;
const noise = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
};
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const WAVES = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  triangle: (p) => 1 - 4 * Math.abs((p % 1) - 0.5),
  // The first three harmonics only: a full, warm tone that cannot alias.
  soft: (p) =>
    Math.sin(2 * Math.PI * p) + Math.sin(4 * Math.PI * p) / 2 + Math.sin(6 * Math.PI * p) / 4,
  noise,
};

// Adds one note. Pitch slides from `from` to `to` Hz; it starts and ends at zero.
function tone(out, { at = 0, length, from, to = from, wave = "sine", gain = 1, decay = 4 }) {
  const start = Math.round(at * RATE);
  const count = Math.round(length * RATE);
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const attack = Math.min(1, i / (0.004 * RATE));
    const release = Math.min(1, (count - i) / (0.01 * RATE));
    phase += (from * (to / from) ** t) / RATE;
    out[start + i] += WAVES[wave](phase) * gain * attack * release * Math.exp(-decay * t);
  }
}

// Mixes the notes and normalises the result.
function sound(length, notes, peak = 0.9) {
  seed = 1;
  const out = new Float32Array(Math.round(length * RATE));
  for (const note of notes) tone(out, note);
  const max = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return out.map((v) => (v / max) * peak);
}

const jingle = (pitches, step, last) =>
  pitches.flatMap((n, i) => {
    const length = i === pitches.length - 1 ? last : step * 1.6;
    return [
      { at: i * step, length, from: midi(n), wave: "soft", gain: 0.6 },
      { at: i * step, length, from: midi(n - 12), wave: "triangle", gain: 0.4 },
    ];
  });

// 16 bars of 4/4 at 128 BPM: exactly 30 s.
function music() {
  const beat = 60 / 128;
  const step = beat / 4;
  const notes = [];
  // Root and triad of each bar's chord: Am F C G / Am F G Am / Dm Am F C / Dm F G E
  const chords = [
    [45, 0, 3, 7], [41, 0, 4, 7], [48, 0, 4, 7], [43, 0, 4, 7],
    [45, 0, 3, 7], [41, 0, 4, 7], [43, 0, 4, 7], [45, 0, 3, 7],
    [50, 0, 3, 7], [45, 0, 3, 7], [41, 0, 4, 7], [48, 0, 4, 7],
    [50, 0, 3, 7], [41, 0, 4, 7], [43, 0, 4, 7], [40, 0, 4, 7],
  ];
  // Melody: [bar, eighth, midi, eighths]
  const melody = [
    [0, 0, 76, 2], [0, 3, 72, 1], [0, 4, 74, 2], [0, 6, 69, 2],
    [1, 0, 72, 3], [1, 4, 69, 1], [1, 5, 65, 3],
    [2, 0, 67, 2], [2, 2, 72, 2], [2, 5, 76, 3],
    [3, 0, 74, 4], [3, 5, 71, 1], [3, 6, 67, 2],
    [4, 0, 76, 2], [4, 3, 72, 1], [4, 4, 74, 2], [4, 6, 69, 2],
    [5, 0, 72, 2], [5, 2, 77, 3], [5, 6, 76, 2],
    [6, 0, 74, 3], [6, 3, 71, 1], [6, 4, 67, 2], [6, 6, 71, 2],
    [7, 0, 69, 6],
    [8, 0, 74, 3], [8, 3, 77, 3], [8, 6, 81, 2],
    [9, 0, 79, 1], [9, 1, 76, 3], [9, 5, 72, 3],
    [10, 0, 69, 2], [10, 2, 72, 2], [10, 4, 77, 2], [10, 6, 76, 2],
    [11, 0, 72, 5], [11, 6, 67, 2],
    [12, 0, 74, 3], [12, 3, 77, 3], [12, 6, 81, 2],
    [13, 0, 79, 2], [13, 2, 77, 2], [13, 5, 72, 3],
    [14, 0, 71, 2], [14, 2, 74, 2], [14, 4, 79, 4],
    [15, 0, 80, 3], [15, 3, 76, 2], [15, 6, 71, 2],
  ];
  for (const [bar, eighth, n, length] of melody) {
    notes.push({ at: bar * 4 * beat + eighth * 2 * step, length: length * 2 * step, from: midi(n), wave: "soft", gain: 0.3, decay: 2.5 });
  }
  chords.forEach(([root, ...triad], bar) => {
    const t0 = bar * 4 * beat;
    for (const e of [0, 3, 4, 6, 7]) {
      notes.push({ at: t0 + e * 2 * step, length: 2 * step, from: midi(e === 7 ? root + 7 : root), wave: "triangle", gain: 0.6, decay: 1.5 });
    }
    for (let s = 0; s < 16; s++) {
      notes.push({ at: t0 + s * step, length: step, from: midi(root + 12 + triad[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 12 : 0)), wave: "triangle", gain: 0.13 });
      if (s % 2 === 0) notes.push({ at: t0 + s * step, length: 0.03, from: 1, wave: "noise", gain: s % 4 === 2 ? 0.12 : 0.05 });
    }
    for (const b of [0, 2]) notes.push({ at: t0 + b * beat, length: 0.16, from: 130, to: 45, gain: 0.7, decay: 3 });
    for (const b of [1, 3]) notes.push({ at: t0 + b * beat, length: 0.12, from: 1, wave: "noise", gain: 0.22, decay: 6 });
  });
  return sound(64 * beat, notes);
}

const FILES = {
  shoot: sound(0.12, [{ length: 0.12, from: 900, to: 260, wave: "soft" }]),
  "enemy-hit": sound(0.12, [
    { length: 0.12, from: 320, to: 110, wave: "triangle" },
    { length: 0.06, from: 1, wave: "noise", gain: 0.5 },
  ]),
  "boss-hit": sound(0.22, [
    { length: 0.22, from: 170, to: 55, wave: "soft" },
    { length: 0.1, from: 1, wave: "noise", gain: 0.6 },
  ]),
  "player-hurt": sound(0.3, [
    { length: 0.14, from: 520, to: 300, wave: "soft" },
    { at: 0.13, length: 0.17, from: 390, to: 170, wave: "soft" },
  ]),
  jump: sound(0.16, [{ length: 0.16, from: 260, to: 620, wave: "triangle", decay: 2 }]),
  land: sound(0.09, [
    { length: 0.09, from: 150, to: 60 },
    { length: 0.04, from: 1, wave: "noise", gain: 0.2 },
  ]),
  coin: sound(0.3, [
    { length: 0.08, from: midi(84), wave: "soft", decay: 1 },
    { at: 0.07, length: 0.23, from: midi(91), wave: "soft" },
  ]),
  health: sound(0.45, [60, 64, 67, 72].map((n, i) => ({ at: i * 0.08, length: 0.2, from: midi(n + 12), wave: "triangle", decay: 3 }))),
  "power-up": sound(0.4, [
    { length: 0.4, from: 220, to: 880, wave: "soft", decay: 1 },
    { length: 0.4, from: 330, to: 1320, wave: "triangle", gain: 0.5, decay: 1 },
  ]),
  win: sound(1.9, jingle([72, 76, 74, 77, 76, 79, 84], 0.13, 1.1)),
  lose: sound(1.9, jingle([69, 68, 64, 60, 57], 0.22, 1)),
  "level-1": music(),
};

function wav(samples) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => buffer.writeInt16LE(Math.round(v * 32767), 44 + i * 2));
  return buffer;
}

mkdirSync(OUT, { recursive: true });
for (const [name, samples] of Object.entries(FILES)) {
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const rms = Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length);
  const edge = Math.max(Math.abs(samples[0]), Math.abs(samples[samples.length - 1]));
  if (!(peak <= 0.95) || !(rms > 0.02) || edge > 0.01) {
    throw new Error(`${name}: bad levels (peak ${peak}, rms ${rms}, edge ${edge})`);
  }
  writeFileSync(join(OUT, `${name}.wav`), wav(samples));
  console.log(name.padEnd(12), `${(samples.length / RATE).toFixed(2)} s  peak ${peak.toFixed(2)}  rms ${rms.toFixed(3)}  edge ${edge.toFixed(4)}`);
}
