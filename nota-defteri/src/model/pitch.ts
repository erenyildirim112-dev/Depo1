import type { KeySig, Pitch, Step } from './types';

export const STEPS: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SOLFEGE: Record<Step, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const STEP_SEMITONE: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

/** MIDI numarası (Do4 = 60). */
export function midi(p: Pitch): number {
  return (p.octave + 1) * 12 + STEP_SEMITONE[p.step] + p.alter;
}

/** Armatürün bu harfe verdiği değiştirici. */
export function keyAlter(step: Step, fifths: number): number {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return [...SHARP_ORDER].reverse().slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

const ACC_SIGN: Record<string, string> = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };

/** "Sol♯4 (g♯)" gibi Türkçe ad. */
export function pitchLabel(p: Pitch, withOctave = true): string {
  const acc = ACC_SIGN[String(p.alter)] ?? '';
  return `${SOLFEGE[p.step]}${acc}${withOctave ? p.octave : ''}`;
}

export interface KeyOption {
  key: KeySig;
  name: string;
}

const MAJOR_TONICS: Record<number, [Step, number]> = {
  0: ['C', 0], 1: ['G', 0], 2: ['D', 0], 3: ['A', 0], 4: ['E', 0], 5: ['B', 0], 6: ['F', 1], 7: ['C', 1],
  [-1]: ['F', 0], [-2]: ['B', -1], [-3]: ['E', -1], [-4]: ['A', -1], [-5]: ['D', -1], [-6]: ['G', -1], [-7]: ['C', -1],
};

/** Tonun Türkçe adı: "Si♭ majör", "Fa♯ minör". */
export function keyName(k: KeySig): string {
  const f = k.mode === 'major' ? k.fifths : k.fifths + 3;
  const [step, alter] = MAJOR_TONICS[f] ?? MAJOR_TONICS[0];
  return `${SOLFEGE[step]}${ACC_SIGN[String(alter)]} ${k.mode === 'major' ? 'majör' : 'minör'}`;
}

/** Tarifteki ton listesi. */
export const KEY_OPTIONS: KeyOption[] = [
  ...[0, 1, 2, 3, 4, 5, -1, -2, -3, -4, -5].map((f) => ({ fifths: f, mode: 'major' as const })),
  ...[0, 1, 2, 3, 4, -1, -2, -3, -4, -5].map((f) => ({ fifths: f, mode: 'minor' as const })),
].map((key) => ({ key, name: keyName(key) }));

/** Diyatonik sıra: Do0 = 0, Re0 = 1 … (oktav × 7 + basamak). */
export function diatonic(p: Pick<Pitch, 'step' | 'octave'>): number {
  return p.octave * 7 + STEPS.indexOf(p.step);
}

/** Diyatonik sıradan perde; değiştirici armatürden gelir. */
export function fromDiatonic(i: number, fifths: number): Pitch {
  const octave = Math.floor(i / 7);
  const step = STEPS[((i % 7) + 7) % 7];
  return { step, octave, alter: keyAlter(step, fifths) };
}

/** Bir basamak (ya da 7 ile oktav) yukarı/aşağı; değiştirici tona göre yenilenir. */
export function stepPitch(p: Pitch, delta: number, fifths: number): Pitch {
  if (delta % 7 === 0) return { ...p, octave: p.octave + delta / 7 };
  return fromDiatonic(diatonic(p) + delta, fifths);
}

/** Harfi, `ref` perdesine en yakın oktavda verir (A–G kısayolları). */
export function nearestOctave(step: Step, ref: Pitch, fifths: number): Pitch {
  const r = diatonic(ref);
  let best = fromDiatonic(ref.octave * 7 + STEPS.indexOf(step), fifths);
  for (const o of [ref.octave - 1, ref.octave + 1]) {
    const c = fromDiatonic(o * 7 + STEPS.indexOf(step), fifths);
    if (Math.abs(diatonic(c) - r) < Math.abs(diatonic(best) - r)) best = c;
  }
  return best;
}

/** Portenin en alt çizgisindeki notanın diyatonik sırası: Sol anahtarı Mi4, Fa anahtarı Sol2. */
export function bottomLine(clef: 'G' | 'F'): number {
  return clef === 'G' ? diatonic({ step: 'E', octave: 4 }) : diatonic({ step: 'G', octave: 2 });
}
