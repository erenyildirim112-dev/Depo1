import { DOMParser } from '@xmldom/xmldom';
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { beforeAll, describe, expect, it } from 'vitest';
import { eventTicks, measureTicks } from '../../src/model/duration';
import { getEvent, setMeasureMark, toRest, writeTuplet, type Pos } from '../../src/model/edit';
import { bar, createProject, d, p } from '../../src/model/factory';
import { midiFloat } from '../../src/model/pitch';
import { rebar } from '../../src/model/rebar';
import { setLayout, staffHasNotes } from '../../src/model/staves';
import { transposeProject } from '../../src/model/transpose';
import type { MusicEvent, Project } from '../../src/model/types';
import { fromMusicXml, toMusicXml } from '../../src/io/musicxml';
import { buildTimeline, measureOrder } from '../../src/play/timeline';
import { projectToMei, projectToMeiLines } from '../../src/render/mei';
import { apply, initialEditor, keyToCommand, type Command, type EditorState } from '../../src/ui/editor';

const parse = (s: string) => new DOMParser().parseFromString(s, 'application/xml') as unknown as Document;
const evs = (pr: Project, b = 0, staff = 0) => pr.staves[staff].voices[0].bars[b].events;
const total = (es: MusicEvent[]) => es.reduce((a, e) => a + eventTicks(e), 0);

function run(pr: Project, cmds: Command[], ed0?: EditorState) {
  let st = { project: pr, ed: ed0 ?? { ...initialEditor(pr), active: true } };
  for (const c of cmds) st = apply(st.project, st.ed, c);
  return st;
}

describe('triole', () => {
  it('ilk nota grubu açar, sonrakiler grubun yerlerini doldurur, ölçü hep tam kalır', () => {
    let pr = createProject({ measures: 1 });
    let pos: Pos = { bar: 0, tick: 0 };
    for (const n of ['C5', 'D5', 'E5']) {
      const r = writeTuplet(pr, pos, { kind: 'note', pitches: [p(n)], dur: d('8') })!;
      pr = r.project;
      pos = r.next;
    }
    const es = evs(pr);
    expect(es.slice(0, 3).map((e) => (e.kind === 'note' ? e.pitches[0].step : 'r'))).toEqual(['C', 'D', 'E']);
    expect(new Set(es.slice(0, 3).map((e) => e.tuplet?.id)).size).toBe(1);
    expect(es[0].tuplet).toMatchObject({ num: 3, numbase: 2 });
    expect(total(es)).toBe(measureTicks(pr.meter));
    expect(pos).toEqual({ bar: 0, tick: 480 });
    // Gruptaki bir nota silinince grup bozulmaz.
    const r = toRest(pr, { bar: 0, tick: 160 });
    expect(evs(r).slice(0, 3).map((e) => e.kind)).toEqual(['note', 'rest', 'note']);
    expect(evs(r)[1].tuplet?.id).toBe(es[0].tuplet?.id);
  });

  it('ölçüye sığmayan triole yazılmaz; üzerine düz nota yazılınca grup ese döner', () => {
    const pr = createProject({ measures: 1 });
    expect(writeTuplet(pr, { bar: 0, tick: 1440 }, { kind: 'note', pitches: [p('C5')], dur: d('2') })).toBeNull();
    const t = writeTuplet(pr, { bar: 0, tick: 0 }, { kind: 'note', pitches: [p('C5')], dur: d('4') })!.project;
    expect(evs(t)[0].tuplet).toBeDefined();
    const st = run(t, [{ type: 'tap', pos: { bar: 0, tick: 0 }, pitch: p('G4'), select: false }, { type: 'duration', base: 2 }, { type: 'write' }]);
    expect(evs(st.project).some((e) => e.tuplet)).toBe(false);
    expect(total(evs(st.project))).toBe(1920);
  });

  it('editörde T ile triole kipi; Do Re Mi yazılır, sonra düz yazmaya dönülür', () => {
    const pr = createProject({ measures: 2 });
    expect(keyToCommand({ key: 't', shiftKey: false, metaKey: false, ctrlKey: false, altKey: false })).toEqual({ type: 'tuplet' });
    const st = run(pr, [
      { type: 'duration', base: 8 },
      { type: 'tuplet' },
      { type: 'letter', step: 'C' },
      { type: 'letter', step: 'D' },
      { type: 'letter', step: 'E' },
      { type: 'tuplet' },
      { type: 'letter', step: 'F' },
    ]);
    const es = evs(st.project);
    expect(es.filter((e) => e.tuplet)).toHaveLength(3);
    expect(es[3]).toMatchObject({ kind: 'note', dur: { base: 8, dots: 0 } });
    expect(es[3].tuplet).toBeUndefined();
    expect(st.ed.pos).toEqual({ bar: 0, tick: 720 });
  });

  it('rebar triole grubunu bölmez', () => {
    let pr = createProject({ measures: 1 });
    pr = writeTuplet(pr, { bar: 0, tick: 0 }, { kind: 'note', pitches: [p('C5')], dur: d('4') })!.project;
    const r = rebar(pr, { count: 3, unit: 4, groups: [1, 1, 1] });
    expect(r.staves[0].voices[0].bars.every((b) => total(b.events) === 1440)).toBe(true);
    expect(evs(r).filter((e) => e.tuplet)).toHaveLength(3);
  });
});

describe('artikülasyon ve dinamik', () => {
  it('işaret az önce yazılan notaya konur; ikinci basış kaldırır', () => {
    const pr = createProject({ measures: 1 });
    let st = run(pr, [{ type: 'letter', step: 'C' }, { type: 'artic', value: 'stacc' }, { type: 'artic', value: 'acc' }, { type: 'dynamic', value: 'mf' }]);
    expect(evs(st.project)[0]).toMatchObject({ artic: ['stacc', 'acc'], dyn: 'mf' });
    st = run(st.project, [{ type: 'artic', value: 'stacc' }, { type: 'dynamic', value: 'mf' }], st.ed);
    expect(evs(st.project)[0].artic).toEqual(['acc']);
    expect(evs(st.project)[0].dyn).toBeUndefined();
  });

  it('süre değişince işaretler korunur; esde yalnız fermata', () => {
    const pr = createProject({ measures: 1 });
    let st = run(pr, [{ type: 'letter', step: 'C' }, { type: 'artic', value: 'ten' }]);
    st = run(st.project, [{ type: 'tap', pos: { bar: 0, tick: 0 }, pitch: p('C5'), select: true }, { type: 'duration', base: 2 }], st.ed);
    expect(evs(st.project)[0]).toMatchObject({ dur: { base: 2 }, artic: ['ten'] });
    const r = run(st.project, [{ type: 'tap', pos: { bar: 0, tick: 960 }, pitch: p('C5'), select: false }, { type: 'artic', value: 'stacc' }, { type: 'artic', value: 'ferm' }]);
    expect(getEvent(r.project, { bar: 0, tick: 960 })?.e.artic).toEqual(['ferm']);
  });

  it('çalma: dinamik vuruş gücünü, staccato süreyi, fermata zamanı değiştirir', () => {
    const pr = createProject({ measures: 1 });
    pr.staves[0].voices[0].bars = [bar([['C5', '4', { dyn: 'pp' }], ['D5', '4', { dyn: 'ff' }], ['E5', '4', { artic: ['stacc'] }], ['F5', '4', { artic: ['ferm'] }]])];
    const tl = buildTimeline(pr);
    expect(tl.notes[0].velocity).toBeLessThan(tl.notes[1].velocity);
    expect(tl.notes[2].len).toBe(240);
    expect(tl.notes[3]).toMatchObject({ at: 1440, len: 960 });
    expect(tl.total).toBe(1920 + 480);
  });
});

describe('volta, D.C., D.S., Coda (çalma sırası)', () => {
  const make = (n: number, marks: [number, Partial<Project['measures'][number]>][]) => {
    const pr = createProject({ measures: n });
    for (const [i, m] of marks) pr.measures[i] = { ...pr.measures[i], ...m };
    return pr;
  };

  it('1. ve 2. son', () => {
    const pr = make(4, [[1, { ending: 1, right: 'repeat-end' }], [2, { ending: 2 }]]);
    expect(measureOrder(pr)).toEqual([0, 1, 0, 2, 3]);
  });

  it('tekrar başıyla volta', () => {
    const pr = make(5, [[1, { left: 'repeat-start' }], [2, { ending: 1, right: 'repeat-end' }], [3, { ending: 2 }]]);
    expect(measureOrder(pr)).toEqual([0, 1, 2, 1, 3, 4]);
  });

  it('D.C. al Fine', () => {
    const pr = make(4, [[1, { jump: 'fine' }], [3, { jump: 'dc-fine' }]]);
    expect(measureOrder(pr)).toEqual([0, 1, 2, 3, 0, 1]);
  });

  it('D.S. al Coda', () => {
    const pr = make(6, [[1, { sign: 'segno' }], [2, { jump: 'to-coda' }], [3, { jump: 'ds-coda' }], [4, { sign: 'coda' }]]);
    expect(measureOrder(pr)).toEqual([0, 1, 2, 3, 1, 2, 4, 5]);
  });

  it('D.C. dönüşünde tekrar yapılmaz, son volta çalınır', () => {
    const pr = make(4, [[0, { ending: 1, right: 'repeat-end' }], [1, { ending: 2 }], [2, { jump: 'dc' }]]);
    // 0 (1. son) → başa → 1 (2. son) → 2 (D.C.) → başa → 1 (son volta) → 2 → 3
    expect(measureOrder(pr)).toEqual([0, 1, 2, 1, 2, 3]);
  });

  it('setMeasureMark aynı değerle kaldırır', () => {
    let pr = createProject({ measures: 2 });
    pr = setMeasureMark(pr, 0, 'ending', 1);
    expect(pr.measures[0].ending).toBe(1);
    pr = setMeasureMark(pr, 0, 'ending', 1);
    expect('ending' in pr.measures[0]).toBe(false);
  });
});

describe('koma işaretleri (AEU)', () => {
  it('koma az önce yazılan notaya konur; çalmada kesirli perde', () => {
    const pr = createProject({ measures: 1 });
    const st = run(pr, [{ type: 'letter', step: 'B' }, { type: 'koma', aeu: -1 }]);
    const e = evs(st.project)[0];
    expect(e.kind === 'note' && e.pitches[0]).toMatchObject({ step: 'B', alter: 0, aeu: -1 });
    expect(midiFloat({ step: 'B', octave: 4, alter: 0, aeu: -1 })).toBeCloseTo(71 - 12 / 53, 5);
    expect(buildTimeline(st.project).notes[0].midi[0]).toBeCloseTo(71 - 12 / 53, 5);
    // ♯ basınca koma kalkar
    const r = run(st.project, [{ type: 'accidental', alter: 1 }], st.ed);
    const e2 = evs(r.project)[0];
    expect(e2.kind === 'note' && e2.pitches[0]).toEqual({ step: 'B', octave: 4, alter: 1 });
  });

  it('transpoze koma işaretini korur', () => {
    const pr = createProject({ measures: 1 });
    pr.staves[0].voices[0].bars = [bar([['B4', '1']])];
    const e0 = pr.staves[0].voices[0].bars[0].events[0];
    if (e0.kind === 'note') e0.pitches = [{ step: 'B', octave: 4, alter: 0, aeu: -1 }];
    const up = evs(transposeProject(pr, 2))[0];
    expect(up.kind === 'note' && up.pitches[0]).toMatchObject({ step: 'C', octave: 5, alter: 0, aeu: 4 }); // Si–Do 4 koma: Do bakiye diyez
    const down = evs(transposeProject(pr, -2))[0]; // La majöre: Si𝄫¹ değil La koma bemol
    expect(down.kind === 'note' && down.pitches[0]).toMatchObject({ step: 'A', octave: 4, alter: 0, aeu: -1 });
  });

  it('MEI: AEU değiştiricisi ve ölçü içi takip', () => {
    const pr = createProject({ measures: 1 });
    pr.staves[0].voices[0].bars = [{ events: [...bar([['F4', '4'], ['F4', '4'], ['F4', '2']]).events] }];
    const es = pr.staves[0].voices[0].bars[0].events;
    (es[0] as { pitches: object[] }).pitches = [{ step: 'F', octave: 4, alter: 0, aeu: 4 }];
    (es[1] as { pitches: object[] }).pitches = [{ step: 'F', octave: 4, alter: 0, aeu: 4 }];
    const mei = projectToMei(pr);
    expect(mei.match(/accid="bs"/g)).toHaveLength(1);
    expect(mei.match(/accid="n"/g)).toHaveLength(1);
  });
});

describe('piyano (iki porte)', () => {
  it('düzen değişimi; düzenleme ve ölçü ekleme iki portede birlikte', () => {
    let pr = setLayout(createProject({ measures: 2 }), 'piano');
    expect(pr.staves.map((s) => s.clef)).toEqual(['G', 'F']);
    const st = run(pr, [{ type: 'staff', staff: 1 }, { type: 'letter', step: 'C' }, { type: 'right' }, { type: 'right' }, { type: 'right' }, { type: 'right' }, { type: 'right' }, { type: 'right' }]);
    pr = st.project;
    expect(st.ed.pos.staff).toBe(1);
    const e = evs(pr, 0, 1)[0];
    expect(e.kind === 'note' && e.pitches[0].octave).toBeLessThan(4);
    expect(evs(pr, 0, 0).every((x) => x.kind === 'rest')).toBe(true);
    expect(pr.staves[0].voices[0].bars.length).toBe(pr.staves[1].voices[0].bars.length);
    expect(pr.measures.length).toBe(pr.staves[1].voices[0].bars.length);
    expect(staffHasNotes(pr, 1)).toBe(true);
    expect(setLayout(pr, 'single').staves).toHaveLength(1);
  });

  it('çalma iki porteyi birlikte çalar; transpoze ve ölçüle iki porteye uygulanır', () => {
    const pr = setLayout(createProject({ measures: 1 }), 'piano');
    pr.staves[0].voices[0].bars = [bar([['E5', '1']])];
    pr.staves[1].voices[0].bars = [bar([['C3', '1']])];
    expect(buildTimeline(pr).notes.map((n) => n.midi[0]).sort()).toEqual([48, 76]);
    const t = transposeProject(pr, 2);
    const low = evs(t, 0, 1)[0];
    expect(low.kind === 'note' && low.pitches[0]).toMatchObject({ step: 'D', octave: 3 });
    const r = rebar(pr, { count: 2, unit: 4, groups: [1, 1] });
    expect(r.staves[1].voices[0].bars).toHaveLength(2);
  });
});

describe('çizim ve MusicXML', () => {
  let tk: VerovioToolkit;
  beforeAll(async () => {
    tk = new VerovioToolkit(await createVerovioModule({ printErr: () => {} } as never));
  });

  function full(): Project {
    let pr = setLayout(createProject({ title: 'Tam', measures: 4 }), 'piano');
    pr.system = 'aeu';
    pr.staves[0].voices[0].bars[0] = bar([['C5', '4', { artic: ['stacc', 'acc'], dyn: 'mf' }], ['D5', '4', { artic: ['ferm'] }], ['E5', '2', { dyn: 'cresc' }]]);
    pr = writeTuplet(pr, { bar: 1, tick: 0 }, { kind: 'note', pitches: [p('G4')], dur: d('8') })!.project;
    const e = pr.staves[0].voices[0].bars[0].events[1];
    if (e.kind === 'note') e.pitches = [{ step: 'D', octave: 5, alter: 0, aeu: -5 }];
    pr.staves[1].voices[0].bars[0] = bar([['C3', '2'], ['G2', '2', { artic: ['ten'] }]]);
    pr.measures[0] = { ...pr.measures[0], sign: 'segno' };
    pr.measures[1] = { ...pr.measures[1], ending: 1, right: 'repeat-end' };
    pr.measures[2] = { ...pr.measures[2], ending: 2, jump: 'ds-fine' };
    pr.measures[3] = { ...pr.measures[3], jump: 'fine', right: 'end' };
    return pr;
  }

  it('MEI Verovio ile hatasız çizilir (satır satır da)', () => {
    const pr = full();
    const mei = projectToMei(pr);
    for (const s of ['<ending', 'repeatMark', 'func="segno"', 'accid="kmf"', 'artic="stacc acc"', '<dynam', '<fermata', 'symbol="brace"', 'D.S. al Fine', '<tuplet']) expect(mei).toContain(s);
    expect(tk.loadData(mei)).toBeTruthy();
    const svg = tk.renderToSVG(1);
    for (const c of ['ending', 'dynam', 'fermata', 'repeatMark', 'dir', 'tuplet']) expect(svg).toContain(`class="${c}`);
    for (const line of projectToMeiLines(pr, 2)) expect(tk.loadData(line.mei)).toBeTruthy();
  });

  it('MusicXML gidiş-dönüş: iki porte, işaretler, volta, yönlendirmeler, koma', () => {
    const pr = full();
    const r = fromMusicXml(toMusicXml(pr), parse);
    expect(r.warnings).toEqual([]);
    const q = r.project;
    expect(q.staves.map((s) => s.clef)).toEqual(['G', 'F']);
    expect(q.measures.map((m) => [m.ending, m.sign, m.jump, m.right])).toEqual(pr.measures.map((m) => [m.ending, m.sign, m.jump, m.right]));
    const strip = (x: Project) =>
      x.staves.map((s) =>
        s.voices[0].bars.map((b) =>
          b.events.map((e) => ({ k: e.kind, d: e.dur, t: e.tuplet ? [e.tuplet.num, e.tuplet.numbase] : null, a: e.artic ?? null, y: e.dyn ?? null, p: e.kind === 'note' ? e.pitches : null })),
        ),
      );
    expect(strip(q)).toEqual(strip(pr));
  });
});
