import { eventTicks, measureTicks, splitInMeasure } from './duration';
import { emptyBar, newMeasureMeta, note, rest } from './factory';
import type { Bar, MeasureMeta, Meter, MusicEvent, NoteEvent, Pitch, Project, Voice } from './types';

type Item =
  | { kind: 'note'; pitches: Pitch[]; ticks: number; src: NoteEvent }
  | { kind: 'rest'; ticks: number; chord?: string }
  | { kind: 'tuplet'; ticks: number; events: MusicEvent[] };

const samePitches = (a: Pitch[], b: Pitch[]) =>
  a.length === b.length && a.every((x, i) => x.step === b[i].step && x.octave === b[i].octave && x.alter === b[i].alter);

/** Sesin olaylarını ölçüden bağımsız bir zaman dizisine çevirir; bağlı aynı notaları ve ardışık esleri birleştirir. */
function flatten(voice: Voice): Item[] {
  const items: Item[] = [];
  let tieOpen = false;
  const events = voice.bars.flatMap((b) => b.events);
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.tuplet) {
      const group: MusicEvent[] = [e];
      while (events[i + 1]?.tuplet?.id === e.tuplet.id) group.push(events[++i]);
      items.push({ kind: 'tuplet', ticks: group.reduce((a, x) => a + eventTicks(x), 0), events: group });
      tieOpen = false;
      continue;
    }
    const prev = items[items.length - 1];
    const t = eventTicks(e);
    if (e.kind === 'rest') {
      if (prev?.kind === 'rest' && !e.chord) prev.ticks += t;
      else items.push({ kind: 'rest', ticks: t, chord: e.chord });
      tieOpen = false;
    } else {
      if (tieOpen && prev?.kind === 'note' && samePitches(prev.pitches, e.pitches) && !e.chord) {
        prev.ticks += t;
        prev.src = { ...prev.src, tieNext: e.tieNext, lyric: prev.src.lyric ?? e.lyric };
      } else {
        items.push({ kind: 'note', pitches: e.pitches, ticks: t, src: e });
      }
      tieOpen = !!e.tieNext;
    }
  }
  // Sondaki esler ölçü doldurmak içindir; yeniden doldurulacak.
  while (items.length && items[items.length - 1].kind === 'rest' && !(items[items.length - 1] as { chord?: string }).chord) items.pop();
  return items;
}

function layout(items: Item[], meter: Meter): Bar[] {
  const M = measureTicks(meter);
  const bars: Bar[] = [];
  let pos = 0;
  const put = (e: MusicEvent, at: number) => {
    const idx = Math.floor(at / M);
    while (bars.length <= idx) bars.push({ events: [] });
    bars[idx].events.push(e);
  };
  for (const it of items) {
    if (it.kind === 'tuplet') {
      // Tuplet grubu bölünmez: ölçü çizgisini aşacaksa sonraki ölçüye kaydırılır, aradaki boşluk es olur.
      const inBar = pos % M;
      if (inBar + it.ticks > M && inBar > 0) {
        for (const dur of splitInMeasure(meter, inBar, M - inBar)) put(rest(dur), pos);
        pos += M - inBar;
      }
      for (const e of it.events) put({ ...e }, pos);
      pos += it.ticks;
      continue;
    }
    let remaining = it.ticks;
    let first = true;
    while (remaining > 0) {
      const inBar = pos % M;
      const take = Math.min(remaining, M - inBar);
      const durs = splitInMeasure(meter, inBar, take);
      durs.forEach((dur, k) => {
        const lastPiece = remaining - take === 0 && k === durs.length - 1;
        if (it.kind === 'rest') {
          put(rest(dur, first && it.chord ? { chord: it.chord } : {}), pos);
        } else {
          const { id: _id, dur: _d, tuplet: _t, ...keep } = it.src;
          put(
            note(it.pitches, dur, {
              ...keep,
              chord: first ? it.src.chord : undefined,
              lyric: first ? it.src.lyric : undefined,
              tieNext: lastPiece ? it.src.tieNext : true,
            }),
            pos,
          );
        }
        first = false;
        pos += durationOf(dur);
      });
      remaining -= take;
    }
  }
  // Son ölçüyü eslerle tamamla.
  const inBar = pos % M;
  if (inBar > 0) for (const dur of splitInMeasure(meter, inBar, M - inBar)) put(rest(dur), pos);
  return bars;
}

function durationOf(dur: MusicEvent['dur']): number {
  return eventTicks({ dur });
}

/**
 * "Ölçüle": tüm eseri verilen usule göre yeniden ölçülere böler. Ölçüyü aşan notalar bağla bölünür,
 * boşluklar eslerle doldurulur. Ölçü sayısı içeriğe göre artar; en az eski ölçü sayısı kadar ölçü kalır.
 */
export function rebar(project: Project, meter: Meter): Project {
  const laid = project.staves.map((s) => s.voices.map((v) => layout(flatten(v), meter)));
  const count = Math.max(project.measures.length, ...laid.flat().map((b) => b.length), 1);
  const lastWasEnd = project.measures[project.measures.length - 1]?.right === 'end';
  const measures: MeasureMeta[] = Array.from({ length: count }, (_, i) => {
    const old = project.measures[i];
    const meta = old ? { ...old } : newMeasureMeta();
    if (meta.right === 'end') meta.right = 'single';
    return meta;
  });
  if (lastWasEnd) measures[count - 1].right = 'end';
  return {
    ...project,
    meter,
    measures,
    staves: project.staves.map((s, si) => ({
      ...s,
      voices: s.voices.map((v, vi) => {
        const bars = laid[si][vi];
        while (bars.length < count) bars.push(emptyBar(meter));
        return { ...v, bars };
      }),
    })),
  };
}
