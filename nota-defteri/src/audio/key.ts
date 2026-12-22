import { keyAlter, KEY_OPTIONS, STEPS } from '../model/pitch';
import type { KeySig, Pitch } from '../model/types';
import type { GridNote } from './rhythm';

// Krumhansl–Kessler ton profilleri.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, x) => s + x, 0) / 12;
  const mb = b.reduce((s, x) => s + x, 0) / 12;
  let n = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < 12; i++) {
    n += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? n / Math.sqrt(da * db) : 0;
}

/** Tonun (majör için) do'sunun perde sınıfı. */
export function tonicPc(k: KeySig): number {
  const majorPc = (((k.fifths * 7) % 12) + 12) % 12;
  return k.mode === 'major' ? majorPc : (majorPc + 9) % 12;
}

/** Süreye göre ağırlıklı perde sınıfı dağılımından en olası ton (uygulamadaki ton listesinden). */
export function detectKey(notes: Pick<GridNote, 'midi' | 'len'>[]): KeySig {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[((n.midi % 12) + 12) % 12] += Math.sqrt(n.len);
  // Son nota genellikle durak sesidir: biraz ağırlık ver.
  const last = notes[notes.length - 1];
  if (last) hist[((last.midi % 12) + 12) % 12] += Math.sqrt(last.len) * 1.5;
  let best = KEY_OPTIONS[0].key;
  let bestR = -Infinity;
  for (const { key } of KEY_OPTIONS) {
    const t = tonicPc(key);
    const prof = key.mode === 'major' ? MAJOR : MINOR;
    const rotated = Array.from({ length: 12 }, (_, i) => prof[(i - t + 12) % 12]);
    const r = corr(hist, rotated) - Math.abs(key.fifths) * 0.004; // eşitlikte az değiştiricili ton
    if (r > bestR) {
      bestR = r;
      best = key;
    }
  }
  return best;
}

/** MIDI perdesini tona göre yazar: dizideki ses doğrudan; diğerleri diyezli tonda diyez, bemollüde bemol; minörde yeden diyezli. */
export function spellMidi(m: number, key: KeySig): Pitch {
  const pc = ((m % 12) + 12) % 12;
  const scale = STEPS.map((step) => ({ step, alter: keyAlter(step, key.fifths) }));
  const at = (step: string, alter: number) => (((STEP_PC[step] + alter) % 12) + 12) % 12;
  let pick = scale.find((s) => at(s.step, s.alter) === pc);
  if (!pick) {
    const tonic = tonicPc(key);
    const raise = scale.find((s) => at(s.step, s.alter + 1) === pc);
    const lower = scale.find((s) => at(s.step, s.alter - 1) === pc);
    const leading = (tonic + 11) % 12 === pc;
    const useRaise = leading || (key.mode === 'minor' && (tonic + 9) % 12 === pc) || key.fifths >= 0;
    const r = useRaise ? (raise ?? lower) : (lower ?? raise);
    pick = r === raise ? { step: raise!.step, alter: raise!.alter + 1 } : { step: lower!.step, alter: lower!.alter - 1 };
  }
  const octave = Math.floor((m - pick.alter - STEP_PC[pick.step]) / 12) - 1;
  return { step: pick.step, octave, alter: pick.alter as Pitch['alter'] };
}
