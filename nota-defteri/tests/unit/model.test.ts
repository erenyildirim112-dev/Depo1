import { describe, expect, it } from 'vitest';
import { barTicks, createProject, emptyBar, invalidBars, note, p } from '../../src/model/factory';
import { History } from '../../src/model/history';
import { METER_OPTIONS } from '../../src/model/meter';
import { keyAlter, keyName, KEY_OPTIONS, midi, pitchLabel } from '../../src/model/pitch';
import { rebar } from '../../src/model/rebar';
import { sampleProject } from '../../src/model/sample';
import type { NoteEvent, Project } from '../../src/model/types';
import { eventTicks, measureTicks } from '../../src/model/duration';

const meter = (id: string) => METER_OPTIONS.find((o) => o.id === id)!.meter;
const notes = (pr: Project) => pr.staves[0].voices[0].bars.flatMap((b) => b.events).filter((e): e is NoteEvent => e.kind === 'note');

describe('perde ve ton', () => {
  it('MIDI numaraları', () => {
    expect(midi(p('C4'))).toBe(60);
    expect(midi(p('A4'))).toBe(69);
    expect(midi(p('G#4'))).toBe(68);
    expect(midi(p('Bb3'))).toBe(58);
  });
  it('Türkçe adlar', () => {
    expect(pitchLabel(p('F#4'))).toBe('Fa♯4');
    expect(keyName({ fifths: -2, mode: 'major' })).toBe('Si♭ majör');
    expect(keyName({ fifths: 3, mode: 'minor' })).toBe('Fa♯ minör');
    expect(keyName({ fifths: 0, mode: 'minor' })).toBe('La minör');
  });
  it('tarifteki 21 ton', () => {
    expect(KEY_OPTIONS).toHaveLength(21);
    expect(KEY_OPTIONS.map((k) => k.name)).toContain('Re♭ majör');
    expect(KEY_OPTIONS.map((k) => k.name)).toContain('Do♯ minör');
  });
  it('armatür değiştiricileri', () => {
    expect(keyAlter('F', 1)).toBe(1);
    expect(keyAlter('C', 1)).toBe(0);
    expect(keyAlter('B', -1)).toBe(-1);
    expect(keyAlter('E', -2)).toBe(-1);
    expect(keyAlter('A', -2)).toBe(0);
  });
});

describe('proje', () => {
  it('yeni proje: boş ölçüler eslerle dolu, son çizgi bitiş', () => {
    const pr = createProject({ measures: 4 });
    expect(pr.measures).toHaveLength(4);
    expect(pr.measures[3].right).toBe('end');
    expect(invalidBars(pr)).toEqual([]);
    expect(pr.staves[0].voices[0].bars.every((b) => b.events.every((e) => e.kind === 'rest'))).toBe(true);
  });
  it('her usulde boş ölçü tam', () => {
    for (const o of METER_OPTIONS) expect(barTicks(emptyBar(o.meter))).toBe(measureTicks(o.meter));
  });
  it('örnek ezgi geçerli', () => {
    expect(invalidBars(sampleProject())).toEqual([]);
  });
  it('JSON gidiş-dönüş modeli korur', () => {
    const pr = sampleProject(1);
    expect(JSON.parse(JSON.stringify(pr))).toEqual(pr);
  });
});

describe('ölçüle (rebar)', () => {
  it('4/4 → 3/4: süre korunur, taşanlar bağla bölünür, ölçüler tam', () => {
    const pr = sampleProject();
    const total = (x: Project) => notes(x).reduce((a, n) => a + eventTicks(n), 0);
    const out = rebar(pr, meter('3/4'));
    expect(invalidBars(out)).toEqual([]);
    expect(total(out)).toBe(total(pr));
    expect(notes(out).some((n) => n.tieNext)).toBe(true);
    expect(out.measures[out.measures.length - 1].right).toBe('end');
    // Sözler ve akorlar kaybolmaz.
    expect(notes(out).filter((n) => n.lyric).map((n) => n.lyric)).toEqual(notes(pr).filter((n) => n.lyric).map((n) => n.lyric));
    expect(notes(out).filter((n) => n.chord).map((n) => n.chord)).toEqual(notes(pr).filter((n) => n.chord).map((n) => n.chord));
  });

  it('gidiş-dönüş: 4/4 → 9/8 → 4/4 aynı notalar', () => {
    const pr = sampleProject();
    const back = rebar(rebar(pr, meter('9/8')), meter('4/4'));
    expect(invalidBars(back)).toEqual([]);
    const sig = (x: Project) => notes(x).map((n) => `${n.pitches.map((x) => pitchLabel(x)).join()}:${eventTicks(n)}:${!!n.tieNext}`);
    expect(sig(back)).toEqual(sig(pr));
  });

  it('ölçüyü aşan uzun nota bağla bölünür', () => {
    const pr = createProject({ measures: 1 });
    pr.staves[0].voices[0].bars = [{ events: [note(p('C5'), { base: 2, dots: 1 }), note(p('D5'), { base: 2, dots: 0 }), ] }];
    // Bilerek taşmış ölçü (1.5 birlik süre) → 4/4'e ölçüle.
    const out = rebar(pr, meter('4/4'));
    expect(invalidBars(out)).toEqual([]);
    const ns = notes(out);
    expect(ns.map((n) => pitchLabel(n.pitches[0]))).toEqual(['Do5', 'Re5', 'Re5']);
    expect(ns[1].tieNext).toBe(true);
    expect(ns[2].tieNext).toBeFalsy();
  });
});

describe('geri al / yinele', () => {
  it('yığın', () => {
    const h = new History(1);
    h.push(2);
    h.push(3);
    expect(h.undo()).toBe(2);
    expect(h.undo()).toBe(1);
    expect(h.canUndo).toBe(false);
    expect(h.redo()).toBe(2);
    h.push(10);
    expect(h.canRedo).toBe(false);
    expect(h.undo()).toBe(2);
  });
  it('sınır', () => {
    const h = new History(0, 3);
    for (let i = 1; i <= 10; i++) h.push(i);
    h.undo();
    h.undo();
    h.undo();
    expect(h.canUndo).toBe(false);
    expect(h.present).toBe(7);
  });
});
