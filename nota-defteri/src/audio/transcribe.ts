import { measureTicks, splitSpan } from '../model/duration';
import { createProject, note, rest } from '../model/factory';
import { rebar } from '../model/rebar';
import type { Clef, KeySig, Meter, MusicEvent, Project } from '../model/types';
import { detectKey, spellMidi } from './key';
import { framesToNotes, type RawNote } from './notes';
import { ANALYSIS_RATE } from './pitch';
import { trackMelody } from './melody';
import { beatUnits, chooseTempo, trackGrid, type GridNote } from './rhythm';

export type OctaveMode = 'auto' | 'heard' | 'up' | 'down';

export interface AudioSettings {
  /** null = otomatik */
  bpm: number | null;
  meter: Meter;
  /** En kısa nota: 16 (on altılık) ya da 8 (sekizlik). */
  minNote: 16 | 8;
  octave: OctaveMode;
  /** Kullanıcının "Tempo ½ / ×2" seçimi (otomatik tempoya çarpan). */
  tempoFactor: number;
  /** Kullanıcının "◀ Ölçü başı ▶" kaydırması (vuruş). */
  downbeatShift: number;
  /** null = otomatik */
  key: KeySig | null;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  bpm: null,
  meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
  minNote: 16,
  octave: 'auto',
  tempoFactor: 1,
  downbeatShift: 0,
  key: null,
};

/** Projede saklanan kaynak: yeniden ayar, kaydı tekrar çözümlemeden yapılır. */
export interface AudioSource {
  name: string;
  duration: number;
  notes: RawNote[];
  settings: AudioSettings;
}

export interface TranscribeInfo {
  bpm: number;
  autoBpm: number;
  key: KeySig;
  downbeat: number;
  shift: number;
  clef: Clef;
  noteCount: number;
}

/** Ses örneklerinden (16 kHz mono) ham notalar. */
export function analyze(samples: Float32Array, sr = ANALYSIS_RATE, onProgress?: (p: number) => void): RawNote[] {
  return framesToNotes(trackMelody(samples, sr, { onProgress }));
}

/** Ham notalardan nota yazımı (saf işlev: aynı girdi → aynı eser). */
export function buildScore(raw: RawNote[], s: AudioSettings): { grid: GridNote[]; info: TranscribeInfo; events: MusicEvent[]; meter: Meter } {
  const unit = s.minNote === 8 ? 240 : 120;
  const auto = chooseTempo(raw, unit, s.meter);
  const autoBpm = auto.bpm;
  const bpm = Math.round((s.bpm ?? autoBpm) * s.tempoFactor * 2) / 2;
  const tracked = bpm === autoBpm ? auto.tracked : trackGrid(raw, bpm, unit, s.meter);
  const grid = tracked.grid;
  const key = s.key ?? detectKey(grid);
  // Yazım oktavı
  const mids = raw.map((n) => n.midi).sort((a, b) => a - b);
  const med = mids.length ? mids[mids.length >> 1] : 67;
  let shift = 0;
  let clef: Clef = 'G';
  if (s.octave === 'up') shift = 12;
  else if (s.octave === 'down') shift = -12;
  else if (s.octave === 'auto') shift = med < 61 ? 12 : 0; // erkek sesi: Sol anahtarında bir oktav yukarı yazılır (alışılmış)
  else if (med < 57) clef = 'F';
  if (s.octave !== 'heard' && med + shift < 52) clef = 'F';

  const M = measureTicks(s.meter) / unit;
  const step = beatUnits(s.meter, unit);
  const downbeat = (((tracked.downbeat + s.downbeatShift * step) % M) + M) % M;

  // Tek uzun dizi: baştaki boşluk (öncül) + notalar/esler; son nota ölçü sonuna uzatılır.
  const events: MusicEvent[] = [];
  const pushSpan = (start: number, len: number, midi: number | null) => {
    const ticks = splitSpan(start * unit, len * unit);
    ticks.forEach((d, i) => {
      if (midi === null) events.push(rest(d));
      else events.push(note(spellMidi(midi + shift, key), d, i < ticks.length - 1 ? { tieNext: true } : {}));
    });
  };
  let pos = 0;
  if (downbeat) {
    pushSpan(0, downbeat, null);
    pos = downbeat;
  }
  grid.forEach((g, k) => {
    const at = g.at - (grid[0]?.at ?? 0) + downbeat;
    if (at > pos) pushSpan(pos, at - pos, null);
    let len = g.len;
    if (k === grid.length - 1) {
      const end = at + len;
      len += (M - (end % M)) % M;
    }
    pushSpan(at, len, g.midi);
    pos = at + len;
  });
  return { grid, info: { bpm, autoBpm, key, downbeat, shift, clef, noteCount: grid.length }, events, meter: s.meter };
}

/** Sesten nota eserini oluşturur ya da (aynı id ile) yeniden ayarlar. */
export function transcribe(source: AudioSource, base?: Project): { project: Project; info: TranscribeInfo } {
  const { events, info, meter } = buildScore(source.notes, source.settings);
  const blank = createProject({ title: source.name, meter, clef: info.clef, measures: 1, folderId: 'sesten-nota' });
  const p0: Project = {
    ...blank,
    ...(base ? { id: base.id, title: base.title, composer: base.composer, folderId: base.folderId, createdAt: base.createdAt, instrument: base.instrument } : {}),
    key: info.key,
    tempo: Math.round(info.bpm),
    audio: source,
  };
  p0.staves[0].voices[0].bars = [{ events: events.length ? events : [rest({ base: 1, dots: 0 })] }];
  const laid = rebar(p0, meter);
  return { project: { ...laid, updatedAt: Date.now() }, info };
}
