/**
 * MusicXML 4.0 (partwise) yazma ve okuma. Finale, Sibelius, MuseScore ile alışveriş için.
 * İlk sürüm: tek porte, tek ses; akor sembolleri, sözler, bağlar, tupletler, tekrar ve bitiş çizgileri.
 */
import { beamGroups } from '../model/beams';
import { parseChord } from '../model/chords';
import { durationTicks, eventTicks, measureTicks, splitInMeasure, TICKS_PER_QUARTER } from '../model/duration';
import { emptyBar, newMeasureMeta, note, rest } from '../model/factory';
import { newId } from '../model/id';
import { keyAlter } from '../model/pitch';
import type { Bar, Barline, DurBase, Duration, MeasureMeta, Meter, MusicEvent, NoteEvent, Pitch, Project, Step, TupletRef } from '../model/types';
import { createProject } from '../model/factory';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TYPE: Record<DurBase, string> = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: '16th', 32: '32nd', 64: '64th' };
const BASE: Record<string, DurBase> = Object.fromEntries(Object.entries(TYPE).map(([k, v]) => [v, Number(k) as DurBase]));
const ACC: Record<number, string> = { [-2]: 'flat-flat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };

/** Yaygın <kind> değerleri → sembol eki (başka programlardan gelen dosyalar için). */
const KIND_SUFFIX: Record<string, string> = {
  major: '', minor: 'm', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7', diminished: 'dim',
  'diminished-seventh': 'dim7', augmented: 'aug', 'half-diminished': 'm7b5', 'suspended-fourth': 'sus4',
  'suspended-second': 'sus2', 'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9',
  'minor-ninth': 'm9', 'major-minor': 'mMaj7', 'dominant-11th': '11', 'dominant-13th': '13', power: '5',
};

function harmonyXml(symbol: string): string {
  const c = parseChord(symbol);
  if (!c) return `<harmony><root><root-step>C</root-step></root><kind text="${esc(symbol)}">none</kind></harmony>`;
  const root = `<root><root-step>${c.root.step}</root-step>${c.root.alter ? `<root-alter>${c.root.alter}</root-alter>` : ''}</root>`;
  const bass = c.bass ? `<bass><bass-step>${c.bass.step}</bass-step>${c.bass.alter ? `<bass-alter>${c.bass.alter}</bass-alter>` : ''}</bass>` : '';
  return `<harmony>${root}<kind text="${esc(c.text)}">${c.kind}</kind>${bass}</harmony>`;
}

function barlineXml(loc: 'left' | 'right', style: Barline | 'repeat-start-left'): string {
  switch (style) {
    case 'double':
      return `<barline location="${loc}"><bar-style>light-light</bar-style></barline>`;
    case 'end':
      return `<barline location="${loc}"><bar-style>light-heavy</bar-style></barline>`;
    case 'repeat-end':
      return `<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>`;
    case 'repeat-start-left':
      return `<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>`;
    default:
      return '';
  }
}

export function toMusicXml(p: Project): string {
  const staff = p.staves[0];
  const bars = staff.voices[0].bars;
  const m = p.meter;
  const additive = m.unit >= 8 && m.groups.length > 1 && new Set(m.groups).size > 1;
  const out: string[] = [];
  let tieIn = false;
  let lyricOpen = false;
  p.measures.forEach((meta, i) => {
    const bar = bars[i] ?? emptyBar(m);
    const parts: string[] = [];
    if (meta.left === 'repeat-start' || meta.right === ('repeat-start' as Barline)) parts.push(barlineXml('left', 'repeat-start-left'));
    if (i === 0) {
      parts.push(
        `<attributes><divisions>${TICKS_PER_QUARTER}</divisions><key><fifths>${p.key.fifths}</fifths><mode>${p.key.mode}</mode></key>` +
          `<time><beats>${additive ? m.groups.join('+') : m.count}</beats><beat-type>${m.unit}</beat-type></time>` +
          `<clef>${staff.clef === 'F' ? '<sign>F</sign><line>4</line>' : '<sign>G</sign><line>2</line>'}</clef></attributes>`,
        `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${p.tempo}</per-minute></metronome></direction-type><sound tempo="${p.tempo}"/></direction>`,
      );
    }
    // Ölçü içi değiştirici takibi (gösterilecek <accidental>).
    const seen = new Map<string, number>();
    const groups = beamGroups(bar, m);
    const beamOf = new Map<number, string>();
    for (const g of groups) g.forEach((idx, k) => beamOf.set(idx, k === 0 ? 'begin' : k === g.length - 1 ? 'end' : 'continue'));
    const fullRest = bar.events.every((e) => e.kind === 'rest' && !e.chord) && bar.events.length > 0;
    if (fullRest) {
      parts.push(`<note><rest measure="yes"/><duration>${measureTicks(m)}</duration><voice>1</voice></note>`);
      tieIn = false;
    } else {
      bar.events.forEach((e, idx) => {
        if (e.chord) parts.push(harmonyXml(e.chord));
        const dur = eventTicks(e);
        const type = `<type>${TYPE[e.dur.base]}</type>${'<dot/>'.repeat(e.dur.dots)}`;
        const tm = e.tuplet ? `<time-modification><actual-notes>${e.tuplet.num}</actual-notes><normal-notes>${e.tuplet.numbase}</normal-notes></time-modification>` : '';
        const prevT = bar.events[idx - 1]?.tuplet?.id;
        const nextT = bar.events[idx + 1]?.tuplet?.id;
        const tupNot = e.tuplet
          ? prevT !== e.tuplet.id
            ? '<tuplet type="start" bracket="yes"/>'
            : nextT !== e.tuplet.id
              ? '<tuplet type="stop"/>'
              : ''
          : '';
        const beam = beamOf.has(idx) ? `<beam number="1">${beamOf.get(idx)}</beam>` : '';
        if (e.kind === 'rest') {
          tieIn = false;
          parts.push(`<note><rest/><duration>${dur}</duration><voice>1</voice>${type}${tm}${tupNot ? `<notations>${tupNot}</notations>` : ''}</note>`);
          return;
        }
        const n = e as NoteEvent;
        const ties = `${tieIn ? '<tie type="stop"/>' : ''}${n.tieNext ? '<tie type="start"/>' : ''}`;
        const tied = `${tieIn ? '<tied type="stop"/>' : ''}${n.tieNext ? '<tied type="start"/>' : ''}`;
        let lyric = '';
        if (n.lyric) {
          const cont = n.lyric.endsWith('-');
          const text = cont ? n.lyric.slice(0, -1) : n.lyric;
          const syl = lyricOpen ? (cont ? 'middle' : 'end') : cont ? 'begin' : 'single';
          lyric = `<lyric number="1"><syllabic>${syl}</syllabic><text>${esc(text)}</text></lyric>`;
          lyricOpen = cont;
        }
        n.pitches.forEach((pt, k) => {
          const key = `${pt.step}${pt.octave}`;
          const cur = seen.get(key) ?? keyAlter(pt.step, p.key.fifths);
          seen.set(key, pt.alter);
          const acc = pt.alter !== cur ? `<accidental>${ACC[pt.alter]}</accidental>` : '';
          const pitch = `<pitch><step>${pt.step}</step>${pt.alter ? `<alter>${pt.alter}</alter>` : ''}<octave>${pt.octave}</octave></pitch>`;
          const notations = tied || (k === 0 && tupNot) ? `<notations>${tied}${k === 0 ? tupNot : ''}</notations>` : '';
          parts.push(
            `<note>${k > 0 ? '<chord/>' : ''}${pitch}<duration>${dur}</duration>${ties}<voice>1</voice>${type}${acc}${tm}${k === 0 ? beam : ''}${notations}${k === 0 ? lyric : ''}</note>`,
          );
        });
        tieIn = !!n.tieNext;
      });
    }
    parts.push(barlineXml('right', meta.right));
    out.push(`<measure number="${i + 1}">${parts.join('')}</measure>`);
  });
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="4.0">',
    `<work><work-title>${esc(p.title)}</work-title></work>`,
    `<identification>${p.composer ? `<creator type="composer">${esc(p.composer)}</creator>` : ''}<encoding><software>Nota Defteri</software></encoding></identification>`,
    `<part-list><score-part id="P1"><part-name>${esc(p.title || 'Ezgi')}</part-name></score-part></part-list>`,
    `<part id="P1">${out.join('')}</part>`,
    '</score-partwise>',
  ].join('\n');
}

// ---------- Okuma ----------

type El = Element;
const kids = (el: El, name: string): El[] => Array.from(el.childNodes).filter((n): n is El => n.nodeType === 1 && (n as El).nodeName === name);
const kid = (el: El, name: string): El | undefined => kids(el, name)[0];
const txt = (el: El | undefined, name?: string): string | undefined => {
  const t = name ? (el ? kid(el, name) : undefined) : el;
  return t?.textContent?.trim() ?? undefined;
};

function ticksToDuration(ticks: number): Duration {
  for (const base of [1, 2, 4, 8, 16, 32, 64] as DurBase[])
    for (const dots of [0, 1, 2] as const) if (durationTicks({ base, dots }) === ticks) return { base, dots };
  return { base: 4, dots: 0 };
}

export interface ImportReport {
  project: Project;
  /** Süresi usule uymayan ölçüler (1'den). Eksikler esle doldurulmuştur. */
  fixedBars: number[];
  warnings: string[];
}

/** MusicXML metnini okur. `parse`: DOMParser (tarayıcıda yerleşik; testte @xmldom/xmldom). */
export function fromMusicXml(xml: string, parse: (s: string) => Document = (s) => new DOMParser().parseFromString(s, 'application/xml')): ImportReport {
  const doc = parse(xml);
  const root = doc.documentElement;
  if (!root || root.nodeName !== 'score-partwise') throw new Error('Bu bir MusicXML (score-partwise) dosyası değil. Sıkıştırılmış .mxl dosyaları henüz açılamıyor.');
  const warnings: string[] = [];
  const parts = kids(root, 'part');
  if (!parts.length) throw new Error('Dosyada parti yok');
  if (parts.length > 1) warnings.push(`Dosyada ${parts.length} parti var; yalnız ilki alındı.`);
  const title = txt(kid(root, 'work'), 'work-title') ?? txt(root, 'movement-title') ?? 'İçe aktarılan eser';
  const ident = kid(root, 'identification');
  const composer = ident ? (kids(ident, 'creator').find((c) => c.getAttribute('type') === 'composer')?.textContent?.trim() ?? '') : '';

  let divisions = 1;
  let meter: Meter = { count: 4, unit: 4, groups: [1, 1, 1, 1] };
  let fifths = 0;
  let mode: 'major' | 'minor' = 'major';
  let clef: 'G' | 'F' = 'G';
  let tempo = 90;
  const metas: MeasureMeta[] = [];
  const bars: Bar[] = [];
  let pendingChord: string | undefined;
  let lyricOpen = false;
  const tupletIds = new Map<string, string>();
  let currentTuplet: TupletRef | undefined;

  kids(parts[0], 'measure').forEach((mEl, mi) => {
    const meta = newMeasureMeta();
    const events: MusicEvent[] = [];
    for (const el of Array.from(mEl.childNodes).filter((n): n is El => n.nodeType === 1)) {
      switch (el.nodeName) {
        case 'attributes': {
          const d = txt(el, 'divisions');
          if (d) divisions = Number(d);
          const key = kid(el, 'key');
          if (key && mi === 0) {
            fifths = Number(txt(key, 'fifths') ?? 0);
            mode = txt(key, 'mode') === 'minor' ? 'minor' : 'major';
          }
          const time = kid(el, 'time');
          if (time) {
            const beats = txt(time, 'beats') ?? '4';
            const unit = Number(txt(time, 'beat-type') ?? 4);
            const groups = beats.split('+').map(Number);
            const count = groups.reduce((a, b) => a + b, 0);
            const next: Meter = {
              count,
              unit,
              groups: groups.length > 1 ? groups : unit >= 8 && count % 3 === 0 ? Array(count / 3).fill(3) : Array(count).fill(1),
            };
            if (mi === 0) meter = next;
            else if (next.count !== meter.count || next.unit !== meter.unit) warnings.push(`${mi + 1}. ölçüde usul değişimi var; henüz desteklenmiyor.`);
          }
          const c = kid(el, 'clef');
          if (c && mi === 0) clef = txt(c, 'sign') === 'F' ? 'F' : 'G';
          break;
        }
        case 'direction': {
          const s = kid(el, 'sound');
          if (s?.getAttribute('tempo') && mi === 0) tempo = Math.round(Number(s.getAttribute('tempo')));
          break;
        }
        case 'harmony': {
          const r = kid(el, 'root');
          const step = txt(r, 'root-step');
          if (!step) break;
          const alter = Number(txt(r, 'root-alter') ?? 0);
          const kindEl = kid(el, 'kind');
          const suffix = kindEl?.getAttribute('text') ?? KIND_SUFFIX[txt(kindEl) ?? 'major'] ?? '';
          const bassEl = kid(el, 'bass');
          const bs = txt(bassEl, 'bass-step');
          const ba = Number(txt(bassEl, 'bass-alter') ?? 0);
          const accS = (a: number) => (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a));
          pendingChord = `${step}${accS(alter)}${suffix}${bs ? `/${bs}${accS(ba)}` : ''}`;
          break;
        }
        case 'barline': {
          const loc = el.getAttribute('location') ?? 'right';
          const style = txt(el, 'bar-style');
          const rep = kid(el, 'repeat')?.getAttribute('direction');
          if (loc === 'left' && rep === 'forward') meta.left = 'repeat-start';
          if (loc === 'right') {
            if (rep === 'backward') meta.right = 'repeat-end';
            else if (style === 'light-heavy') meta.right = 'end';
            else if (style === 'light-light') meta.right = 'double';
          }
          break;
        }
        case 'note': {
          if (kid(el, 'grace') || kid(el, 'cue')) break;
          const voice = txt(el, 'voice');
          if (voice && voice !== '1') break;
          const isChord = !!kid(el, 'chord');
          const pitchEl = kid(el, 'pitch');
          const pitch: Pitch | null = pitchEl
            ? { step: (txt(pitchEl, 'step') ?? 'C') as Step, octave: Number(txt(pitchEl, 'octave') ?? 4), alter: Math.round(Number(txt(pitchEl, 'alter') ?? 0)) }
            : null;
          if (isChord && pitch) {
            const prev = events[events.length - 1];
            if (prev?.kind === 'note') prev.pitches.push(pitch);
            break;
          }
          const ticks = Math.round((Number(txt(el, 'duration') ?? 0) * TICKS_PER_QUARTER) / divisions);
          const typeName = txt(el, 'type');
          if (!typeName && ticks <= 0) break; // süresiz/bozuk nota
          const dots = kids(el, 'dot').length as 0 | 1 | 2;
          const restEl = kid(el, 'rest');
          let dur: Duration = typeName && BASE[typeName] ? { base: BASE[typeName], dots } : ticksToDuration(ticks);
          // Tam ölçü esi: süreyi usule göre böl.
          if (restEl?.getAttribute('measure') === 'yes' || (restEl && !typeName)) {
            events.push(...emptyBar(meter).events);
            break;
          }
          const tmEl = kid(el, 'time-modification');
          let tuplet: TupletRef | undefined;
          const notations = kid(el, 'notations');
          const tupEls = notations ? kids(notations, 'tuplet') : [];
          if (tmEl) {
            const num = Number(txt(tmEl, 'actual-notes') ?? 3);
            const numbase = Number(txt(tmEl, 'normal-notes') ?? 2);
            if (tupEls.some((t) => t.getAttribute('type') === 'start') || !currentTuplet || currentTuplet.num !== num) {
              const tid = newId('t');
              tupletIds.set(String(mi), tid);
              currentTuplet = { id: tid, num, numbase };
            }
            tuplet = currentTuplet;
          } else currentTuplet = undefined;
          if (!typeName && tuplet) dur = ticksToDuration((ticks * tuplet.num) / tuplet.numbase);
          if (restEl || !pitch) {
            events.push(rest(dur, { ...(tuplet ? { tuplet } : {}), ...(pendingChord ? { chord: pendingChord } : {}) }));
          } else {
            const tieStart = kids(el, 'tie').some((t) => t.getAttribute('type') === 'start');
            const lyEl = kid(el, 'lyric');
            let lyric: string | undefined;
            if (lyEl) {
              const syl = txt(lyEl, 'syllabic') ?? 'single';
              const text = kids(lyEl, 'text').map((t) => t.textContent ?? '').join('');
              lyric = syl === 'begin' || syl === 'middle' ? `${text}-` : text;
              lyricOpen = syl === 'begin' || syl === 'middle';
            }
            events.push(
              note(pitch, dur, {
                ...(tuplet ? { tuplet } : {}),
                ...(tieStart ? { tieNext: true } : {}),
                ...(pendingChord ? { chord: pendingChord } : {}),
                ...(lyric !== undefined ? { lyric } : {}),
              }),
            );
          }
          if (tupEls.some((t) => t.getAttribute('type') === 'stop')) currentTuplet = undefined;
          pendingChord = undefined;
          break;
        }
        default:
          break;
      }
    }
    metas.push(meta);
    bars.push({ events });
  });
  void lyricOpen;

  // Ölçü süresi denetimi: eksik kalan esle tamamlanır, fazlası bildirilir.
  const M = measureTicks(meter);
  const fixedBars: number[] = [];
  bars.forEach((b, i) => {
    const t = b.events.reduce((a, e) => a + eventTicks(e), 0);
    if (t !== M) fixedBars.push(i + 1);
    if (t < M) for (const d of splitInMeasure(meter, t, M - t)) b.events.push(rest(d));
  });
  if (fixedBars.length) warnings.push(`Süresi tutmayan ölçüler: ${fixedBars.join(', ')}`);

  const p = createProject({ title, composer, meter, clef, measures: Math.max(1, bars.length) });
  return {
    project: {
      ...p,
      key: { fifths, mode },
      tempo,
      measures: metas.length ? metas : p.measures,
      staves: [{ ...p.staves[0], clef, voices: [{ ...p.staves[0].voices[0], bars: bars.length ? bars : p.staves[0].voices[0].bars }] }],
    },
    fixedBars,
    warnings,
  };
}
