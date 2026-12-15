import { eventTicks, groupBoundaries, measureTicks, TICKS_PER_QUARTER, usesGroupSplit } from './duration';
import type { Bar, Meter, MusicEvent } from './types';

/** Kiriş grubu sınırları (ölçü içi tick). /8'li usullerde gruplar, diğerlerinde dörtlük vuruşlar. */
export function beamBounds(m: Meter): number[] {
  if (usesGroupSplit(m) || m.unit >= 8) return groupBoundaries(m);
  const M = measureTicks(m);
  const out: number[] = [];
  for (let t = TICKS_PER_QUARTER; t <= M; t += TICKS_PER_QUARTER) out.push(t);
  return out;
}

const beamable = (e: MusicEvent) => e.kind === 'note' && e.dur.base >= 8 && !e.tuplet;

/** Kirişle bağlanacak olay sıraları (en az iki olaylık gruplar). */
export function beamGroups(bar: Bar, m: Meter): number[][] {
  const bounds = beamBounds(m);
  const M = measureTicks(m);
  const out: number[][] = [];
  let pos = 0;
  let cur: number[] = [];
  let limit = bounds.find((b) => b > 0) ?? M;
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  bar.events.forEach((e, i) => {
    const len = eventTicks(e);
    if (!beamable(e) || pos + len > limit || pos >= limit) {
      flush();
      limit = bounds.find((b) => b > pos) ?? M;
    }
    if (beamable(e) && pos + len <= limit) cur.push(i);
    else flush();
    pos += len;
    if (pos >= limit) {
      flush();
      limit = bounds.find((b) => b > pos) ?? M;
    }
  });
  flush();
  return out;
}
