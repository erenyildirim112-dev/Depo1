/**
 * Nota girişi komutları. Klavye kısayolları ve ekran klavyesi aynı komutlara çevrilir;
 * komutlar saf fonksiyondur (birim testleri tests/unit/editor.test.ts).
 */
import {
  changeDuration, clampPos, getEvent, insertMeasure, moveLeft, moveRight, setBarline, setDynamic, setKoma, setMeasureMark, setPitches, setText,
  toggleArtic, toggleTie, toRest, writeAt, writeTuplet, type Pos, type WriteSpec,
} from '../model/edit';
import { bottomLine, fromDiatonic, nearestOctave, stepPitch } from '../model/pitch';
import { rebar } from '../model/rebar';
import type { Artic, Barline, DurBase, Duration, Dynamic, Jump, Pitch, Project, Step } from '../model/types';

export interface EditorState {
  active: boolean;
  pos: Pos;
  pitch: Pitch;
  selected: boolean;
  dur: Duration;
  /** Az önce yazılan notanın konumu: + - = ona uygulanır ("f +" → Fa♯). İmleç oynayınca silinir. */
  last: Pos | null;
  /** Triole kipi: yazılan notalar triole grubu olur. */
  tuplet?: boolean;
}

export type Command =
  | { type: 'tap'; pos: Pos; pitch: Pitch; select: boolean }
  | { type: 'up' | 'down'; octave?: boolean }
  | { type: 'left' | 'right' }
  | { type: 'write' }
  | { type: 'letter'; step: Step }
  | { type: 'duration'; base: DurBase }
  | { type: 'dot' }
  | { type: 'rest' }
  | { type: 'accidental'; alter: 1 | -1 | 0 }
  | { type: 'delete' }
  | { type: 'tie' }
  | { type: 'escape' }
  | { type: 'addMeasure' }
  | { type: 'barline'; kind: Barline }
  | { type: 'rebar' }
  | { type: 'text'; field: 'chord' | 'lyric'; value: string }
  | { type: 'tuplet' }
  | { type: 'artic'; value: Artic }
  | { type: 'dynamic'; value: Dynamic }
  | { type: 'mark'; field: 'ending'; value: number }
  | { type: 'mark'; field: 'sign'; value: 'segno' | 'coda' }
  | { type: 'mark'; field: 'jump'; value: Jump }
  | { type: 'koma'; aeu: number }
  | { type: 'staff'; staff: number };

/** Tarifteki süre tuşları: 1 dörtlük · 2 ikilik · 3 birlik · 4 sekizlik · 5 on altılık · 6 otuz ikilik. */
export const DIGIT_DURATION: Record<string, DurBase> = { '1': 4, '2': 2, '3': 1, '4': 8, '5': 16, '6': 32 };

export function initialEditor(p: Project): EditorState {
  const clef = p.staves[0].clef;
  return {
    active: false,
    pos: { bar: 0, tick: 0 },
    pitch: fromDiatonic(bottomLine(clef) + 4, p.key.fifths), // orta çizgi
    selected: false,
    dur: { base: 4, dots: 0 },
    last: null,
  };
}

export interface Result {
  project: Project;
  ed: EditorState;
}

function selectedNote(p: Project, ed: EditorState) {
  if (!ed.selected) return null;
  const hit = getEvent(p, ed.pos);
  return hit && hit.e.kind === 'note' ? hit.e : null;
}

const atEvent = (p: Project, pos: Pos) => getEvent(p, pos)?.e ?? null;

const KEEPS_LAST = new Set<Command['type']>(['write', 'letter', 'accidental', 'duration', 'dot', 'text', 'barline', 'tuplet', 'artic', 'dynamic', 'mark', 'koma']);

/** İşaretin konacağı olay: seçili olay, yoksa az önce yazılan, yoksa imlecin üstündeki. */
function markTarget(p: Project, ed: EditorState): Pos | null {
  if (ed.selected && getEvent(p, ed.pos)) return ed.pos;
  if (ed.last && getEvent(p, ed.last)) return ed.last;
  return getEvent(p, ed.pos) ? ed.pos : null;
}

/** Normal ya da triole kipinde yazar. Triole ölçüye sığmazsa hiçbir şey yazılmaz. */
function put(p: Project, ed: EditorState, spec: WriteSpec): { project: Project; next: Pos } | null {
  return ed.tuplet ? writeTuplet(p, ed.pos, spec) : writeAt(p, ed.pos, spec);
}

export function apply(project: Project, ed0: EditorState, cmd: Command): Result {
  const r = applyInner(project, ed0, cmd);
  if (!KEEPS_LAST.has(cmd.type) && r.ed.last) return { ...r, ed: { ...r.ed, last: null } };
  return r;
}

function applyInner(project: Project, ed0: EditorState, cmd: Command): Result {
  const fifths = project.key.fifths;
  // Kapalı imleç, yazmaya yönelik bir komutla açılır.
  const ed: EditorState = ed0.active || cmd.type === 'escape' ? ed0 : { ...ed0, active: true, pos: clampPos(project, ed0.pos) };
  const sel = selectedNote(project, ed);

  switch (cmd.type) {
    case 'tap': {
      const e = atEvent(project, cmd.pos);
      if (cmd.select && e?.kind === 'note')
        return { project, ed: { ...ed, active: true, pos: cmd.pos, selected: true, pitch: e.pitches[e.pitches.length - 1] } };
      return { project, ed: { ...ed, active: true, pos: cmd.pos, pitch: cmd.pitch, selected: false } };
    }
    case 'up':
    case 'down': {
      const delta = (cmd.type === 'up' ? 1 : -1) * (cmd.octave ? 7 : 1);
      if (sel) {
        const pitches = sel.pitches.map((x) => stepPitch(x, delta, fifths));
        return { project: setPitches(project, ed.pos, pitches), ed: { ...ed, pitch: pitches[pitches.length - 1] } };
      }
      return { project, ed: { ...ed, pitch: stepPitch(ed.pitch, delta, fifths) } };
    }
    case 'left':
    case 'right': {
      let p = project;
      let pos: Pos;
      if (cmd.type === 'right') ({ project: p, pos } = moveRight(project, ed.pos));
      else pos = moveLeft(project, ed.pos);
      if (ed.selected) {
        const e = atEvent(p, pos);
        if (e?.kind === 'note') return { project: p, ed: { ...ed, pos, selected: true, pitch: e.pitches[e.pitches.length - 1] } };
      }
      return { project: p, ed: { ...ed, pos, selected: false } };
    }
    case 'write': {
      const r = put(project, ed, { kind: 'note', pitches: [ed.pitch], dur: ed.dur });
      if (!r) return { project, ed };
      return { project: r.project, ed: { ...ed, pos: r.next, selected: false, last: ed.pos } };
    }
    case 'letter': {
      if (sel) {
        const pitch = nearestOctave(cmd.step, sel.pitches[0], fifths);
        return { project: setPitches(project, ed.pos, [pitch]), ed: { ...ed, pitch } };
      }
      const pitch = nearestOctave(cmd.step, ed.pitch, fifths);
      const r = put(project, ed, { kind: 'note', pitches: [pitch], dur: ed.dur });
      if (!r) return { project, ed: { ...ed, pitch } };
      return { project: r.project, ed: { ...ed, pitch, pos: r.next, selected: false, last: ed.pos } };
    }
    case 'duration': {
      const dur: Duration = { base: cmd.base, dots: 0 };
      if (ed.selected && atEvent(project, ed.pos)) return { project: changeDuration(project, ed.pos, dur), ed: { ...ed, dur } };
      return { project, ed: { ...ed, dur } };
    }
    case 'dot': {
      const e = ed.selected ? atEvent(project, ed.pos) : null;
      const base = e ? e.dur : ed.dur;
      const dur: Duration = { base: base.base, dots: base.dots ? 0 : 1 };
      if (base.base === 64 && dur.dots) return { project, ed };
      if (e) return { project: changeDuration(project, ed.pos, dur), ed: { ...ed, dur } };
      return { project, ed: { ...ed, dur } };
    }
    case 'rest': {
      if (sel) return { project: toRest(project, ed.pos), ed: { ...ed, selected: false } };
      const r = put(project, ed, { kind: 'rest', dur: ed.dur });
      if (!r) return { project, ed };
      return { project: r.project, ed: { ...ed, pos: r.next, selected: false } };
    }
    case 'accidental': {
      const shift = (x: Pitch): Pitch => ({ step: x.step, octave: x.octave, alter: cmd.alter === 0 ? 0 : Math.max(-2, Math.min(2, x.alter + cmd.alter)) });
      if (sel) {
        const pitches = sel.pitches.map(shift);
        return { project: setPitches(project, ed.pos, pitches), ed: { ...ed, pitch: pitches[pitches.length - 1] } };
      }
      const lastNote = ed.last ? getEvent(project, ed.last)?.e : null;
      if (ed.last && lastNote?.kind === 'note') {
        const pitches = lastNote.pitches.map(shift);
        return { project: setPitches(project, ed.last, pitches), ed: { ...ed, pitch: pitches[pitches.length - 1] } };
      }
      return { project, ed: { ...ed, pitch: shift(ed.pitch) } };
    }
    case 'delete': {
      if (ed.selected && atEvent(project, ed.pos)) return { project: toRest(project, ed.pos), ed: { ...ed, selected: false } };
      const prev = moveLeft(project, ed.pos);
      if (prev.bar === ed.pos.bar && prev.tick === ed.pos.tick) return { project, ed };
      return { project: toRest(project, prev), ed: { ...ed, pos: prev, selected: false } };
    }
    case 'tie': {
      if (sel) return { project: toggleTie(project, ed.pos), ed };
      const prev = moveLeft(project, ed.pos);
      return { project: toggleTie(project, prev), ed };
    }
    case 'escape':
      return { project, ed: ed.selected ? { ...ed, selected: false } : { ...ed, active: false } };
    case 'addMeasure':
      return { project: insertMeasure(project, ed.pos.bar), ed: { ...ed, pos: { bar: ed.pos.bar + 1, tick: 0 }, selected: false } };
    case 'barline':
      return { project: setBarline(project, ed.pos.bar, cmd.kind), ed };
    case 'rebar': {
      const p = rebar(project, project.meter);
      return { project: p, ed: { ...ed, pos: clampPos(p, ed.pos), selected: false } };
    }
    case 'text':
      return { project: setText(project, ed.pos, cmd.field, cmd.value), ed };
    case 'tuplet':
      return { project, ed: { ...ed, tuplet: !ed.tuplet, dur: { ...ed.dur, dots: 0 } } };
    case 'artic': {
      const t = markTarget(project, ed);
      return t ? { project: toggleArtic(project, t, cmd.value), ed } : { project, ed };
    }
    case 'dynamic': {
      const t = markTarget(project, ed);
      return t ? { project: setDynamic(project, t, cmd.value), ed } : { project, ed };
    }
    case 'mark':
      return { project: setMeasureMark(project, ed.pos.bar, cmd.field, cmd.value as never), ed };
    case 'koma': {
      const t = sel ? ed.pos : ed.last && getEvent(project, ed.last)?.e.kind === 'note' ? ed.last : null;
      if (t) {
        const p2 = setKoma(project, t, cmd.aeu);
        const e = getEvent(p2, t)?.e;
        return { project: p2, ed: { ...ed, pitch: e?.kind === 'note' ? e.pitches[e.pitches.length - 1] : ed.pitch } };
      }
      // İmlecin perdesine uygula: sonraki yazılan nota komalı olur.
      const pitch: Pitch = { step: ed.pitch.step, octave: ed.pitch.octave, alter: 0 };
      if (ed.pitch.aeu !== cmd.aeu) pitch.aeu = cmd.aeu;
      return { project, ed: { ...ed, pitch } };
    }
    case 'staff': {
      if (cmd.staff >= project.staves.length) return { project, ed };
      const pos = clampPos(project, { ...ed.pos, staff: cmd.staff });
      const clef = project.staves[cmd.staff].clef;
      return { project, ed: { ...ed, pos, selected: false, pitch: fromDiatonic(bottomLine(clef) + 4, fifths) } };
    }
  }
}

/** Fiziksel klavye tuşunu komuta çevirir (eşleşme yoksa null). */
export function keyToCommand(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey'>): Command | null {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  const k = e.key;
  if (k === 'ArrowUp') return { type: 'up', octave: e.shiftKey };
  if (k === 'ArrowDown') return { type: 'down', octave: e.shiftKey };
  if (k === 'ArrowLeft') return { type: 'left' };
  if (k === 'ArrowRight') return { type: 'right' };
  if (k === 'Enter') return { type: 'write' };
  if (k in DIGIT_DURATION) return { type: 'duration', base: DIGIT_DURATION[k] };
  if (k === '.') return { type: 'dot' };
  if (k === '0') return { type: 'rest' };
  if (k === '+') return { type: 'accidental', alter: 1 };
  if (k === '-') return { type: 'accidental', alter: -1 };
  if (k === '=') return { type: 'accidental', alter: 0 };
  if (k === 'Backspace' || k === 'Delete') return { type: 'delete' };
  if (k === 'Escape') return { type: 'escape' };
  if (k === 't' || k === 'T') return { type: 'tuplet' };
  if (/^[a-gA-G]$/.test(k)) return { type: 'letter', step: k.toUpperCase() as Step };
  return null;
}

export const durLabel = (d: Duration) => `${d.base}${d.dots ? '.' : ''}`;
