import { eventTicks, groupBoundaries, measureTicks, TICKS_PER_QUARTER, usesGroupSplit } from '../model/duration';
import { keyAlter } from '../model/pitch';
import type { Bar, Barline, MusicEvent, NoteEvent, Pitch, Project } from '../model/types';

export interface MeiOptions {
  /** Satır başına ölçü sayısı; verilirse her N ölçüde satır kesilir (<sb/>). */
  measuresPerLine?: number;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const ACCID: Record<number, string> = { [-2]: 'ff', [-1]: 'f', 0: 'n', 1: 's', 2: 'ss' };

const BARLINE: Record<Barline, string> = {
  single: 'single',
  double: 'dbl',
  end: 'end',
  'repeat-start': 'rptstart',
  'repeat-end': 'rptend',
  'repeat-both': 'rptboth',
};

/** Ölçü içi değiştirici takibi: armatür + o ölçüde daha önce yazılmış değiştiriciler. */
class AccidentalState {
  private seen = new Map<string, number>();
  constructor(private fifths: number) {}
  /** Notanın önüne yazılacak işaret (yoksa undefined) ve duyulan değiştirici. */
  next(p: Pitch): { shown?: string; ges?: string } {
    const k = `${p.step}${p.octave}`;
    const current = this.seen.get(k) ?? keyAlter(p.step, this.fifths);
    this.seen.set(k, p.alter);
    const ges = p.alter !== 0 ? ACCID[p.alter] : undefined;
    return p.alter === current ? { ges } : { shown: ACCID[p.alter], ges };
  }
}

function durAttrs(e: MusicEvent): string {
  return `dur="${e.dur.base}"${e.dur.dots ? ` dots="${e.dur.dots}"` : ''}`;
}

function syl(lyric: string, prevContinues: boolean): string {
  const continues = lyric.endsWith('-');
  const text = continues ? lyric.slice(0, -1) : lyric;
  const wordpos = prevContinues ? (continues ? 'm' : 't') : continues ? 'i' : undefined;
  const attrs = `${wordpos ? ` wordpos="${wordpos}"` : ''}${continues ? ' con="d"' : ''}`;
  return `<verse n="1"><syl${attrs}>${esc(text)}</syl></verse>`;
}

interface Ctx {
  acc: AccidentalState;
  tieIn: boolean;
  lyricOpen: boolean;
  harms: string[];
}

function noteXml(id: string, p: Pitch, ctx: Ctx, dur: string | null, tie?: string, inner = ''): string {
  const a = ctx.acc.next(p);
  const attrs = [
    `xml:id="${id}"`,
    `pname="${p.step.toLowerCase()}"`,
    `oct="${p.octave}"`,
    dur,
    a.shown ? `accid="${a.shown}"` : null,
    a.ges && !a.shown ? `accid.ges="${a.ges}"` : null,
    tie ? `tie="${tie}"` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return `<note ${attrs}${inner ? `>${inner}</note>` : '/>'}`;
}

function eventXml(e: MusicEvent, ctx: Ctx): string {
  if (e.chord) ctx.harms.push(`<harm staff="1" startid="#${e.id}" place="above">${esc(e.chord)}</harm>`);
  if (e.kind === 'rest') {
    ctx.tieIn = false;
    return `<rest xml:id="${e.id}" ${durAttrs(e)}/>`;
  }
  const n = e as NoteEvent;
  const tie = ctx.tieIn ? (n.tieNext ? 'm' : 't') : n.tieNext ? 'i' : undefined;
  ctx.tieIn = !!n.tieNext;
  let lyric = '';
  if (n.lyric) {
    lyric = syl(n.lyric, ctx.lyricOpen);
    ctx.lyricOpen = n.lyric.endsWith('-');
  }
  if (n.pitches.length === 1) return noteXml(n.id, n.pitches[0], ctx, durAttrs(n), tie, lyric);
  const notes = n.pitches.map((p, i) => noteXml(`${n.id}_${i}`, p, ctx, null, tie)).join('');
  return `<chord xml:id="${n.id}" ${durAttrs(n)}>${notes}${lyric}</chord>`;
}

/** Kiriş grubu sınırları (ölçü içi tick). /8'li usullerde gruplar, diğerlerinde dörtlük vuruşlar. */
function beamBounds(project: Project): number[] {
  const m = project.meter;
  if (usesGroupSplit(m) || m.unit >= 8) return groupBoundaries(m);
  const M = measureTicks(m);
  const out: number[] = [];
  for (let t = TICKS_PER_QUARTER; t <= M; t += TICKS_PER_QUARTER) out.push(t);
  return out;
}

const beamable = (e: MusicEvent) => e.kind === 'note' && e.dur.base >= 8 && !e.tuplet;

function layerXml(bar: Bar, project: Project, ctx: Ctx): string {
  const M = measureTicks(project.meter);
  const evs = bar.events;
  const total = evs.reduce((a, e) => a + eventTicks(e), 0);
  if (evs.length && evs.every((e) => e.kind === 'rest' && !e.chord) && total === M) {
    ctx.tieIn = false;
    return `<mRest xml:id="${evs[0].id}"/>`;
  }
  const bounds = beamBounds(project);
  const out: string[] = [];
  let pos = 0;
  let i = 0;
  while (i < evs.length) {
    const e = evs[i];
    if (e.tuplet) {
      const tup = e.tuplet;
      const group: MusicEvent[] = [];
      while (i < evs.length && evs[i].tuplet?.id === tup.id) group.push(evs[i++]);
      const inner = group.map((g) => eventXml(g, ctx)).join('');
      const allBeam = group.length > 1 && group.every((g) => g.kind === 'note' && g.dur.base >= 8);
      out.push(
        `<tuplet xml:id="${tup.id}" num="${tup.num}" numbase="${tup.numbase}" bracket.visible="${allBeam ? 'false' : 'true'}" num.format="count">${allBeam ? `<beam>${inner}</beam>` : inner}</tuplet>`,
      );
      pos += group.reduce((a, g) => a + eventTicks(g), 0);
      continue;
    }
    if (beamable(e)) {
      const limit = bounds.find((b) => b > pos) ?? M;
      const group: MusicEvent[] = [];
      let p = pos;
      while (i < evs.length && beamable(evs[i]) && p + eventTicks(evs[i]) <= limit) {
        p += eventTicks(evs[i]);
        group.push(evs[i++]);
      }
      if (group.length === 0) {
        // Grup sınırını aşan tek nota.
        out.push(eventXml(e, ctx));
        pos += eventTicks(e);
        i++;
        continue;
      }
      const inner = group.map((g) => eventXml(g, ctx)).join('');
      out.push(group.length > 1 ? `<beam>${inner}</beam>` : inner);
      pos = p;
      continue;
    }
    out.push(eventXml(e, ctx));
    pos += eventTicks(e);
    i++;
  }
  return out.join('');
}

function meterAttrs(project: Project): string {
  const m = project.meter;
  const additive = m.unit >= 8 && m.groups.length > 1 && new Set(m.groups).size > 1;
  const count = additive ? m.groups.join('+') : String(m.count);
  return `meter.count="${count}" meter.unit="${m.unit}"`;
}

function keyAttr(fifths: number): string {
  if (fifths === 0) return 'key.sig="0"';
  return `key.sig="${Math.abs(fifths)}${fifths > 0 ? 's' : 'f'}"`;
}

/** Projeyi Verovio'nun çizebileceği MEI 5 belgesine çevirir (yalnız ilk porte, ilk ses — 1. adım). */
export function projectToMei(project: Project, opts: MeiOptions = {}): string {
  const staff = project.staves[0];
  const voice = staff.voices[0];
  const clef = staff.clef === 'F' ? 'clef.shape="F" clef.line="4"' : 'clef.shape="G" clef.line="2"';
  const ctx: Ctx = { acc: new AccidentalState(project.key.fifths), tieIn: false, lyricOpen: false, harms: [] };
  const perLine = opts.measuresPerLine;
  const measures = project.measures
    .map((meta, i) => {
      ctx.acc = new AccidentalState(project.key.fifths);
      ctx.harms = [];
      const bar = voice.bars[i] ?? { events: [] };
      const layer = layerXml(bar, project, ctx);
      const sb = perLine && i > 0 && i % perLine === 0 ? '<sb/>' : '';
      const left = meta.left ? ` left="rptstart"` : '';
      const right = meta.right !== 'single' ? ` right="${BARLINE[meta.right]}"` : '';
      return `${sb}<measure xml:id="${meta.id}" n="${i + 1}"${left}${right}><staff n="1"><layer n="1">${layer}</layer></staff>${ctx.harms.join('')}</measure>`;
    })
    .join('');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.1">',
    `<meiHead><fileDesc><titleStmt><title>${esc(project.title)}</title></titleStmt><pubStmt/></fileDesc></meiHead>`,
    '<music><body><mdiv><score>',
    `<scoreDef ${keyAttr(project.key.fifths)} ${meterAttrs(project)}>`,
    `<staffGrp><staffDef n="1" lines="5" ${clef}/></staffGrp>`,
    '</scoreDef>',
    `<section>${measures}</section>`,
    '</score></mdiv></body></music></mei>',
  ].join('');
}

/** Bir notanın ölçü başından itibaren tick konumu (test ve ileride imleç için). */
export function eventOffsets(bar: Bar): number[] {
  let t = 0;
  return bar.events.map((e) => {
    const at = t;
    t += eventTicks(e);
    return at;
  });
}

