/** Çalma için zaman çizelgesi: tekrarlar açılır, bağlı notalar birleşir, akorlar ve vuruşlar eklenir. */
import { chordMidi } from '../model/chords';
import { eventTicks, groupBoundaries, measureTicks, TICKS_PER_QUARTER } from '../model/duration';
import type { Pos } from '../model/edit';
import { midi } from '../model/pitch';
import type { NoteEvent, Project } from '../model/types';

export interface Sound {
  /** Başlangıç ve süre (tick). */
  at: number;
  len: number;
  midi: number[];
  velocity: number;
}

export interface Mark {
  at: number;
  id: string;
  bar: number;
}

export interface Beat {
  at: number;
  strong: boolean;
}

export interface Timeline {
  notes: Sound[];
  chords: Sound[];
  marks: Mark[];
  beats: Beat[];
  /** Ön sayma vuruşları (negatif değil; çalma bunları önce çalar). */
  countIn: Beat[];
  countInLen: number;
  total: number;
}

/** Ölçülerin çalınma sırası: tekrar başı / sonu bir kez tekrarlanır. */
export function measureOrder(p: Project): number[] {
  const order: number[] = [];
  let start = 0;
  const done = new Set<number>();
  for (let i = 0; i < p.measures.length; i++) {
    const m = p.measures[i];
    if (m.left === 'repeat-start') start = i;
    order.push(i);
    if ((m.right === 'repeat-end' || m.right === 'repeat-both') && !done.has(i)) {
      done.add(i);
      for (let k = start; k <= i; k++) order.push(k);
      if (m.right === 'repeat-both') start = i + 1;
    }
    if (m.right === 'repeat-start' as string) start = i + 1;
  }
  return order;
}

/** Usulün vuruşları (tick, ölçü içi) ve güçlü olanlar. */
export function beatsOf(p: Project): Beat[] {
  const m = p.meter;
  if (m.unit >= 8 && m.groups.length > 1) {
    const out: Beat[] = [{ at: 0, strong: true }];
    for (const b of groupBoundaries(m).slice(0, -1)) out.push({ at: b, strong: false });
    return out;
  }
  const step = (TICKS_PER_QUARTER * 4) / m.unit;
  return Array.from({ length: m.count }, (_, i) => ({ at: i * step, strong: i === 0 }));
}

export function buildTimeline(p: Project, opts: { from?: Pos; countIn?: boolean } = {}): Timeline {
  const M = measureTicks(p.meter);
  const bars = p.staves[0].voices[0].bars;
  let order = measureOrder(p);
  let skip = 0;
  if (opts.from) {
    const idx = order.indexOf(opts.from.bar);
    if (idx > 0) order = order.slice(idx);
    skip = opts.from.tick;
  }
  const notes: Sound[] = [];
  const chords: Sound[] = [];
  const marks: Mark[] = [];
  const beats: Beat[] = [];
  let open: Sound | null = null;
  let lastChord: Sound | null = null;
  const bb = beatsOf(p);
  order.forEach((bi, k) => {
    const base = k * M - skip;
    for (const b of bb) if (base + b.at >= 0) beats.push({ at: base + b.at, strong: b.strong });
    let t = 0;
    for (const e of bars[bi]?.events ?? []) {
      const len = eventTicks(e);
      const at = base + t;
      t += len;
      if (at < 0) continue;
      if (e.chord) {
        const ms = chordMidi(e.chord);
        if (ms.length) {
          if (lastChord) lastChord.len = at - lastChord.at;
          lastChord = { at, len: 0, midi: ms, velocity: 0.35 };
          chords.push(lastChord);
        }
      }
      marks.push({ at, id: e.id, bar: bi });
      if (e.kind === 'rest') {
        open = null;
        continue;
      }
      const n = e as NoteEvent;
      const ms = n.pitches.map(midi);
      if (open && open.midi.join() === ms.join()) open.len += len;
      else {
        const accent = bb.some((b) => b.strong && b.at === t - len) ? 0.85 : 0.72;
        open = { at, len, midi: ms, velocity: accent };
        notes.push(open);
      }
      if (!n.tieNext) open = null;
    }
  });
  const total = order.length * M - skip;
  const lc = lastChord as Sound | null;
  if (lc) lc.len = total - lc.at;
  const countIn = opts.countIn ? bb.map((b) => ({ ...b })) : [];
  return { notes, chords, marks, beats, countIn, countInLen: opts.countIn ? M : 0, total };
}

/** Tick → saniye (tempo: dörtlük başına vuruş). */
export const ticksToSec = (ticks: number, tempo: number) => (ticks / TICKS_PER_QUARTER) * (60 / tempo);
