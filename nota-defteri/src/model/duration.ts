import type { DurBase, Duration, Meter, MusicEvent } from './types';

export const TICKS_PER_WHOLE = 1920;
export const TICKS_PER_QUARTER = TICKS_PER_WHOLE / 4;

export const DUR_BASES: DurBase[] = [1, 2, 4, 8, 16, 32, 64];

/** Noktasız/noktalı süre değerinin tick karşılığı (tuplet hariç). */
export function durationTicks(d: Duration): number {
  const base = TICKS_PER_WHOLE / d.base;
  let total = base;
  let add = base;
  for (let i = 0; i < d.dots; i++) {
    add /= 2;
    total += add;
  }
  return total;
}

/** Olayın gerçek süresi (tuplet oranı dahil). */
export function eventTicks(e: Pick<MusicEvent, 'dur' | 'tuplet'>): number {
  const t = durationTicks(e.dur);
  return e.tuplet ? (t * e.tuplet.numbase) / e.tuplet.num : t;
}

export function measureTicks(m: Meter): number {
  return (TICKS_PER_WHOLE / m.unit) * m.count;
}

/** Ölçü içindeki vuruş grubu sınırları (tick, 0 hariç, ölçü sonu dahil). */
export function groupBoundaries(m: Meter): number[] {
  const unit = TICKS_PER_WHOLE / m.unit;
  const out: number[] = [];
  let acc = 0;
  for (const g of m.groups) {
    acc += g * unit;
    out.push(acc);
  }
  return out;
}

/** Tüm standart değerler (noktasız ve tek noktalı), büyükten küçüğe. */
const CANDIDATES: Duration[] = DUR_BASES.flatMap((base) => [
  { base, dots: 1 as const },
  { base, dots: 0 as const },
])
  .filter((d) => !(d.base === 64 && d.dots === 1))
  .sort((a, b) => durationTicks(b) - durationTicks(a));

/**
 * `start` konumundan başlayan `length` tick'lik boşluğu standart sürelere böler.
 * Finale'deki gibi değerler vuruşa hizalanır: bir değer ancak başladığı konum kendi
 * (noktasız) değerinin katıysa kullanılır; noktalı değerde bunun iki katı. Ör. 4/4'te ikinci vuruştan sonra
 * dörtlük + ikilik verir, noktalı ikilik vermez.
 *
 * Bölünemeyen kalıntı (standart değere uymayan çok küçük parça) atlanmaz: en küçük
 * değer kullanılır ve hata fırlatılır — model her zaman tam sayı ve geçerli kalmalı.
 */
export function splitSpan(start: number, length: number): Duration[] {
  const out: Duration[] = [];
  let pos = start;
  let rest = length;
  while (rest > 0) {
    const pick = CANDIDATES.find((d) => {
      const t = durationTicks(d);
      const plain = TICKS_PER_WHOLE / d.base;
      // Noktalı değer bir üst düzeyin vuruşunda başlamalı (4/4'te 2. vuruşta noktalı dörtlük olmaz).
      const align = d.dots ? plain * 2 : plain;
      return t <= rest && pos % align === 0;
    }) ?? CANDIDATES.find((d) => durationTicks(d) <= rest);
    if (!pick) throw new Error(`Süre bölünemedi: ${rest} tick`);
    out.push(pick);
    const t = durationTicks(pick);
    pos += t;
    rest -= t;
  }
  return out;
}

/** /8'li usullerde (6/8, 9/8, 7/8…) gruplar arasında böl; diğerlerinde vuruş hizasına güven. */
export function usesGroupSplit(m: Meter): boolean {
  return m.unit >= 8 && m.groups.length > 1;
}

/**
 * Ölçü içinde [start, start+length) aralığını, usulün gruplarına saygı göstererek böler.
 * Esleri doldurmak ve uzun notaları bağla bölmek için kullanılır.
 */
export function splitInMeasure(m: Meter, start: number, length: number): Duration[] {
  if (!usesGroupSplit(m)) return splitSpan(start, length);
  const bounds = [0, ...groupBoundaries(m)];
  const out: Duration[] = [];
  let pos = start;
  const end = start + length;
  while (pos < end) {
    const nextBound = bounds.find((b) => b > pos) ?? end;
    const segEnd = Math.min(nextBound, end);
    const segStart = bounds.filter((b) => b <= pos).pop() ?? 0;
    // Grup içinde hizalamayı grup başına göre yap (3+2+2'de 2. grup 720'den başlar).
    out.push(...splitSpan(pos - segStart, segEnd - pos));
    pos = segEnd;
  }
  return out;
}
