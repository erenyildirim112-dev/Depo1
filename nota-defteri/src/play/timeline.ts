/** Çalma için zaman çizelgesi: tekrarlar açılır, bağlı notalar birleşir, akorlar ve vuruşlar eklenir. */
import { chordMidi } from '../model/chords';
import { eventTicks, groupBoundaries, measureTicks, TICKS_PER_QUARTER } from '../model/duration';
import type { Pos } from '../model/edit';
import { midiFloat } from '../model/pitch';
import type { Dynamic, Jump, MusicEvent, NoteEvent, Project } from '../model/types';

/** Dinamiklerin vuruş gücü (0–1). */
const DYN_LEVEL: Partial<Record<Dynamic, number>> = { pp: 0.32, p: 0.45, mp: 0.58, mf: 0.7, f: 0.83, ff: 0.95 };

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

/**
 * Ölçülerin çalınma sırası.
 * - Tekrar sonu bir kez geri döner (tekrar başına ya da önceki tekrar sonundan sonrasına, yoksa başa).
 * - Volta: n. geçişte yalnız "n." son çalınır.
 * - D.C. başa, D.S. segno'ya döner (yönlendirme ölçüsü çalındıktan sonra); dönüşte tekrarlar yapılmaz, son volta çalınır.
 * - "al Fine": dönüşte Fine ölçüsünde biter (düz D.C./D.S. de Fine varsa orada biter).
 * - "al Coda": dönüşte To Coda ölçüsünden sonra Coda işaretli ölçüye atlar.
 */
export function measureOrder(p: Project): number[] {
  const ms = p.measures;
  const n = ms.length;
  const order: number[] = [];
  const taken = new Set<number>();
  // Her volta grubunun en büyük numarası (dönüşte o çalınır).
  const lastEnding = new Map<number, number>();
  for (let i = 0; i < n; ) {
    if (!ms[i].ending) {
      i++;
      continue;
    }
    let j = i;
    let max = 0;
    while (j < n && ms[j].ending) max = Math.max(max, ms[j++].ending!);
    for (let k = i; k < j; k++) lastEnding.set(k, max);
    i = j;
  }
  const repeatStart = (i: number) => {
    for (let k = i; k >= 0; k--) {
      if (ms[k].left === 'repeat-start') return k;
      if (k < i && (ms[k].right === 'repeat-end' || ms[k].right === 'repeat-both')) return k + 1;
    }
    return 0;
  };
  let pass = 1;
  let jumped: Jump | null = null;
  let i = 0;
  let guard = n * 20 + 10;
  while (i < n && guard-- > 0) {
    const m = ms[i];
    if (m.ending) {
      const want = jumped ? lastEnding.get(i)! : pass;
      if (m.ending !== want) {
        i++;
        continue;
      }
    } else if (i > 0 && ms[i - 1].ending) pass = 1; // volta grubu bitti
    order.push(i);
    if (jumped && m.jump === 'fine') break;
    if (jumped && m.jump === 'to-coda' && jumped.endsWith('coda')) {
      const coda = ms.findIndex((x, k) => k > i && x.sign === 'coda');
      if (coda < 0) break;
      i = coda;
      continue;
    }
    const rep = m.right === 'repeat-end' || m.right === 'repeat-both';
    if (rep && !jumped && !taken.has(i)) {
      taken.add(i);
      pass++;
      i = repeatStart(i);
      continue;
    }
    if (rep && !m.ending) pass = 1;
    if (!jumped && m.jump && m.jump !== 'fine' && m.jump !== 'to-coda') {
      jumped = m.jump;
      if (jumped.startsWith('ds')) {
        const seg = ms.findIndex((x) => x.sign === 'segno');
        i = seg < 0 ? 0 : seg;
      } else i = 0;
      continue;
    }
    i++;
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
  const bb = beatsOf(p);
  // Fermata: notanın süresi iki katına çıkar, sonrası kayar. [a, a+l) aralığı iki kat uzar.
  const fermatas = new Map<number, number>();
  const walk = (fn: (e: MusicEvent, at: number, len: number, bi: number, staff: number) => void) =>
    p.staves.forEach((st, si) => {
      const bars = st.voices[0].bars;
      order.forEach((bi, k) => {
        const base = k * M - skip;
        let t = 0;
        for (const e of bars[bi]?.events ?? []) {
          const len = eventTicks(e);
          const at = base + t;
          t += len;
          if (at >= 0) fn(e, at, len, bi, si);
        }
      });
    });
  walk((e, at, len) => {
    if (e.artic?.includes('ferm')) fermatas.set(at, Math.max(fermatas.get(at) ?? 0, len));
  });
  const fs = [...fermatas];
  const f = (t: number) => t + fs.reduce((a, [s0, l]) => a + Math.min(Math.max(t - s0, 0), l), 0);

  order.forEach((_, k) => {
    const base = k * M - skip;
    for (const b of bb) if (base + b.at >= 0) beats.push({ at: f(base + b.at), strong: b.strong });
  });

  let lastChord: Sound | null = null;
  let open: Sound | null = null;
  let level = 0.7;
  let curStaff = -1;
  walk((e, at, len, bi, si) => {
    if (si !== curStaff) {
      curStaff = si;
      open = null;
      level = 0.7;
    }
    const at2 = f(at);
    const len2 = f(at + len) - at2;
    if (si === 0 && e.chord) {
      const ms = chordMidi(e.chord);
      if (ms.length) {
        if (lastChord) lastChord.len = at2 - lastChord.at;
        lastChord = { at: at2, len: 0, midi: ms, velocity: 0.35 };
        chords.push(lastChord);
      }
    }
    if (si === 0) marks.push({ at: at2, id: e.id, bar: bi });
    let accent = 0;
    if (e.dyn) {
      const l = DYN_LEVEL[e.dyn];
      if (l !== undefined) level = l;
      else if (e.dyn === 'cresc') level = Math.min(0.95, level + 0.12);
      else if (e.dyn === 'dim') level = Math.max(0.32, level - 0.12);
      else if (e.dyn === 'sfz') accent = 0.3;
      else if (e.dyn === 'fp') {
        accent = Math.max(0, 0.83 - level);
        level = 0.45;
      }
    }
    if (e.kind === 'rest') {
      open = null;
      return;
    }
    const n = e as NoteEvent;
    const ms = n.pitches.map(midiFloat);
    const cur = open as Sound | null;
    if (cur && cur.midi.join() === ms.join()) cur.len += len2;
    else {
      const strong = bb.some((b) => b.strong && b.at === (at + skip) % M);
      if (n.artic?.includes('acc')) accent += 0.15;
      if (n.artic?.includes('marc')) accent += 0.22;
      const velocity = Math.min(1, level + (strong ? 0.13 : 0) + accent);
      // Staccato yarı süre (en az 60 tick), tenuto tam süre.
      const l = n.artic?.includes('stacc') && !n.tieNext ? Math.max(60, len2 * 0.5) : len2;
      open = { at: at2, len: l, midi: ms, velocity };
      notes.push(open);
    }
    if (!n.tieNext) open = null;
  });
  notes.sort((a, b) => a.at - b.at);
  const total = f(order.length * M - skip);
  const lc = lastChord as Sound | null;
  if (lc) lc.len = total - lc.at;
  const countIn = opts.countIn ? bb.map((b) => ({ ...b })) : [];
  return { notes, chords, marks, beats, countIn, countInLen: opts.countIn ? M : 0, total };
}

/** Tick → saniye (tempo: dörtlük başına vuruş). */
export const ticksToSec = (ticks: number, tempo: number) => (ticks / TICKS_PER_QUARTER) * (60 / tempo);
