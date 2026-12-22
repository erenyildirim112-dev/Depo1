/**
 * Örneklenmiş enstrümanlar: FluidR3_GM ses bankasından (Frank Wen, CC BY 3.0; MIDI.js biçimine
 * çeviren Benjamin Gleitzman). Her enstrümandan üç yarım seste bir örnek; aradakiler perde kaydırılarak çalınır.
 */
export interface Instrument {
  id: string;
  name: string;
  /** public/sesler/<dir>/ */
  dir: string;
  lo: number;
  hi: number;
  /** Notanın sonunda sönme süresi (sn). */
  release: number;
  /** Sürekli ses (yaylı, üflemeli) mi; değilse nota bitse de doğal sönümle biter. */
  sustained: boolean;
}

export const INSTRUMENTS: Instrument[] = [
  { id: 'piyano', name: 'Piyano', dir: 'piyano', lo: 1, hi: 7, release: 0.35, sustained: false },
  { id: 'klavye', name: 'Klavye (elektrik piyano)', dir: 'klavye', lo: 1, hi: 7, release: 0.3, sustained: false },
  { id: 'yayli', name: 'Yaylılar', dir: 'yayli', lo: 2, hi: 6, release: 0.25, sustained: true },
  { id: 'flut', name: 'Flüt', dir: 'flut', lo: 4, hi: 7, release: 0.12, sustained: true },
  { id: 'klarnet', name: 'Klarnet', dir: 'klarnet', lo: 3, hi: 6, release: 0.1, sustained: true },
  { id: 'saksafon', name: 'Saksafon', dir: 'saksafon', lo: 3, hi: 6, release: 0.1, sustained: true },
];

const NAMES: [string, number][] = [['C', 0], ['Eb', 3], ['Gb', 6], ['A', 9]];

/** Enstrümanın örnekleri: MIDI numarası → dosya adı. */
export function samplesOf(ins: Instrument): { midi: number; file: string }[] {
  const out: { midi: number; file: string }[] = [];
  for (let o = ins.lo; o <= ins.hi; o++) for (const [n, s] of NAMES) out.push({ midi: (o + 1) * 12 + s, file: `${n}${o}.mp3` });
  return out;
}

/** İstenen perdeye en yakın örnek ve çalma hızı. */
export function pickSample(available: number[], target: number): { midi: number; rate: number } {
  const best = available.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  return { midi: best, rate: 2 ** ((target - best) / 12) };
}

export function instrumentById(id: string): Instrument {
  return INSTRUMENTS.find((i) => i.id === id) ?? INSTRUMENTS[0];
}
