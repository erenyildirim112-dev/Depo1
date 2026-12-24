/** Sesten nota başarı ölçümü. */
import { analyze, buildScore, DEFAULT_AUDIO_SETTINGS } from '../../../src/audio/transcribe';
import type { GridNote } from '../../../src/audio/rhythm';
import { synthesize, type Melody, type Voice } from './synth';

export interface Score {
  /** Nota dizisi doğruluğu (hizalamayla; perde dahil): eşleşen / max(gerçek, bulunan) */
  notes: number;
  /** Eşleşen notalarda süre doğruluğu */
  dur: number;
  /** Küresel konum doğruluğu: aynı ızgara noktasında aynı perde (bir kayma sonrasını bozar; en sert ölçü) */
  pos: number;
  bpm: number;
  bpmOk: boolean;
  downbeatOk: boolean;
}

interface N {
  at: number;
  len: number;
  midi: number;
}

/** Needleman–Wunsch: perdesi aynı notalar eşleşir; ekleme/silme 1 ceza. Eşleşen çiftleri döndürür. */
export function align(a: N[], b: N[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const sub = a[i - 1].midi === b[j - 1].midi ? 0 : 1.5;
      D[i][j] = Math.min(D[i - 1][j - 1] + sub, D[i - 1][j] + 1, D[i][j - 1] + 1);
    }
  const pairs: [number, number][] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const sub = a[i - 1].midi === b[j - 1].midi ? 0 : 1.5;
    if (D[i][j] === D[i - 1][j - 1] + sub) {
      if (sub === 0) pairs.push([i - 1, j - 1]);
      i--;
      j--;
    } else if (D[i][j] === D[i - 1][j] + 1) i--;
    else j--;
  }
  return pairs.reverse();
}

export function measureGrid(m: Melody, truth: { at: number; len: number; midi: number }[], grid: GridNote[], info: { bpm: number; downbeat: number }): Score {
  const T: N[] = truth.map((t) => ({ at: Math.round(t.at * 4), len: Math.round(t.len * 4), midi: t.midi }));
  const pairs = align(T, grid);
  // Süre: tempo ½/×2 bulunduysa süreler de ölçeklenir; en iyi çarpan.
  let dur = 0;
  for (const f of [1, 2, 0.5]) {
    const ok = pairs.filter(([i, j]) => grid[j].len === T[i].len * f || (i === T.length - 1 && grid[j].len >= T[i].len * f)).length;
    dur = Math.max(dur, pairs.length ? ok / T.length : 0);
  }
  // Küresel konum
  const offsets = new Set<number>();
  for (const g of grid.slice(0, 6)) for (const t of T.slice(0, 6)) offsets.add(g.at - t.at);
  let pos = 0;
  let bestOff = 0;
  for (const off of offsets) {
    const byAt = new Map(grid.map((g) => [g.at - off, g]));
    const c = T.filter((t) => byAt.get(t.at)?.midi === t.midi).length;
    if (c > pos) {
      pos = c;
      bestOff = off;
    }
  }
  const M = (m.meter.count * 16) / m.meter.unit;
  const pick = Math.round((m.pickup ?? 0) * 4);
  const truthFirstInBar = (((pick + T[0].at) % M) + M) % M;
  const g0 = grid.find((g) => g.at - bestOff === T[0].at);
  const foundFirstInBar = g0 ? (((info.downbeat + g0.at - (grid[0]?.at ?? 0)) % M) + M) % M : -1;
  return {
    notes: pairs.length / Math.max(T.length, grid.length),
    dur,
    pos: pos / T.length,
    bpm: info.bpm,
    bpmOk: Math.abs(info.bpm - m.bpm) / m.bpm < 0.06,
    downbeatOk: truthFirstInBar === foundFirstInBar,
  };
}

export function measure(m: Melody, v: Voice, seed: number): Score {
  const { samples, truth } = synthesize(m, v, seed);
  const raw = analyze(samples);
  const { grid, info } = buildScore(raw, { ...DEFAULT_AUDIO_SETTINGS, meter: m.meter });
  return measureGrid(m, truth, grid, info);
}
