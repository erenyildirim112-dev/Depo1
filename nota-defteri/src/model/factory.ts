import { eventTicks, measureTicks, splitInMeasure } from './duration';
import { newId } from './id';
import type { Bar, Clef, Duration, MeasureMeta, Meter, MusicEvent, NoteEvent, Pitch, Project, RestEvent, Step } from './types';

export const DEFAULT_FOLDER_ID = 'calismalarim';

export function rest(dur: Duration, extra: Partial<RestEvent> = {}): RestEvent {
  return { id: newId('r'), kind: 'rest', dur, ...extra };
}

export function note(pitches: Pitch | Pitch[], dur: Duration, extra: Partial<NoteEvent> = {}): NoteEvent {
  return { id: newId('n'), kind: 'note', pitches: Array.isArray(pitches) ? pitches : [pitches], dur, ...extra };
}

/** Kısa yazım: p('G#4'), p('Bb3'), p('C5'). */
export function p(spec: string): Pitch {
  const m = /^([A-G])(#{1,2}|b{1,2}|n)?(-?\d)$/.exec(spec);
  if (!m) throw new Error(`Geçersiz perde: ${spec}`);
  const acc = m[2] ?? '';
  const alter = acc.startsWith('#') ? acc.length : acc.startsWith('b') ? -acc.length : 0;
  return { step: m[1] as Step, octave: Number(m[3]), alter };
}

/** Kısa yazım: d('4'), d('8.'), d('2..'). */
export function d(spec: string): Duration {
  const base = Number.parseInt(spec, 10) as Duration['base'];
  const dots = (spec.match(/\./g)?.length ?? 0) as Duration['dots'];
  return { base, dots };
}

/** Usule göre eslerle dolu boş ölçü içeriği. */
export function emptyBar(meter: Meter): Bar {
  return { events: splitInMeasure(meter, 0, measureTicks(meter)).map((dur) => rest(dur)) };
}

export function newMeasureMeta(): MeasureMeta {
  return { id: newId('m'), right: 'single' };
}

export function barTicks(bar: Bar): number {
  return bar.events.reduce((a, e) => a + eventTicks(e), 0);
}

export interface NewProjectOptions {
  title?: string;
  composer?: string;
  meter?: Meter;
  clef?: Clef;
  measures?: number;
  folderId?: string;
  now?: number;
}

export function createProject(opts: NewProjectOptions = {}): Project {
  const meter = opts.meter ?? { count: 4, unit: 4, groups: [1, 1, 1, 1] };
  const n = opts.measures ?? 4;
  const now = opts.now ?? Date.now();
  const measures = Array.from({ length: n }, newMeasureMeta);
  measures[n - 1].right = 'end';
  return {
    schemaVersion: 1,
    id: newId('p'),
    title: opts.title ?? 'Adsız eser',
    composer: opts.composer ?? '',
    key: { fifths: 0, mode: 'major' },
    meter,
    tempo: 90,
    transpose: 0,
    instrument: 'piyano',
    folderId: opts.folderId ?? DEFAULT_FOLDER_ID,
    createdAt: now,
    updatedAt: now,
    measures,
    staves: [
      {
        id: newId('s'),
        clef: opts.clef ?? 'G',
        voices: [{ id: newId('v'), bars: Array.from({ length: n }, () => emptyBar(meter)) }],
      },
    ],
  };
}

/** Bir ölçü içeriğinin süresi usule uyuyor mu? */
export function barIsFull(bar: Bar, meter: Meter): boolean {
  return barTicks(bar) === measureTicks(meter);
}

/** Tüm ölçülerin dolu olup olmadığını denetler; tutmayanların sıra numaralarını (1'den) döndürür. */
export function invalidBars(project: Project): number[] {
  const bad = new Set<number>();
  for (const s of project.staves)
    for (const v of s.voices)
      v.bars.forEach((b, i) => {
        if (!barIsFull(b, project.meter)) bad.add(i + 1);
      });
  return [...bad].sort((a, b) => a - b);
}

/** Ezgi kısayolu: [perde|'r', süre, ek] listesinden ölçü. */
export type Spec = [string, string, Partial<NoteEvent>?];
export function bar(specs: Spec[]): Bar {
  return {
    events: specs.map(([pitch, dur, extra]): MusicEvent =>
      pitch === 'r' ? rest(d(dur), extra as Partial<RestEvent>) : note(p(pitch), d(dur), extra),
    ),
  };
}
