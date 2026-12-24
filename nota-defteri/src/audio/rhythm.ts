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

/** Vuruş başına ızgara birimi (◀ ▶ düğmeleri bir vuruş kaydırır). */
export function beatUnits(meter: Meter, unit: number): number {
  const beat = meter.unit >= 8 && meter.groups.length > 1 ? TICKS_PER_QUARTER / 2 : 1920 / meter.unit;
  return Math.max(1, Math.round(beat / unit));
}

/** Ölçü içi konumun zayıflığı: 0 = ölçü başı … 1 = en zayıf (ızgara birimi kadar ara konum). */
function weakness(meter: Meter, unit: number): number[] {
  const M = Math.round(measureTicks(meter) / unit);
  const compound = meter.unit >= 8 && meter.groups.length > 1;
  const beat = Math.max(1, beatUnits(meter, unit));
  const groups = new Set(compound ? groupBoundaries(meter).map((t) => Math.round(t / unit) % M) : meter.count % 2 === 0 && meter.count >= 4 ? [M / 2] : []);
  const half = beat % 2 === 0 ? beat / 2 : 0;
  return Array.from({ length: M }, (_, r) => {
    if (r === 0) return 0;
    if (groups.has(r)) return 0.1;
    if (r % beat === 0) return 0.2;
    if (half && r % half === 0) return 0.55;
    return 1;
  });
}

export interface Tracked {
  grid: GridNote[];
  /** İlk notadan önceki boşluk (ızgara birimi): ölçü başı. */
  downbeat: number;
  /** Çözümün toplam maliyeti (nota başına); tempo adaylarını karşılaştırmak için. */
  cost: number;
}

/**
 * Küresel ritim çözümü (Viterbi). Her notanın durumu = (ölçü içi konum, yerel tempo).
 * Geçiş maliyeti: gözlenen başlangıç aralığının seçilen süreye uyumu + tempo değişimi + konumun zayıflığı
 * (uzun notalar zayıf konumda başlarsa ek ceza: senkop seyrektir) + süre basitliği. Böylece
 * - tempo dalgalanmaları (rubato, hızlanma) adım adım izlenir, tek bir hata sonraki tüm notaları kaydırmaz;
 * - ölçü başı da aynı çözümle bulunur (ilk notanın ölçü içi konumu).
 */
export function trackGrid(notes: RawNote[], bpm: number, unit: number, meter: Meter, restMin = 2): Tracked {
  const n = notes.length;
  if (!n) return { grid: [], downbeat: 0, cost: 0 };
  const M = Math.max(1, Math.round(measureTicks(meter) / unit));
  const weak = weakness(meter, unit);
  const unitsPerBeat = TICKS_PER_QUARTER / unit;
  const u0 = (60 / bpm) * (unit / TICKS_PER_QUARTER);
  const STEP = 0.015;
  const K = 20; // ±%30
  const U = 2 * K + 1;
  const uOf = (j: number) => u0 * Math.exp((j - K) * STEP);
  const S = M * U;
  const idx = (r: number, j: number) => r * U + j;
  let cost = new Float64Array(S).fill(Infinity);
  for (let r = 0; r < M; r++) for (let j = 0; j < U; j++) cost[idx(r, j)] = 0.8 * weak[r] + 0.01 * (j - K) ** 2;
  const backS = new Int32Array(n * S).fill(-1);
  const backD = new Int16Array(n * S);
  for (let k = 0; k + 1 < n; k++) {
    const obs = notes[k + 1].on - notes[k].on;
    const sigma = 0.035 + 0.05 * obs;
    const next = new Float64Array(S).fill(Infinity);
    for (let r = 0; r < M; r++)
      for (let j = 0; j < U; j++) {
        const c0 = cost[idx(r, j)];
        if (c0 === Infinity) continue;
        for (let j2 = Math.max(0, j - 2); j2 <= Math.min(U - 1, j + 2); j2++) {
          const u = uOf(j2);
          const ct = c0 + 0.7 * (j2 - j) ** 2 + 0.004 * (j2 - K) ** 2;
          const x = obs / u;
          for (let d = Math.max(1, Math.floor(x) - 1); d <= Math.ceil(x) + 1; d++) {
            const e = (obs - d * u) / sigma;
            const r2 = (r + d) % M;
            const c = ct + 0.5 * e * e + 0.6 * weak[r2] + 0.5 * complexity(d, unitsPerBeat) + 0.35 * weak[r] * Math.sqrt(d / unitsPerBeat);
            const s2 = idx(r2, j2);
            if (c < next[s2]) {
              next[s2] = c;
              backS[(k + 1) * S + s2] = idx(r, j);
              backD[(k + 1) * S + s2] = d;
            }
          }
        }
      }
    cost = next;
  }
  // Son nota: bitişi (vuruşa yukarı yuvarlanmış) ölçü çizgisine denk geliyorsa ödül.
  const beat = beatUnits(meter, unit);
  const last = notes[n - 1];
  let best = 0;
  let bestC = Infinity;
  for (let s = 0; s < S; s++) {
    if (cost[s] === Infinity) continue;
    const r = Math.floor(s / U);
    const u = uOf(s % U);
    const dl = Math.max(1, Math.round((last.off - last.on) / u));
    const end = r + Math.ceil(dl / beat) * beat;
    const c = cost[s] - (end % M === 0 ? 1.2 : 0);
    if (c < bestC) {
      bestC = c;
      best = s;
    }
  }
  // Geri izleme
  const states = new Int32Array(n);
  const ds = new Int32Array(n);
  states[n - 1] = best;
  for (let k = n - 1; k > 0; k--) {
    ds[k] = backD[k * S + states[k]];
    states[k - 1] = backS[k * S + states[k]];
  }
  const at: number[] = [0];
  for (let k = 1; k < n; k++) at.push(at[k - 1] + ds[k]);
  const grid: GridNote[] = notes.map((nt, k) => {
    const u = uOf(states[k] % U);
    const nextAt = k + 1 < n ? at[k + 1] : Infinity;
    const end = at[k] + Math.max(1, Math.round((nt.off - nt.on) / u));
    let stop = Math.min(end, nextAt);
    if (nextAt !== Infinity && nextAt - stop < restMin) stop = nextAt;
    return { at: at[k], len: stop - at[k], midi: nt.midi };
  });
  return { grid, downbeat: Math.floor(states[0] / U), cost: bestC / n };
}

/**
 * Otomatik tempo: aralık tahmininin yanı sıra yarısı/iki katı da ritim çözümüyle denenir; ölçü yapısına
 * (uzun notalar güçlü zamanlarda) en iyi oturan seçilir. Böylece 3/4 valsin yarı tempoda yazılması gibi
 * "aynı aralıklar, yanlış ölçü" hataları önlenir.
 */
export function chooseTempo(notes: RawNote[], unit: number, meter: Meter): { bpm: number; tracked: Tracked } {
  const base = estimateTempo(notes, unit);
  let best: { bpm: number; tracked: Tracked; score: number } | null = null;
  for (const f of [1, 2, 0.5]) {
    const bpm = Math.round(base * f * 2) / 2;
    if (bpm < 40 || bpm > 220) continue;
    const tracked = trackGrid(notes, bpm, unit, meter);
    const score = tracked.cost + 0.35 * Math.log2(bpm / 100) ** 2 + (f === 1 ? 0 : 0.08);
    if (!best || score < best.score) best = { bpm, tracked, score };
  }
  return best!;
}
