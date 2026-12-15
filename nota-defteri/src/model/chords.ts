/** Akor sembolü çözümleme (çalma ve MusicXML için). */
import type { Step } from './types';

export interface ParsedChord {
  root: { step: Step; alter: number };
  /** Kökten yarım ton aralıkları. */
  intervals: number[];
  bass?: { step: Step; alter: number };
  /** MusicXML <kind> değeri. */
  kind: string;
  /** Kökten sonraki yazı ("m7", "maj7"…). */
  text: string;
}

const QUALITIES: [RegExp, number[], string][] = [
  [/^(maj7|M7|Δ7?|ma7)$/, [0, 4, 7, 11], 'major-seventh'],
  [/^(m7b5|ø7?|-7b5)$/, [0, 3, 6, 10], 'half-diminished'],
  [/^(dim7|°7|o7)$/, [0, 3, 6, 9], 'diminished-seventh'],
  [/^(m7|min7|-7)$/, [0, 3, 7, 10], 'minor-seventh'],
  [/^(m6|min6|-6)$/, [0, 3, 7, 9], 'minor-sixth'],
  [/^(m9|min9)$/, [0, 3, 7, 10, 14], 'minor-ninth'],
  [/^(mmaj7|mM7)$/, [0, 3, 7, 11], 'major-minor'],
  [/^(m|min|-)$/, [0, 3, 7], 'minor'],
  [/^(dim|°|o)$/, [0, 3, 6], 'diminished'],
  [/^(aug|\+|\+5)$/, [0, 4, 8], 'augmented'],
  [/^(7sus4|7sus)$/, [0, 5, 7, 10], 'suspended-fourth'],
  [/^(sus4|sus)$/, [0, 5, 7], 'suspended-fourth'],
  [/^sus2$/, [0, 2, 7], 'suspended-second'],
  [/^(add9|add2)$/, [0, 4, 7, 14], 'major'],
  [/^6$/, [0, 4, 7, 9], 'major-sixth'],
  [/^9$/, [0, 4, 7, 10, 14], 'dominant-ninth'],
  [/^(maj9|M9)$/, [0, 4, 7, 11, 14], 'major-ninth'],
  [/^7$/, [0, 4, 7, 10], 'dominant'],
  [/^(11)$/, [0, 4, 7, 10, 14, 17], 'dominant-11th'],
  [/^(13)$/, [0, 4, 7, 10, 14, 21], 'dominant-13th'],
  [/^(5)$/, [0, 7], 'power'],
  [/^$/, [0, 4, 7], 'major'],
];

function root(s: string): { step: Step; alter: number; rest: string } | null {
  const m = /^([A-G])(#|b|♯|♭)?/.exec(s);
  if (!m) return null;
  const alter = m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0;
  return { step: m[1] as Step, alter, rest: s.slice(m[0].length) };
}

export function parseChord(symbol: string): ParsedChord | null {
  const s = symbol.trim();
  const [main, bassStr] = s.split('/');
  const r = root(main);
  if (!r) return null;
  const q = QUALITIES.find(([re]) => re.test(r.rest));
  const bassRoot = bassStr ? root(bassStr) : null;
  return {
    root: { step: r.step, alter: r.alter },
    intervals: q ? q[1] : [0, 4, 7],
    kind: q ? q[2] : 'major',
    text: r.rest,
    ...(bassRoot ? { bass: { step: bassRoot.step, alter: bassRoot.alter } } : {}),
  };
}

const SEMI: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Akorun çalınacak MIDI notaları (kök 3. oktavda, bas 2. oktavda). */
export function chordMidi(symbol: string): number[] {
  const c = parseChord(symbol);
  if (!c) return [];
  const rootMidi = 48 + SEMI[c.root.step] + c.root.alter; // Do3 civarı
  const notes = c.intervals.map((i) => rootMidi + i);
  const b = c.bass ?? c.root;
  notes.unshift(36 + ((SEMI[b.step] + b.alter + 12) % 12));
  return notes;
}
