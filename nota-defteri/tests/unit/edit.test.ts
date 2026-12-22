import { describe, expect, it } from 'vitest';
import { eventTicks, measureTicks } from '../../src/model/duration';
import {
  changeDuration, clampPos, insertMeasure, moveLeft, moveRight, setBarline, setPitches, setText, toggleTie, toRest, writeAt,
} from '../../src/model/edit';
import { createProject, d, invalidBars, p } from '../../src/model/factory';
import { METER_OPTIONS } from '../../src/model/meter';
import { nearestOctave, pitchLabel, stepPitch } from '../../src/model/pitch';
import { sampleProject } from '../../src/model/sample';
import type { MusicEvent, Project } from '../../src/model/types';

const meter = (id: string) => METER_OPTIONS.find((o) => o.id === id)!.meter;
const bars = (pr: Project) => pr.staves[0].voices[0].bars;
const show = (e: MusicEvent) =>
  `${e.kind === 'rest' ? 'r' : e.pitches.map((x) => pitchLabel(x)).join('+')}${e.dur.base}${'.'.repeat(e.dur.dots)}${e.kind === 'note' && e.tieNext ? '~' : ''}`;
const barStr = (pr: Project, i: number) => bars(pr)[i].events.map(show).join(' ');
const N = (spec: string, dur = '4') => ({ kind: 'note' as const, pitches: [p(spec)], dur: d(dur) });

describe('esin yerine yazma', () => {
  it('boş 4/4 ölçüye dörtlük: kalan süre es', () => {
    const pr = createProject({ measures: 2 });
    const { project, next } = writeAt(pr, { bar: 0, tick: 0 }, N('C5'));
    expect(barStr(project, 0)).toBe('Do54 r4 r2');
    expect(next).toEqual({ bar: 0, tick: 480 });
    expect(invalidBars(project)).toEqual([]);
  });

  it('art arda yazma imleci ilerletir; ölçü dolunca sonraki ölçüye geçer', () => {
    let pr = createProject({ measures: 2 });
    let pos = { bar: 0, tick: 0 };
    for (const s of ['C5', 'D5', 'E5', 'F5', 'G5']) ({ project: pr, next: pos } = writeAt(pr, pos, N(s)));
    expect(barStr(pr, 0)).toBe('Do54 Re54 Mi54 Fa54');
    expect(barStr(pr, 1)).toBe('Sol54 r4 r2');
    expect(pos).toEqual({ bar: 1, tick: 480 });
  });

  it('ölçüyü aşan nota bağla bölünür ve sonraki ölçüye taşar', () => {
    const pr = createProject({ measures: 2 });
    const { project, next } = writeAt(pr, { bar: 0, tick: 1440 }, N('A4', '2'));
    expect(barStr(project, 0)).toBe('r2. La44~');
    expect(barStr(project, 1)).toBe('La44 r4 r2');
    expect(next).toEqual({ bar: 1, tick: 480 });
    expect(invalidBars(project)).toEqual([]);
  });

  it('eserin sonunda yazınca yeni ölçü açılır (bitiş çizgisi sona taşınır)', () => {
    const pr = createProject({ measures: 1 });
    const { project, next } = writeAt(pr, { bar: 0, tick: 0 }, N('C5', '1'));
    expect(project.measures).toHaveLength(2);
    expect(project.measures.map((m) => m.right)).toEqual(['single', 'end']);
    expect(next).toEqual({ bar: 1, tick: 0 });
  });

  it('notanın ortasına yazma: baştaki parça kalır, kalan es olur', () => {
    let pr = createProject({ measures: 1 });
    pr = writeAt(pr, { bar: 0, tick: 0 }, N('C5', '1')).project;
    pr = writeAt(pr, { bar: 0, tick: 960 }, N('E5', '4')).project;
    expect(barStr(pr, 0)).toBe('Do52 Mi54 r4');
  });

  it('noktalı nota ve es yazma', () => {
    let pr = createProject({ measures: 1 });
    pr = writeAt(pr, { bar: 0, tick: 0 }, N('G4', '4.')).project;
    pr = writeAt(pr, { bar: 0, tick: 720 }, N('A4', '8')).project;
    pr = writeAt(pr, { bar: 0, tick: 960 }, { kind: 'rest', dur: d('4') }).project;
    expect(barStr(pr, 0)).toBe('Sol44. La48 r2');
    expect(invalidBars(pr)).toEqual([]);
  });

  it('9/8 aksakta kalan es gruplara göre bölünür', () => {
    const pr = createProject({ measures: 1, meter: meter('9/8') });
    const { project } = writeAt(pr, { bar: 0, tick: 0 }, N('D5', '8'));
    expect(barStr(project, 0)).toBe('Re58 r8 r4 r4 r4.');
  });

  it('her yazımdan sonra tüm ölçüler tam (rastgele sınama)', () => {
    let pr = createProject({ measures: 4, meter: meter('7/8a') });
    const durs = ['1', '2', '4', '8', '16', '4.', '8.', '2.'];
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n);
    for (let i = 0; i < 300; i++) {
      const bar = rnd(bars(pr).length);
      let t = 0;
      const ticks = bars(pr)[bar].events.map((e) => ((t += eventTicks(e)), t - eventTicks(e)));
      const tick = ticks[rnd(ticks.length)];
      const spec = rnd(5) === 0 ? { kind: 'rest' as const, dur: d(durs[rnd(durs.length)]) } : N(['C4', 'G4', 'D5', 'F#5'][rnd(4)], durs[rnd(durs.length)]);
      pr = writeAt(pr, { bar, tick }, spec).project;
      expect(invalidBars(pr), `adım ${i}`).toEqual([]);
    }
    expect(bars(pr).every((b) => b.events.reduce((a, e) => a + eventTicks(e), 0) === measureTicks(pr.meter))).toBe(true);
  });
});

describe('seçili nota işlemleri', () => {
  it('perde değiştirme ve bağ', () => {
    let pr = createProject({ measures: 1 });
    pr = writeAt(pr, { bar: 0, tick: 0 }, N('C5')).project;
    pr = writeAt(pr, { bar: 0, tick: 480 }, N('C5')).project;
    pr = toggleTie(pr, { bar: 0, tick: 0 });
    expect(barStr(pr, 0)).toBe('Do54~ Do54 r2');
    pr = setPitches(pr, { bar: 0, tick: 480 }, [p('D5')]);
    // Perde değişince bağ anlamsızlaşır ve kalkar.
    expect(barStr(pr, 0)).toBe('Do54 Re54 r2');
  });

  it('süre kısalınca es kalır, uzayınca sonrakinin üzerine yazar', () => {
    let pr = createProject({ measures: 1 });
    for (const [t, s] of [[0, 'C5'], [480, 'D5'], [960, 'E5'], [1440, 'F5']] as const) pr = writeAt(pr, { bar: 0, tick: t }, N(s)).project;
    pr = changeDuration(pr, { bar: 0, tick: 0 }, d('8'));
    expect(barStr(pr, 0)).toBe('Do58 r8 Re54 Mi54 Fa54');
    pr = changeDuration(pr, { bar: 0, tick: 960 }, d('2'));
    expect(barStr(pr, 0)).toBe('Do58 r8 Re54 Mi52');
  });

  it('sil: nota ese döner, akor sembolü kalır', () => {
    let pr = createProject({ measures: 1 });
    pr = writeAt(pr, { bar: 0, tick: 0 }, { ...N('A4'), extra: { chord: 'Am' } }).project;
    pr = toRest(pr, { bar: 0, tick: 0 });
    expect(barStr(pr, 0)).toBe('r4 r4 r2');
    expect(bars(pr)[0].events[0].chord).toBe('Am');
  });

  it('akor ve söz', () => {
    let pr = createProject({ measures: 1 });
    pr = writeAt(pr, { bar: 0, tick: 0 }, N('A4')).project;
    pr = setText(pr, { bar: 0, tick: 0 }, 'chord', 'Am7');
    pr = setText(pr, { bar: 0, tick: 0 }, 'lyric', 'Gü-');
    expect(bars(pr)[0].events[0]).toMatchObject({ chord: 'Am7', lyric: 'Gü-' });
    pr = setText(pr, { bar: 0, tick: 0 }, 'chord', '');
    expect(bars(pr)[0].events[0].chord).toBeUndefined();
  });
});

describe('imleç ve ölçüler', () => {
  it('sağ/sol olay başlarında gezer, sonda ölçü ekler', () => {
    const pr = sampleProject();
    let r = moveRight(pr, { bar: 0, tick: 0 });
    expect(r.pos).toEqual({ bar: 0, tick: 480 });
    r = moveRight(pr, { bar: 0, tick: 1680 });
    expect(r.pos).toEqual({ bar: 1, tick: 0 });
    expect(moveLeft(pr, { bar: 1, tick: 0 })).toEqual({ bar: 0, tick: 1680 });
    expect(moveLeft(pr, { bar: 0, tick: 0 })).toEqual({ bar: 0, tick: 0 });
    const end = moveRight(pr, { bar: 7, tick: 960 });
    expect(end.project.measures).toHaveLength(9);
    expect(end.pos).toEqual({ bar: 8, tick: 0 });
    expect(end.project.measures[8].right).toBe('end');
  });

  it('ölçü ekleme ve çizgiler', () => {
    let pr = createProject({ measures: 2 });
    pr = insertMeasure(pr, 0);
    expect(pr.measures).toHaveLength(3);
    expect(bars(pr)).toHaveLength(3);
    pr = setBarline(pr, 0, 'repeat-end');
    pr = setBarline(pr, 1, 'repeat-start');
    expect(pr.measures[0].right).toBe('repeat-end');
    expect(pr.measures[1].left).toBe('repeat-start');
  });

  it('geçersiz konumu en yakın olay başına oturtur', () => {
    const pr = createProject({ measures: 2 });
    expect(clampPos(pr, { bar: 9, tick: 700 })).toEqual({ bar: 1, tick: 0 });
  });
});

describe('perde yardımcıları', () => {
  it('basamak ve oktav', () => {
    expect(pitchLabel(stepPitch(p('E4'), 1, 1))).toBe('Fa♯4');
    expect(pitchLabel(stepPitch(p('B4'), 1, 0))).toBe('Do5');
    expect(pitchLabel(stepPitch(p('Bb4'), 7, -1))).toBe('Si♭5');
  });
  it('harfi en yakın oktavda verir', () => {
    expect(pitchLabel(nearestOctave('C', p('A4'), 0))).toBe('Do5');
    expect(pitchLabel(nearestOctave('F', p('A4'), 0))).toBe('Fa4');
    expect(pitchLabel(nearestOctave('B', p('C5'), -1))).toBe('Si♭4');
  });
});
