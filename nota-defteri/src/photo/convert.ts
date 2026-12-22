import { durationTicks, measureTicks, splitInMeasure } from '../model/duration';
import { createProject, note, rest } from '../model/factory';
import { newId } from '../model/id';
import type { Barline, DurBase, Duration, MusicEvent, Pitch, Project, Step, TupletRef } from '../model/types';
import { ScoreSchema, type PhotoNote, type PhotoScore } from './schema';

const DUR: Record<PhotoNote['dur'], DurBase> = { w: 1, h: 2, q: 4, e: 8, s: 16, t: 32 };

/** "F#4", "Bb3", "C##5", "Ebb2", "Cx4" → Perde. Geçersizse null. */
export function parsePitch(s: string): Pitch | null {
  const m = /^\s*([A-Ga-g])(##|#|x|bb|b|♯|♭|n|♮)?\s*(-?\d)\s*$/.exec(s);
  if (!m) return null;
  const acc = m[2] ?? '';
  const alter = { '': 0, n: 0, '♮': 0, '#': 1, '♯': 1, '##': 2, x: 2, b: -1, '♭': -1, bb: -2 }[acc] ?? 0;
  return { step: m[1].toUpperCase() as Step, octave: Number(m[3]), alter };
}

export interface PhotoImportReport {
  project: Project;
  /** Süresi usule uymayan ölçüler (1 tabanlı) ve ne olduğu */
  badBars: { measure: number; detail: string }[];
  uncertain: { measure: number; note: string }[];
  warnings: string[];
}

const VALID_UNITS = [1, 2, 4, 8, 16, 32];

/** Sunucudan gelen yanıtı (güvenilmez) doğrular ve esere çevirir. Süresi tutmayan ölçüler listelenir; kısa olanlar esle tamamlanır. */
/**
 * Sayfa sayfa gelen sonuçları tek esere birleştirir: üst bilgiler ilk sayfadan
 * (boşsa sonrakilerden), ölçüler art arda, şüpheli yerlerin ölçü numaraları kaydırılır.
 */
export function mergePages(raws: unknown[]): unknown {
  if (raws.length === 1) return raws[0];
  const pages: PhotoScore[] = [];
  for (const [i, r] of raws.entries()) {
    const ok = ScoreSchema.safeParse(r);
    if (!ok.success) throw new Error(`Sayfa ${i + 1}: sunucu yanıtı beklenen biçimde değil: ${ok.error.issues[0]?.message ?? ''}`);
    pages.push(ok.data);
  }
  const first = pages[0];
  const out: PhotoScore = { ...first, measures: [], uncertain: [] };
  out.title = pages.find((p) => p.title.trim())?.title ?? '';
  out.composer = pages.find((p) => p.composer.trim())?.composer ?? '';
  out.tempo = pages.find((p) => p.tempo)?.tempo ?? null;
  for (const [i, p] of pages.entries()) {
    const offset = out.measures.length;
    out.measures.push(...p.measures);
    out.uncertain.push(...p.uncertain.map((u) => ({ ...u, measure: u.measure + offset, note: pages.length > 1 ? `(Sayfa ${i + 1}) ${u.note}` : u.note })));
  }
  return out;
}

export function photoToProject(raw: unknown): PhotoImportReport {
  const parsed = ScoreSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Sunucu yanıtı beklenen biçimde değil: ${parsed.error.issues[0]?.message ?? ''}`);
  const s: PhotoScore = parsed.data;
  const warnings: string[] = [];
  const meter = {
    count: Math.max(1, Math.min(32, s.meter.count)),
    unit: VALID_UNITS.includes(s.meter.unit) ? s.meter.unit : 4,
    groups: [] as number[],
  };
  meter.groups = meter.unit >= 8 && meter.count % 3 === 0 && meter.count > 3 ? Array(meter.count / 3).fill(3) : Array(meter.count).fill(1);
  if (meter.unit !== s.meter.unit) warnings.push(`Usul ${s.meter.count}/${s.meter.unit} okunamadı, ${meter.count}/${meter.unit} alındı.`);
  const fifths = Math.max(-7, Math.min(7, s.key.fifths));
  const full = measureTicks(meter);
  const n = Math.max(1, s.measures.length);
  const p = createProject({ title: s.title.trim() || 'Fotoğraftan nota', composer: s.composer.trim(), meter, clef: s.clef, measures: n, folderId: 'fotograftan-nota' });
  p.key = { fifths, mode: s.key.mode };
  if (s.tempo && s.tempo >= 20 && s.tempo <= 300) p.tempo = s.tempo;
  const badBars: PhotoImportReport['badBars'] = [];

  s.measures.forEach((m, i) => {
    const events: MusicEvent[] = [];
    let ticks = 0;
    let tupletId: string | null = null;
    let tupletCount = 0;
    for (const x of m.notes) {
      const dur: Duration = { base: DUR[x.dur], dots: Math.max(0, Math.min(2, x.dots)) as 0 | 1 | 2 };
      const pitches = x.rest ? [] : x.pitches.map(parsePitch).filter((q): q is Pitch => !!q);
      if (!x.rest && pitches.length !== x.pitches.length) warnings.push(`${i + 1}. ölçüde okunamayan perde: ${x.pitches.join(', ')}`);
      const extra: { chord?: string; tuplet?: TupletRef } = {};
      if (x.chord?.trim()) extra.chord = x.chord.trim();
      if (x.triplet) {
        if (!tupletId || tupletCount >= 3) {
          tupletId = newId('t');
          tupletCount = 0;
        }
        extra.tuplet = { id: tupletId, num: 3, numbase: 2 };
        tupletCount++;
      } else tupletId = null;
      const e: MusicEvent =
        pitches.length && !x.rest
          ? note(pitches, dur, { ...extra, ...(x.tie ? { tieNext: true } : {}), ...(x.lyric?.trim() ? { lyric: x.lyric.trim() } : {}) })
          : rest(dur, extra);
      events.push(e);
      ticks += x.triplet ? (durationTicks(dur) * 2) / 3 : durationTicks(dur);
    }
    ticks = Math.round(ticks);
    if (ticks < full) {
      // İlk ölçü kısa ise öncül (anacrusis) olabilir; yine de listelenir.
      badBars.push({ measure: i + 1, detail: `${fmt(ticks)} / ${fmt(full)} — eksik süre esle tamamlandı${i === 0 ? ' (öncül olabilir)' : ''}` });
      for (const d of splitInMeasure(meter, ticks, full - ticks)) events.push(rest(d));
    } else if (ticks > full) {
      badBars.push({ measure: i + 1, detail: `${fmt(ticks)} / ${fmt(full)} — fazla süre, kontrol edin` });
    }
    p.staves[0].voices[0].bars[i] = { events: events.length ? events : [rest({ base: 1, dots: 0 })] };
    const right: Barline = i === n - 1 && m.right === 'single' ? 'end' : m.right;
    p.measures[i] = { ...p.measures[i], right, ...(m.left === 'repeat-start' ? { left: 'repeat-start' as const } : {}) };
  });
  // Son ölçüdeki bağ boşa çıkmasın.
  const lastBar = p.staves[0].voices[0].bars[n - 1];
  const last = lastBar.events[lastBar.events.length - 1];
  if (last?.kind === 'note' && last.tieNext) delete last.tieNext;
  const uncertain = s.uncertain.filter((u) => u.note.trim()).map((u) => ({ measure: Math.max(1, Math.min(n, u.measure)), note: u.note.trim() }));
  p.photo = { badBars, uncertain };
  return { project: p, badBars, uncertain, warnings };
}

/** Tick → okunur süre (dörtlük cinsinden). */
function fmt(t: number): string {
  const q = t / 480;
  return Number.isInteger(q) ? `${q} dörtlük` : `${Math.round(q * 100) / 100} dörtlük`;
}
