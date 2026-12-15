import type { Meter } from './types';

export interface MeterOption {
  id: string;
  label: string;
  meter: Meter;
}

const m = (count: number, unit: number, groups: number[]): Meter => ({ count, unit, groups });

/** Tarifteki usuller; aksak usullerde gruplama seçilebilir. */
export const METER_OPTIONS: MeterOption[] = [
  { id: '4/4', label: '4/4', meter: m(4, 4, [1, 1, 1, 1]) },
  { id: '3/4', label: '3/4', meter: m(3, 4, [1, 1, 1]) },
  { id: '2/4', label: '2/4', meter: m(2, 4, [1, 1]) },
  { id: '2/2', label: '2/2', meter: m(2, 2, [1, 1]) },
  { id: '6/8', label: '6/8', meter: m(6, 8, [3, 3]) },
  { id: '12/8', label: '12/8', meter: m(12, 8, [3, 3, 3, 3]) },
  { id: '9/8', label: '9/8 aksak (2+2+2+3)', meter: m(9, 8, [2, 2, 2, 3]) },
  { id: '7/8a', label: '7/8 (2+2+3)', meter: m(7, 8, [2, 2, 3]) },
  { id: '7/8b', label: '7/8 (3+2+2)', meter: m(7, 8, [3, 2, 2]) },
  { id: '5/8a', label: '5/8 (2+3)', meter: m(5, 8, [2, 3]) },
  { id: '5/8b', label: '5/8 (3+2)', meter: m(5, 8, [3, 2]) },
  { id: '10/8', label: '10/8 (3+2+2+3)', meter: m(10, 8, [3, 2, 2, 3]) },
];

export function meterId(x: Meter): string {
  const found = METER_OPTIONS.find(
    (o) => o.meter.count === x.count && o.meter.unit === x.unit && o.meter.groups.join() === x.groups.join(),
  );
  return found?.id ?? `${x.count}/${x.unit}`;
}

export function isValidMeter(x: Meter): boolean {
  return x.count > 0 && [1, 2, 4, 8, 16].includes(x.unit) && x.groups.reduce((a, b) => a + b, 0) === x.count;
}
