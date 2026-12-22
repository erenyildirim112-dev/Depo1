import { describe, expect, it } from 'vitest';
import { durationTicks, eventTicks, measureTicks, splitInMeasure, splitSpan, TICKS_PER_WHOLE } from '../../src/model/duration';
import { d } from '../../src/model/factory';
import { METER_OPTIONS } from '../../src/model/meter';

const fmt = (ds: { base: number; dots: number }[]) => ds.map((x) => `${x.base}${'.'.repeat(x.dots)}`).join(' ');
const meter = (id: string) => METER_OPTIONS.find((o) => o.id === id)!.meter;

describe('süre birimleri', () => {
  it('tam sayı tick değerleri', () => {
    expect(durationTicks(d('1'))).toBe(TICKS_PER_WHOLE);
    expect(durationTicks(d('4'))).toBe(480);
    expect(durationTicks(d('4.'))).toBe(720);
    expect(durationTicks(d('2..'))).toBe(1680);
    expect(durationTicks(d('32'))).toBe(60);
  });

  it('triole süresi tam sayıdır', () => {
    const t = eventTicks({ dur: d('8'), tuplet: { id: 't', num: 3, numbase: 2 } });
    expect(t).toBe(160);
    expect(Number.isInteger(eventTicks({ dur: d('32'), tuplet: { id: 't', num: 3, numbase: 2 } }))).toBe(true);
  });

  it('ölçü uzunlukları', () => {
    expect(measureTicks(meter('4/4'))).toBe(1920);
    expect(measureTicks(meter('9/8'))).toBe(2160);
    expect(measureTicks(meter('7/8a'))).toBe(1680);
  });
});

describe('boşluğu eslere bölme (Finale mantığı)', () => {
  it('4/4 tam ölçü birlik', () => expect(fmt(splitSpan(0, 1920))).toBe('1'));
  it('4/4 ikinci vuruştan sonra dörtlük + ikilik', () => expect(fmt(splitSpan(480, 1440))).toBe('4 2'));
  it('3/4 boş ölçü noktalı ikilik', () => expect(fmt(splitInMeasure(meter('3/4'), 0, 1440))).toBe('2.'));
  it('6/8 gruplara göre iki noktalı dörtlük', () => expect(fmt(splitInMeasure(meter('6/8'), 0, 1440))).toBe('4. 4.'));
  it('9/8 aksak 2+2+2+3', () => expect(fmt(splitInMeasure(meter('9/8'), 0, 2160))).toBe('4 4 4 4.'));
  it('7/8 3+2+2', () => expect(fmt(splitInMeasure(meter('7/8b'), 0, 1680))).toBe('4. 4 4'));
  it('ölçü ortasından başlayan kalıntı', () => expect(fmt(splitInMeasure(meter('9/8'), 240, 1920))).toBe('8 4 4 4.'));
  it('her bölme toplamı korur', () => {
    for (const o of METER_OPTIONS) {
      const M = measureTicks(o.meter);
      for (let start = 0; start < M; start += 120) {
        const sum = splitInMeasure(o.meter, start, M - start).reduce((a, x) => a + durationTicks(x), 0);
        expect(sum, `${o.id} @${start}`).toBe(M - start);
      }
    }
  });
});
