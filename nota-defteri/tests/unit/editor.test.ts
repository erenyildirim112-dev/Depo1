import { describe, expect, it } from 'vitest';
import { createProject, invalidBars, p } from '../../src/model/factory';
import { pitchLabel } from '../../src/model/pitch';
import type { MusicEvent, Project } from '../../src/model/types';
import { apply, initialEditor, keyToCommand, type Command, type EditorState } from '../../src/ui/editor';

const show = (e: MusicEvent) =>
  `${e.kind === 'rest' ? 'r' : e.pitches.map((x) => pitchLabel(x)).join('+')}${e.dur.base}${'.'.repeat(e.dur.dots)}${e.kind === 'note' && e.tieNext ? '~' : ''}`;
const barStr = (pr: Project, i: number) => pr.staves[0].voices[0].bars[i].events.map(show).join(' ');

function run(pr: Project, keys: string, ed?: EditorState) {
  let st = { project: pr, ed: ed ?? initialEditor(pr) };
  for (const tok of keys.split(' ').filter(Boolean)) {
    const [key, shift] = tok === 'S-Up' ? ['ArrowUp', true] : tok === 'S-Down' ? ['ArrowDown', true] : [tok, false];
    const cmd = keyToCommand({ key, shiftKey: shift, metaKey: false, ctrlKey: false, altKey: false }) as Command;
    expect(cmd, tok).not.toBeNull();
    st = apply(st.project, st.ed, cmd);
  }
  return st;
}

describe('klavyeyle nota girişi', () => {
  it('imleç orta çizgide başlar; Enter yazar ve ilerler; ▲▼ perdeyi değiştirir', () => {
    const { project, ed } = run(createProject({ measures: 2 }), 'Enter ArrowUp Enter ArrowDown ArrowDown Enter');
    expect(barStr(project, 0)).toBe('Si44 Do54 La44 r4');
    expect(ed.pos).toEqual({ bar: 0, tick: 1440 });
  });

  it('süre tuşları (tarif eşlemesi), nokta ve es', () => {
    const { project } = run(createProject({ measures: 1 }), '4 c d 1 . e 4 f');
    // Sekizlik Do, sekizlik Re, noktalı dörtlük Mi, sekizlik Fa = 3 vuruş; kalan dörtlük es.
    expect(barStr(project, 0)).toBe('Do58 Re58 Mi54. Fa58 r4');
    const r = run(createProject({ measures: 1 }), '2 0 1 c');
    expect(barStr(r.project, 0)).toBe('r2 Si44 r4'.replace('Si44', 'Do54'));
  });

  it('harfler imlece en yakın oktavda yazar; Shift+▲ oktav', () => {
    const { project } = run(createProject({ measures: 1 }), 'S-Up c S-Down S-Down g a b');
    // İmleç Si4 → Shift+▲ Si5 → c: Do6; iki oktav aşağı Do4 → g en yakın: Sol3.
    expect(barStr(project, 0)).toBe('Do64 Sol34 La34 Si34');
  });

  it('+ - = değiştiriciler; ⌫ önceki notayı siler', () => {
    const { project } = run(createProject({ measures: 1 }), 'f + b - Enter Backspace');
    // + / − az önce yazılan notaya uygulanır; Enter imlecin (artık Si♭) perdesini yazar; ⌫ onu siler.
    expect(barStr(project, 0)).toBe('Fa♯44 Si♭44 r2');
    const r = run(createProject({ measures: 1 }), 'ArrowUp + Enter');
    expect(barStr(r.project, 0)).toBe('Do♯54 r4 r2');
  });

  it('seçili nota: ▲▼ perde, rakam süre, ⌫ sil, Esc seçimi bırakır', () => {
    let st = run(createProject({ measures: 1 }), 'c d e f');
    st = { ...st, ...apply(st.project, st.ed, { type: 'tap', pos: { bar: 0, tick: 480 }, pitch: p('D5'), select: true }) };
    expect(st.ed.selected).toBe(true);
    st = run(st.project, 'ArrowUp 2', st.ed);
    expect(barStr(st.project, 0)).toBe('Do54 Mi52 Fa54');
    st = run(st.project, 'ArrowRight', st.ed);
    expect(st.ed.selected && st.ed.pos).toEqual({ bar: 0, tick: 1440 });
    st = run(st.project, 'Backspace', st.ed);
    expect(barStr(st.project, 0)).toBe('Do54 Mi52 r4');
    expect(st.ed.selected).toBe(false);
    expect(st.ed.active).toBe(true);
    // Seçiliyken Esc yalnız seçimi bırakır; ikinci Esc imleci kapatır.
    st = apply(st.project, { ...st.ed, selected: true, pos: { bar: 0, tick: 0 } }, { type: 'escape' });
    expect(st.ed).toMatchObject({ selected: false, active: true });
    st = run(st.project, 'Escape', st.ed);
    expect(st.ed.active).toBe(false);
  });

  it('en sonda ▶ yeni ölçü ekler; 8 ölçü yazılınca tüm ölçüler tam', () => {
    let st = run(createProject({ measures: 1 }), 'ArrowRight');
    expect(st.project.measures).toHaveLength(2);
    st = run(createProject({ measures: 1 }), Array.from({ length: 32 }, (_, i) => 'cdefgab'[i % 7]).join(' '));
    expect(st.project.measures.length).toBe(9);
    expect(invalidBars(st.project)).toEqual([]);
    expect(st.ed.pos).toEqual({ bar: 8, tick: 0 });
  });

  it('dokunma: boş yere imleç, notaya seçim', () => {
    const pr = run(createProject({ measures: 1 }), 'c').project;
    const ed = initialEditor(pr);
    const a = apply(pr, ed, { type: 'tap', pos: { bar: 0, tick: 480 }, pitch: p('G4'), select: false });
    expect(a.ed).toMatchObject({ active: true, selected: false, pos: { bar: 0, tick: 480 } });
    expect(pitchLabel(a.ed.pitch)).toBe('Sol4');
    const b = apply(pr, ed, { type: 'tap', pos: { bar: 0, tick: 0 }, pitch: p('G4'), select: true });
    expect(b.ed.selected).toBe(true);
    expect(pitchLabel(b.ed.pitch)).toBe('Do5');
  });
});
