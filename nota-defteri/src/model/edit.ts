/**
 * Nota girişi işlemleri (saf fonksiyonlar). Hepsi yeni bir Project döndürür; eskisine dokunmaz.
 *
 * Kurallar (Finale gibi):
 * - Ölçü hep tamdır. Yazılan olay, kapladığı süredeki es/notaların yerine geçer; artan süre es olur.
 * - Ölçü sonunu aşan nota bağla bölünür ve sonraki ölçüye taşar (gerekirse ölçü eklenir).
 * - Ardışık esler usule uygun değerlere yeniden bölünür; anlamını yitiren bağlar kaldırılır.
 */
import { durationTicks, eventTicks, measureTicks, splitInMeasure } from './duration';
import { emptyBar, newMeasureMeta, note, rest } from './factory';
import { newId } from './id';
import type { Artic, Bar, Barline, Duration, Dynamic, MeasureMeta, Meter, MusicEvent, NoteEvent, Pitch, Project, Voice } from './types';

export interface Pos {
  bar: number;
  tick: number;
  /** Porte sırası (yoksa 0: üst porte). */
  staff?: number;
}

const staffOf = (pos: Pos) => pos.staff ?? 0;
/** Aynı portede başka bir konum. */
const at = (pos: Pos, bar: number, tick: number): Pos => (pos.staff ? { bar, tick, staff: pos.staff } : { bar, tick });

export type WriteSpec =
  | { kind: 'note'; pitches: Pitch[]; dur: Duration; extra?: Pick<NoteEvent, 'chord' | 'lyric'> }
  | { kind: 'rest'; dur: Duration };

interface Placed {
  start: number;
  e: MusicEvent;
}

export const voiceOf = (p: Project, staff = 0): Voice => (p.staves[staff] ?? p.staves[0]).voices[0];

function withVoice(p: Project, staff: number, fn: (v: Voice) => Voice): Project {
  return {
    ...p,
    staves: p.staves.map((s, si) =>
      si === staff ? { ...s, voices: s.voices.map((v, vi) => (vi === 0 ? fn(v) : v)) } : s,
    ),
  };
}

function withBars(p: Project, staff: number, fn: (bars: Bar[]) => Bar[]): Project {
  return withVoice(p, staff, (v) => ({ ...v, bars: fn(v.bars) }));
}

/** Tüm portelerin tüm seslerine uygular. */
function withAllBars(p: Project, fn: (bars: Bar[]) => Bar[]): Project {
  return { ...p, staves: p.staves.map((s) => ({ ...s, voices: s.voices.map((v) => ({ ...v, bars: fn(v.bars) })) })) };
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
  a.length === b.length && a.every((x, i) => x.step === b[i].step && x.octave === b[i].octave && x.alter === b[i].alter && (x.aeu ?? 0) === (b[i].aeu ?? 0));

/** Sonraki olay aynı perdeli nota değilse bağı kaldırır. */
export function fixTies(p: Project): Project {
  return withAllBars(p, (bars) => {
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
  return withAllBars(q, (bars) => {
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
  const st = staffOf(pos);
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
    q = withBars(q, st, (bars) => bars.map((b, i) => (i === bi ? replaceSpan(b, q.meter, tt, take, evs) : b)));
    remaining -= take;
    first = false;
    t += take;
    if (t >= M && remaining > 0) {
      bar++;
      t = 0;
    }
  }
  let next: Pos = at(pos, bar, t);
  if (t >= M) next = at(pos, bar + 1, 0);
  // Eserin sonuna gelindiyse yazmaya devam edilebilsin diye boş ölçü açılır.
  q = fixTies(ensureMeasures(q, next.bar + 1));
  return { project: q, next };
}

function updateEvent(p: Project, staff: number, bar: number, idx: number, fn: (e: MusicEvent) => MusicEvent): Project {
  return withBars(p, staff, (bars) =>
    bars.map((b, i) => (i === bar ? { events: b.events.map((e, k) => (k === idx ? fn(e) : e)) } : b)),
  );
}

export function getEvent(p: Project, pos: Pos): { e: MusicEvent; idx: number } | null {
  const b = voiceOf(p, staffOf(pos)).bars[pos.bar];
  if (!b) return null;
  const idx = eventIndexAt(b, pos.tick);
  return idx < 0 ? null : { e: b.events[idx], idx };
}

export function setPitches(p: Project, pos: Pos, pitches: Pitch[]): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind !== 'note') return p;
  return fixTies(updateEvent(p, staffOf(pos), pos.bar, hit.idx, (e) => ({ ...(e as NoteEvent), pitches })));
}

/** Olayın süresini değiştirir: kısalırsa kalan es olur, uzarsa sonrakilerin üzerine yazar. */
export function changeDuration(p: Project, pos: Pos, dur: Duration): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.tuplet) return p; // triole içindeki notanın süresi değişmez
  const e = hit.e;
  const cleared = withBars(p, staffOf(pos), (bars) =>
    bars.map((b, i) => (i === pos.bar ? replaceSpan(b, p.meter, pos.tick, eventTicks(e), [rest(e.dur)]) : b)),
  );
  const spec: WriteSpec =
    e.kind === 'note' ? { kind: 'note', pitches: e.pitches, dur, extra: { chord: e.chord, lyric: e.lyric } } : { kind: 'rest', dur };
  const r = writeAt(cleared, pos, spec).project;
  // Artikülasyon ve dinamik yeni olayda kalsın.
  if (!e.artic && !e.dyn) return r;
  const h = getEvent(r, pos);
  return h ? updateEvent(r, staffOf(pos), pos.bar, h.idx, (x) => ({ ...x, ...(e.artic ? { artic: e.artic } : {}), ...(e.dyn ? { dyn: e.dyn } : {}) })) : r;
}

/** Notayı aynı süreli ese çevirir (sil). */
export function toRest(p: Project, pos: Pos): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind === 'rest') return p;
  const e = hit.e;
  // Triole içindeki nota yerinde ese döner (grup bozulmaz).
  if (e.tuplet) return fixTies(updateEvent(p, staffOf(pos), pos.bar, hit.idx, () => rest(e.dur, { tuplet: e.tuplet, ...(e.chord ? { chord: e.chord } : {}) })));
  return fixTies(
    withBars(p, staffOf(pos), (bars) =>
      bars.map((b, i) =>
        i === pos.bar ? replaceSpan(b, p.meter, pos.tick, eventTicks(e), [rest(e.dur, e.chord ? { chord: e.chord } : {})]) : b,
      ),
    ),
  );
}

export function toggleTie(p: Project, pos: Pos): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind !== 'note') return p;
  return fixTies(updateEvent(p, staffOf(pos), pos.bar, hit.idx, (e) => ({ ...(e as NoteEvent), tieNext: !(e as NoteEvent).tieNext })));
}

export function setText(p: Project, pos: Pos, field: 'chord' | 'lyric', value: string): Project {
  const hit = getEvent(p, pos);
  if (!hit) return p;
  if (field === 'lyric' && hit.e.kind !== 'note') return p;
  const v = value.trim() ? value : undefined;
  return updateEvent(p, staffOf(pos), pos.bar, hit.idx, (e) => ({ ...e, [field]: v }) as MusicEvent);
}

/** Artikülasyonu açar/kapatır (staccato ile tenuto vb. birlikte olabilir; esde yalnız fermata). */
export function toggleArtic(p: Project, pos: Pos, a: Artic): Project {
  const hit = getEvent(p, pos);
  if (!hit || (hit.e.kind === 'rest' && a !== 'ferm')) return p;
  return updateEvent(p, staffOf(pos), pos.bar, hit.idx, (e) => {
    const cur = e.artic ?? [];
    const next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a];
    const r: MusicEvent = { ...e, artic: next };
    if (!next.length) delete r.artic;
    return r;
  });
}

/** Dinamiği koyar ya da (aynısı/undefined ile) kaldırır. */
export function setDynamic(p: Project, pos: Pos, d: Dynamic | undefined): Project {
  const hit = getEvent(p, pos);
  if (!hit) return p;
  return updateEvent(p, staffOf(pos), pos.bar, hit.idx, (e) => {
    const r: MusicEvent = { ...e, dyn: d && e.dyn !== d ? d : undefined };
    if (!r.dyn) delete r.dyn;
    return r;
  });
}

/** Ölçünün volta / işaret / yönlendirme bilgisini değiştirir (undefined: kaldır). */
export function setMeasureMark<K extends 'ending' | 'sign' | 'jump'>(p: Project, bar: number, field: K, value: MeasureMeta[K] | undefined): Project {
  return {
    ...p,
    measures: p.measures.map((m, i) => {
      if (i !== bar) return m;
      const r = { ...m, [field]: m[field] === value ? undefined : value };
      if (r[field] === undefined) delete r[field];
      return r;
    }),
  };
}

/** Perdeye Türk müziği koma değiştiricisi koyar (aynısıyla kaldırır). Diyez/bemol kalkar. */
export function setKoma(p: Project, pos: Pos, aeu: number): Project {
  const hit = getEvent(p, pos);
  if (!hit || hit.e.kind !== 'note') return p;
  const pitches = hit.e.pitches.map((x) => {
    const r: Pitch = { step: x.step, octave: x.octave, alter: 0 };
    if (x.aeu !== aeu && aeu !== 0) r.aeu = aeu;
    return r;
  });
  return setPitches(p, pos, pitches);
}

/**
 * Triole (genel: num:numbase tuplet) yazma.
 * - İmleç bir triole notasının üstündeyse ve süre aynıysa yalnız o yer değişir.
 * - Değilse imleçten başlayarak num × süre'lik bir grup açılır (numbase × süre yer kaplar): ilk yer yazılan, kalanlar es.
 * Grup ölçüye sığmazsa null döner.
 */
export function writeTuplet(p: Project, pos: Pos, spec: WriteSpec, num = 3, numbase = 2): { project: Project; next: Pos } | null {
  const st = staffOf(pos);
  const M = measureTicks(p.meter);
  const bar = voiceOf(p, st).bars[pos.bar];
  if (!bar) return null;
  const ps = placed(bar);
  const idx = ps.findIndex((x) => x.start === pos.tick);
  const cur = ps[idx]?.e;
  const dur: Duration = { base: spec.dur.base, dots: 0 };
  const make = (d: Duration, tuplet: MusicEvent['tuplet'], keep?: MusicEvent): MusicEvent =>
    spec.kind === 'note'
      ? note(spec.pitches, d, { tuplet, ...(keep?.chord ? { chord: keep.chord } : {}), ...(keep?.kind === 'note' && keep.lyric ? { lyric: keep.lyric } : {}) })
      : rest(d, { tuplet });
  let q: Project;
  let next: Pos;
  if (cur?.tuplet && cur.dur.base === dur.base && cur.dur.dots === 0) {
    q = updateEvent(p, st, pos.bar, idx, (old) => make(old.dur, old.tuplet, old));
    const end = pos.tick + eventTicks(cur);
    next = end >= M ? at(pos, pos.bar + 1, 0) : at(pos, pos.bar, end);
  } else {
    const span = durationTicks(dur) * numbase;
    if (pos.tick + span > M) return null;
    const tuplet = { id: newId('t'), num, numbase };
    const evs: MusicEvent[] = [make(dur, tuplet), ...Array.from({ length: num - 1 }, () => rest(dur, { tuplet }))];
    q = withBars(p, st, (bars) => bars.map((b, i) => (i === pos.bar ? replaceSpan(b, p.meter, pos.tick, span, evs) : b)));
    const end = pos.tick + span / num;
    next = at(pos, pos.bar, end);
  }
  q = fixTies(ensureMeasures(q, next.bar + 1));
  return { project: q, next };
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
  return withAllBars(q, (bars) => {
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
  const bars = voiceOf(p, staffOf(pos)).bars;
  const starts = eventStarts(bars[pos.bar] ?? { events: [] });
  const nextTick = starts.find((s) => s > pos.tick);
  if (nextTick !== undefined) return { project: p, pos: at(pos, pos.bar, nextTick) };
  if (pos.bar + 1 < bars.length) return { project: p, pos: at(pos, pos.bar + 1, 0) };
  return { project: insertMeasure(p, pos.bar), pos: at(pos, pos.bar + 1, 0) };
}

export function moveLeft(p: Project, pos: Pos): Pos {
  const bars = voiceOf(p, staffOf(pos)).bars;
  const starts = eventStarts(bars[pos.bar] ?? { events: [] });
  const prev = starts.filter((s) => s < pos.tick).pop();
  if (prev !== undefined) return at(pos, pos.bar, prev);
  if (pos.bar > 0) {
    const ps = eventStarts(bars[pos.bar - 1]);
    return at(pos, pos.bar - 1, ps[ps.length - 1] ?? 0);
  }
  return pos;
}

/** Konumu geçerli bir olay başına oturtur (geri al sonrası vb.). Porte yoksa üst porteye döner. */
export function clampPos(p: Project, pos: Pos): Pos {
  const staff = Math.min(staffOf(pos), p.staves.length - 1);
  const bars = voiceOf(p, staff).bars;
  const bar = Math.min(Math.max(0, pos.bar), bars.length - 1);
  const starts = eventStarts(bars[bar]);
  const tick = starts.filter((s) => s <= pos.tick).pop() ?? 0;
  return staff ? { bar, tick, staff } : { bar, tick };
}
