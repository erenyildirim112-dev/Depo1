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
