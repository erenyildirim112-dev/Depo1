import { groupBoundaries, measureTicks, TICKS_PER_QUARTER } from '../model/duration';
import type { Meter } from '../model/types';
import type { RawNote } from './notes';

/** Izgara birimine göre süreler: "basit" sayılar ödülsüz, noktalılar az, garip olanlar çok cezalı. */
function complexity(q: number, unitsPerBeat: number): number {
  const beats = q / unitsPerBeat;
  if ([0.25, 0.5, 1, 2, 4].includes(beats)) return 0;
  if ([0.75, 1.5, 3].includes(beats)) return 0.35;
  if (Number.isInteger(beats)) return 0.5;
  return 1;
}

/**
 * Tempo tahmini: notalar arası sürelerin en basit nota değerlerine oturduğu tempo.
 * `unit`: ızgara (tick), ör. on altılık 120. Dönen BPM, dörtlük başına.
 */
export function estimateTempo(notes: RawNote[], unit: number, range: [number, number] = [50, 180]): number {
  if (notes.length < 3) return 90;
  const iois: number[] = [];
  for (let k = 0; k + 1 < notes.length; k++) iois.push(notes[k + 1].on - notes[k].on);
  const unitsPerBeat = TICKS_PER_QUARTER / unit;
  let best = 90;
  let bestScore = Infinity;
  for (let bpm = range[0]; bpm <= range[1]; bpm += 0.5) {
    const u = (60 / bpm) * (unit / TICKS_PER_QUARTER);
    let score = 0;
    for (const d of iois) {
      const x = d / u;
      const q = Math.max(1, Math.round(x));
      score += ((x - q) / Math.sqrt(q)) ** 2 * 4 + complexity(q, unitsPerBeat) * 0.6;
    }
    score /= iois.length;
    // Hafif önsel: 70–130 arası daha olası.
    score += 0.15 * Math.log2(bpm / 100) ** 2;
    if (score < bestScore) {
      bestScore = score;
      best = bpm;
    }
  }
  return best;
}

export interface GridNote {
  /** ızgara birimi cinsinden başlangıç ve süre */
  at: number;
  len: number;
  midi: number;
}

/**
 * İcracıyı izleyen ızgara: her başlangıç, son ~12 notaya uydurulmuş doğrusal zaman→vuruş eşlemesiyle konumlanır.
 * Böylece küçük tempo kaymaları birikmez.
 */
export function quantize(notes: RawNote[], bpm: number, unit: number, restMin = 2): GridNote[] {
  if (!notes.length) return [];
  const u = (60 / bpm) * (unit / TICKS_PER_QUARTER);
  let b = 1 / u;
  let a = -notes[0].on * b;
  const pairs: [number, number][] = [];
  const at: number[] = [];
  for (const nt of notes) {
    const p = a + b * nt.on;
    const prev = at.length ? at[at.length - 1] : -1;
    const q = Math.max(prev + 1, Math.round(p));
    at.push(q);
    pairs.push([nt.on, q]);
    // Son 12 çifte en küçük kareler; eğim beklenenin ±%25'inde tutulur.
    const last = pairs.slice(-12);
    if (last.length >= 4) {
      const mt = last.reduce((s, x) => s + x[0], 0) / last.length;
      const mq = last.reduce((s, x) => s + x[1], 0) / last.length;
      let num = 0;
      let den = 0;
      for (const [t, qq] of last) {
        num += (t - mt) * (qq - mq);
        den += (t - mt) ** 2;
      }
      if (den > 0) {
        const nb = Math.min(1.25 / u, Math.max(0.8 / u, num / den));
        b = nb;
        a = mq - nb * mt;
      }
    }
  }
  const out: GridNote[] = [];
  for (let k = 0; k < notes.length; k++) {
    const next = k + 1 < notes.length ? at[k + 1] : Infinity;
    // Bitişi, kendi başlangıcına göre (yerel eğimle) hesapla.
    const end = Math.max(at[k] + 1, at[k] + Math.round((notes[k].off - notes[k].on) * b));
    let stop = Math.min(end, next);
    // Kısa boşluklar (nefes, ünsüz) es yazılmaz: nota sonrakine uzatılır.
    if (next !== Infinity && next - stop < restMin) stop = next;
    out.push({ at: at[k], len: stop - at[k], midi: notes[k].midi });
  }
  return out;
}

/**
 * Ölçü başı: uzun notaları güçlü vuruşlara oturtan kaydırma (ızgara birimi, 0…ölçü−1, vuruş adımlarıyla).
 */
export function findDownbeat(grid: GridNote[], meter: Meter, unit: number): number {
  const M = measureTicks(meter) / unit;
  const beatU = (meter.unit >= 8 && meter.groups.length > 1 ? TICKS_PER_QUARTER / 2 : (1920 / meter.unit)) / unit;
  // /8'li usullerde grup başları (2+2+3…); 4/4 gibi usullerde ölçü ortası.
  const compound = meter.unit >= 8 && meter.groups.length > 1;
  const groups = new Set(compound ? groupBoundaries(meter).map((t) => t / unit) : meter.count % 2 === 0 && meter.count >= 4 ? [M / 2] : []);
  const strength = (pos: number) => {
    const r = ((pos % M) + M) % M;
    if (r === 0) return 4;
    if (groups.has(r)) return 2;
    if (Math.abs(r / beatU - Math.round(r / beatU)) < 1e-9) return 1;
    return 0;
  };
  let best = 0;
  let bestScore = -Infinity;
  for (let o = 0; o < M; o += Math.max(1, Math.round(beatU))) {
    let s = 0;
    for (const g of grid) s += strength(g.at + o) * Math.sqrt(g.len);
    // Ezgiler çoğunlukla ölçü sonunda biter: son notanın bitişi ölçü çizgisine denk geliyorsa ödül.
    const last = grid[grid.length - 1];
    // (Son notanın sonu nefesle kısalır: bitiş vuruşa yukarı yuvarlanır.)
    if (last && (Math.ceil((last.at + last.len) / beatU) * beatU + o) % M === 0) s += 4 * Math.sqrt(last.len);
    // Eşitlikte en kısa öncül (az boş başlangıç) yeğlenir.
    s -= o * 1e-6;
    if (s > bestScore) {
      bestScore = s;
      best = o;
    }
  }
  return best;
}

/** Vuruş başına ızgara birimi (◀ ▶ düğmeleri bir vuruş kaydırır). */
export function beatUnits(meter: Meter, unit: number): number {
  const beat = meter.unit >= 8 && meter.groups.length > 1 ? TICKS_PER_QUARTER / 2 : 1920 / meter.unit;
  return Math.max(1, Math.round(beat / unit));
}
