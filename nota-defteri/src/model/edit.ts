/**
 * Nota girişi işlemleri (saf fonksiyonlar). Hepsi yeni bir Project döndürür; eskisine dokunmaz.
 *
 * Kurallar (Finale gibi):
 * - Ölçü hep tamdır. Yazılan olay, kapladığı süredeki es/notaların yerine geçer; artan süre es olur.
 * - Ölçü sonunu aşan nota bağla bölünür ve sonraki ölçüye taşar (gerekirse ölçü eklenir).
 * - Ardışık esler usule uygun değerlere yeniden bölünür; anlamını yitiren bağlar kaldırılır.
 */
import { eventTicks, measureTicks, splitInMeasure } from './duration';
import { emptyBar, newMeasureMeta, note, rest } from './factory';
import type { Bar, Barline, Duration, Meter, MusicEvent, NoteEvent, Pitch, Project, Voice } from './types';

export interface Pos {
  bar: number;
  tick: number;
}

export type WriteSpec =
  | { kind: 'note'; pitches: Pitch[]; dur: Duration; extra?: Pick<NoteEvent, 'chord' | 'lyric'> }
  | { kind: 'rest'; dur: Duration };

interface Placed {
  start: number;
  e: MusicEvent;
}

const voiceOf = (p: Project): Voice => p.staves[0].voices[0];

function withVoice(p: Project, fn: (v: Voice) => Voice): Project {
  return {
    ...p,
    staves: p.staves.map((s, si) =>
      si === 0 ? { ...s, voices: s.voices.map((v, vi) => (vi === 0 ? fn(v) : v)) } : s,
    ),
  };
}

function withBars(p: Project, fn: (bars: Bar[]) => Bar[]): Project {
  return withVoice(p, (v) => ({ ...v, bars: fn(v.bars) }));
}

export function placed(bar: Bar): Placed[] {
  let t = 0;
  return bar.events.map((e) => {
    const r = { start: t, e };
    t += eventTicks(e);
    return r;
  });
}

export function eventStarts(bar: Bar): number[] {
  return placed(bar).map((x) => x.start);
}

/** Konumda başlayan olayın sırası (yoksa −1). */
export function eventIndexAt(bar: Bar, tick: number): number {
  return placed(bar).findIndex((x) => x.start === tick);
}

/** Konumu içeren olayın sırası. */
export function eventIndexCovering(bar: Bar, tick: number): number {
  return placed(bar).findIndex((x) => x.start <= tick && tick < x.start + eventTicks(x.e));
}

const isPlainRest = (e: MusicEvent) => e.kind === 'rest' && !e.chord && !e.tuplet;

/** Ardışık esleri usule uygun biçimde yeniden böler. */
export function normalizeRests(bar: Bar, meter: Meter): Bar {
  const out: MusicEvent[] = [];
  const ps = placed(bar);
  for (let i = 0; i < ps.length; ) {
    if (!isPlainRest(ps[i].e)) {
      out.push(ps[i++].e);
      continue;
    }
    const start = ps[i].start;
    let len = 0;
    const firstId = ps[i].e.id;
    while (i < ps.length && isPlainRest(ps[i].e)) len += eventTicks(ps[i++].e);
    const durs = splitInMeasure(meter, start, len);
    durs.forEach((dur, k) => out.push(k === 0 ? { id: firstId, kind: 'rest', dur } : rest(dur)));
  }
  return { events: out };
}

/** Parçalara bölünmüş nota: ilk parça sözü/akoru taşır, parçalar birbirine bağlıdır. */
function pieces(src: NoteEvent | null, pitches: Pitch[], durs: Duration[], tieLast: boolean, extra?: Pick<NoteEvent, 'chord' | 'lyric'>): NoteEvent[] {
  return durs.map((dur, k) =>
    note(pitches, dur, {
      ...(k === 0 ? { chord: src?.chord ?? extra?.chord, lyric: src?.lyric ?? extra?.lyric } : {}),
      tieNext: k < durs.length - 1 ? true : tieLast,
    }),
  );
}

/** Tuplet gruplarını, [t0, t1) ile kesişiyorsa, eslere çevirir (tuplet bölünemez). */
function dissolveTuplets(bar: Bar, meter: Meter, t0: number, t1: number): Bar {
  const ps = placed(bar);
  const hit = new Set<string>();
  for (const x of ps) if (x.e.tuplet && x.start < t1 && x.start + eventTicks(x.e) > t0) hit.add(x.e.tuplet.id);
  if (!hit.size) return bar;
  const out: MusicEvent[] = [];
  for (let i = 0; i < ps.length; ) {
    const tup = ps[i].e.tuplet;
    if (tup && hit.has(tup.id)) {
      const start = ps[i].start;
      let len = 0;
      while (i < ps.length && ps[i].e.tuplet?.id === tup.id) len += eventTicks(ps[i++].e);
      for (const dur of splitInMeasure(meter, start, len)) out.push(rest(dur));
    } else out.push(ps[i++].e);
  }
  return { events: out };
}

/** Ölçü içinde [t, t+len) aralığını `insert` olaylarıyla değiştirir. */
function replaceSpan(bar: Bar, meter: Meter, t: number, len: number, insert: MusicEvent[]): Bar {
  const end = t + len;
  const b = dissolveTuplets(bar, meter, t, end);
  const out: Placed[] = [];
  for (const x of placed(b)) {
    const xs = x.start;
    const xe = xs + eventTicks(x.e);
    if (xe <= t || xs >= end) {
      out.push(x);
      continue;
    }
    if (xs < t) {
      const durs = splitInMeasure(meter, xs, t - xs);
      const head: MusicEvent[] =
        x.e.kind === 'note' ? pieces(x.e, x.e.pitches, durs, false) : durs.map((d, k) => rest(d, k === 0 && x.e.chord ? { chord: x.e.chord } : {}));
      let s = xs;
      for (const h of head) {
        out.push({ start: s, e: h });
        s += eventTicks(h);
      }
    }
    if (xe > end) {
      let s = end;
      for (const d of splitInMeasure(meter, end, xe - end)) {
        out.push({ start: s, e: rest(d) });
        s += eventTicks({ dur: d });
      }
    }
  }
  let s = t;
  for (const e of insert) {
    out.push({ start: s, e });
    s += eventTicks(e);
  }
  out.sort((a, b2) => a.start - b2.start);
  return normalizeRests({ events: out.map((x) => x.e) }, meter);
}

const samePitches = (a: Pitch[], b: Pitch[]) =>
  a.length === b.length && a.every((x, i) => x.step === b[i].step && x.octave === b[i].octave && x.alter === b[i].alter);

/** Sonraki olay aynı perdeli nota değilse bağı kaldırır. */
export function fixTies(p: Project): Project {
  return withBars(p, (bars) => {
    const flat = bars.flatMap((b, bi) => b.events.map((e, ei) => ({ e, bi, ei })));
    const kill = new Set<string>();
    flat.forEach(({ e }, i) => {
      if (e.kind !== 'note' || !e.tieNext) return;
      const nx = flat[i + 1]?.e;
      if (!nx || nx.kind !== 'note' || !samePitches(nx.pitches, e.pitches)) kill.add(e.id);
    });
    if (!kill.size) return bars;
    return bars.map((b) => ({
      events: b.events.map((e) => (kill.has(e.id) ? { ...(e as NoteEvent), tieNext: false } : e)),
    }));
  });
}

/** Son ölçü "bitiş" çizgisiyle bitiyorsa, eklenen ölçülerden sonra da bitişi sona taşır. */
function ensureMeasures(p: Project, count: number): Project {
  if (p.measures.length >= count) return p;
  const measures = [...p.measures];
  const endWasLast = measures[measures.length - 1]?.right === 'end';
  if (endWasLast) measures[measures.length - 1] = { ...measures[measures.length - 1], right: 'single' };
  while (measures.length < count) measures.push(newMeasureMeta());
  if (endWasLast) measures[measures.length - 1] = { ...measures[measures.length - 1], right: 'end' };
  const q = { ...p, measures };
  return withBars(q, (bars) => {
    const nb = [...bars];
    while (nb.length < count) nb.push(emptyBar(p.meter));
    return nb;
  });
}

/**
 * Konuma nota/es yazar (üzerine yazma). Dönen `next`, yazılanın bittiği konumdur (imleç oraya ilerler).
 */
export function writeAt(p: Project, pos: Pos, spec: WriteSpec): { project: Project; next: Pos } {
  const M = measureTicks(p.meter);
  let remaining = eventTicks({ dur: spec.dur });
  let bar = pos.bar;
  let t = pos.tick;
  let q = ensureMeasures(p, bar + 1);
  let first = true;
  while (remaining > 0) {
    q = ensureMeasures(q, bar + 1);
    const take = Math.min(remaining, M - t);
    const durs = take === remaining && first && eventTicks({ dur: spec.dur }) === take ? [spec.dur] : splitInMeasure(p.meter, t, take);
    const last = take === remaining;
    const evs: MusicEvent[] =
      spec.kind === 'note'
        ? pieces(null, spec.pitches, durs, !last, first ? spec.extra : undefined)
        : durs.map((d) => rest(d));
    const bi = bar;
    const tt = t;
    q = withBars(q, (bars) => bars.map((b, i) => (i === bi ? replaceSpan(b, q.meter, tt, take, evs) : b)));
    remaining -= take;
    first = false;
    t += take;
    if (t >= M && remaining > 0) {
      bar++;
      t = 0;
    }
  }
  let next: Pos = { bar, tick: t };
  if (t >= M) next = { bar: bar + 1, tick: 0 };
  // Eserin sonuna gelindiyse yazmaya devam edilebilsin diye boş ölçü açılır.
  q = fixTies(ensureMeasures(q, next.bar + 1));
  return { project: q, next };
}

function updateEvent(p: Project, bar: number, idx: number, fn: (e: MusicEvent) => MusicEvent): Project {
  return withBars(p, (bars) =>
    bars.map((b, i) => (i === bar ? { events: b.events.map((e, k) => (k === idx ? fn(e) : e)) } : b)),
  );
}

export function getEvent(p: Project, pos: Pos): { e: MusicEvent; idx: number } | null {
  const b = voiceOf(p).bars[pos.bar];
  if (!b) return null;
  const idx = eventIndexAt(b, pos.tick);
  return idx < 0 ? null : { e: b.events[idx], idx };
}

export function setPitches(p: Project, pos: Pos, pitches: Pitch[]): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind !== 'note') return p;
  return fixTies(updateEvent(p, pos.bar, hit.idx, (e) => ({ ...(e as NoteEvent), pitches })));
}

/** Olayın süresini değiştirir: kısalırsa kalan es olur, uzarsa sonrakilerin üzerine yazar. */
export function changeDuration(p: Project, pos: Pos, dur: Duration): Project {
  const hit = getEvent(p, pos);
  if (!hit) return p;
  const e = hit.e;
  const cleared = withBars(p, (bars) =>
    bars.map((b, i) => (i === pos.bar ? replaceSpan(b, p.meter, pos.tick, eventTicks(e), [rest(e.dur)]) : b)),
  );
  const spec: WriteSpec =
    e.kind === 'note' ? { kind: 'note', pitches: e.pitches, dur, extra: { chord: e.chord, lyric: e.lyric } } : { kind: 'rest', dur };
  return writeAt(cleared, pos, spec).project;
}

/** Notayı aynı süreli ese çevirir (sil). */
export function toRest(p: Project, pos: Pos): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind === 'rest') return p;
  const e = hit.e;
  return fixTies(
    withBars(p, (bars) =>
      bars.map((b, i) =>
        i === pos.bar ? replaceSpan(b, p.meter, pos.tick, eventTicks(e), [rest(e.dur, e.chord ? { chord: e.chord } : {})]) : b,
      ),
    ),
  );
}

export function toggleTie(p: Project, pos: Pos): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind !== 'note') return p;
  return fixTies(updateEvent(p, pos.bar, hit.idx, (e) => ({ ...(e as NoteEvent), tieNext: !(e as NoteEvent).tieNext })));
}

export function setText(p: Project, pos: Pos, field: 'chord' | 'lyric', value: string): Project {
  const hit = getEvent(p, pos);
  if (!hit) return p;
  if (field === 'lyric' && hit.e.kind !== 'note') return p;
  const v = value.trim() ? value : undefined;
  return updateEvent(p, pos.bar, hit.idx, (e) => ({ ...e, [field]: v }) as MusicEvent);
}

/** `after` ölçüsünden sonra boş ölçü ekler (−1: başa). */
export function insertMeasure(p: Project, after: number): Project {
  const at = after + 1;
  const measures = [...p.measures];
  const meta = newMeasureMeta();
  if (at === measures.length && measures[at - 1]?.right === 'end') {
    measures[at - 1] = { ...measures[at - 1], right: 'single' };
    meta.right = 'end';
  }
  measures.splice(at, 0, meta);
  const q = { ...p, measures };
  return withBars(q, (bars) => {
    const nb = [...bars];
    nb.splice(at, 0, emptyBar(p.meter));
    return nb;
  });
}

export function setBarline(p: Project, bar: number, kind: Barline): Project {
  return {
    ...p,
    measures: p.measures.map((m, i) => {
      if (i !== bar) return m;
      if (kind === 'repeat-start') return { ...m, left: m.left ? undefined : 'repeat-start' };
      return { ...m, right: kind };
    }),
  };
}

/** İmleç sağa: sonraki olayın başı; ölçü sonunda sonraki ölçü; eserin sonunda yeni ölçü eklenir. */
export function moveRight(p: Project, pos: Pos): { project: Project; pos: Pos } {
  const bars = voiceOf(p).bars;
  const starts = eventStarts(bars[pos.bar] ?? { events: [] });
  const nextTick = starts.find((s) => s > pos.tick);
  if (nextTick !== undefined) return { project: p, pos: { bar: pos.bar, tick: nextTick } };
  if (pos.bar + 1 < bars.length) return { project: p, pos: { bar: pos.bar + 1, tick: 0 } };
  return { project: insertMeasure(p, pos.bar), pos: { bar: pos.bar + 1, tick: 0 } };
}

export function moveLeft(p: Project, pos: Pos): Pos {
  const bars = voiceOf(p).bars;
  const starts = eventStarts(bars[pos.bar] ?? { events: [] });
  const prev = starts.filter((s) => s < pos.tick).pop();
  if (prev !== undefined) return { bar: pos.bar, tick: prev };
  if (pos.bar > 0) {
    const ps = eventStarts(bars[pos.bar - 1]);
    return { bar: pos.bar - 1, tick: ps[ps.length - 1] ?? 0 };
  }
  return pos;
}

/** Konumu geçerli bir olay başına oturtur (geri al sonrası vb.). */
export function clampPos(p: Project, pos: Pos): Pos {
  const bars = voiceOf(p).bars;
  const bar = Math.min(Math.max(0, pos.bar), bars.length - 1);
  const starts = eventStarts(bars[bar]);
  const tick = starts.filter((s) => s <= pos.tick).pop() ?? 0;
  return { bar, tick };
}
