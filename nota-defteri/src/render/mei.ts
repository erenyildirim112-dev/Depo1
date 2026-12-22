import { eventTicks, groupBoundaries, measureTicks, TICKS_PER_QUARTER, usesGroupSplit } from '../model/duration';
import { aeuInfo, keyAlter } from '../model/pitch';
import type { Bar, Barline, Dynamic, Jump, MeasureMeta, MusicEvent, NoteEvent, Pitch, Project } from '../model/types';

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

/** Ölçü içi değiştirici takibi: armatür + o ölçüde daha önce yazılmış değiştiriciler (koma işaretleri dahil). */
class AccidentalState {
  private seen = new Map<string, string>();
  constructor(private fifths: number) {}
  /** Notanın önüne yazılacak işaret (yoksa undefined) ve duyulan değiştirici. */
  next(p: Pitch): { shown?: string; ges?: string } {
    const k = `${p.step}${p.octave}`;
    const value = p.aeu ? `k${p.aeu}` : String(p.alter);
    const current = this.seen.get(k) ?? String(keyAlter(p.step, this.fifths));
    this.seen.set(k, value);
    const aeu = aeuInfo(p.aeu);
    if (aeu) return value === current ? {} : { shown: aeu.mei };
    const ges = p.alter !== 0 ? ACCID[p.alter] : undefined;
    return value === current ? { ges } : { shown: ACCID[p.alter], ges };
  }
}

const DYN_TEXT: Record<Dynamic, string> = { pp: 'pp', p: 'p', mp: 'mp', mf: 'mf', f: 'f', ff: 'ff', sfz: 'sfz', fp: 'fp', cresc: 'cresc.', dim: 'dim.' };

export const JUMP_TEXT: Record<Jump, string> = {
  fine: 'Fine',
  dc: 'D.C.',
  'dc-fine': 'D.C. al Fine',
  'dc-coda': 'D.C. al Coda',
  ds: 'D.S.',
  'ds-fine': 'D.S. al Fine',
  'ds-coda': 'D.S. al Coda',
  'to-coda': 'To Coda',
};

/** Artikülasyonların MEI artic değeri (fermata ayrı öğedir). */
function articAttr(e: MusicEvent): string {
  const a = (e.artic ?? []).filter((x) => x !== 'ferm');
  return a.length ? ` artic="${a.join(' ')}"` : '';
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
  /** MEI porte numarası (1'den). */
  staffN: number;
  acc: AccidentalState;
  tieIn: boolean;
  lyricOpen: boolean;
  harms: string[];
  /** Satırın son ölçüsündeki son olayın id'si: oradan çıkan bağ, satır sonuna kadar çizilir. */
  lineEndId?: string;
  beatsPlusOne: number;
}

function noteXml(id: string, p: Pitch, ctx: Ctx, dur: string | null, tie?: string, inner = '', artic = ''): string {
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
  return `<note ${attrs}${artic}${inner ? `>${inner}</note>` : '/>'}`;
}

function eventXml(e: MusicEvent, ctx: Ctx): string {
  const S = ctx.staffN;
  if (e.chord) ctx.harms.push(`<harm staff="${S}" startid="#${e.id}" place="above">${esc(e.chord)}</harm>`);
  if (e.dyn) ctx.harms.push(`<dynam staff="${S}" startid="#${e.id}" place="below">${DYN_TEXT[e.dyn]}</dynam>`);
  if (e.artic?.includes('ferm')) ctx.harms.push(`<fermata staff="${S}" startid="#${e.id}" place="above"/>`);
  if (e.kind === 'rest') {
    ctx.tieIn = false;
    return `<rest xml:id="${e.id}" ${durAttrs(e)}/>`;
  }
  const n = e as NoteEvent;
  let tie = ctx.tieIn ? (n.tieNext ? 'm' : 't') : n.tieNext ? 'i' : undefined;
  if (n.tieNext && ctx.lineEndId === n.id) {
    // Bağ sonraki satıra geçiyor: bu satırda notadan satır sonuna kadar yarım bağ.
    tie = ctx.tieIn ? 't' : undefined;
    ctx.harms.push(`<tie staff="${S}" startid="#${n.id}" tstamp2="0m+${ctx.beatsPlusOne}"/>`);
  }
  ctx.tieIn = !!n.tieNext;
  let lyric = '';
  if (n.lyric) {
    lyric = syl(n.lyric, ctx.lyricOpen);
    ctx.lyricOpen = n.lyric.endsWith('-');
  }
  if (n.pitches.length === 1) return noteXml(n.id, n.pitches[0], ctx, durAttrs(n), tie, lyric, articAttr(n));
  const notes = n.pitches.map((p, i) => noteXml(`${n.id}_${i}`, p, ctx, null, tie)).join('');
  return `<chord xml:id="${n.id}" ${durAttrs(n)}${articAttr(n)}>${notes}${lyric}</chord>`;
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

export interface MeiLine {
  /** Satırın ilk ölçüsünün sırası (0'dan). */
  first: number;
  count: number;
  mei: string;
  /** Satırdaki en kalabalık ölçünün sığması için gereken genişlik (Verovio birimi; çizgi aralığı = 180). */
  need: number;
}

const SPACE = 180;

/** Bir ölçünün rahat okunması için gereken yaklaşık genişlik (Verovio birimi). */
export function measureNeed(bar: Bar, meter: Project['meter']): number {
  // Aralık süreyle orantılı: her olay ölçünün (süre / ölçü süresi) kadarını alır.
  // Gereken ölçü genişliği = en "dar" kalan olayın asgari genişliği × ölçü süresi / olay süresi.
  const M = measureTicks(meter);
  let sum = 0;
  let prop = 0;
  for (const e of bar.events) {
    let w = e.kind === 'note' ? 1.5 : 1.2;
    if (e.dur.dots) w += 0.4;
    if (e.kind === 'note') {
      if (e.pitches.some((x) => x.alter !== 0)) w += 0.7;
      if (e.lyric) w = Math.max(w, e.lyric.replace(/-$/, '').length * 0.75 + 0.9);
    }
    sum += w;
    prop = Math.max(prop, (w * M) / eventTicks(e));
  }
  return (Math.max(sum, prop * 0.8) + 0.8) * SPACE;
}

/** Satır başındaki anahtar + armatür + usul genişliği (yaklaşık). */
export function headerUnits(project: Project): number {
  return (3.6 + Math.abs(project.key.fifths) * 0.9 + 2.0) * SPACE;
}

/** Ölçüye ait (porteden bağımsız) işaretler: segno/coda ve yönlendirmeler, üst portenin üstüne. */
function measureMarks(meta: MeasureMeta, project: Project): string {
  const out: string[] = [];
  if (meta.sign) out.push(`<repeatMark staff="1" tstamp="1" place="above" func="${meta.sign}"/>`);
  if (meta.jump) {
    const t = project.meter.count;
    out.push(`<dir staff="1" tstamp="${t}" place="above"><rend fontstyle="italic" fontweight="bold">${JUMP_TEXT[meta.jump]}</rend></dir>`);
  }
  return out.join('');
}

function measureXmls(project: Project, lineStarts: Set<number>, lineEnds: Set<number>): string[] {
  const ctxs: Ctx[] = project.staves.map((_, si) => ({
    staffN: si + 1,
    acc: new AccidentalState(project.key.fifths),
    tieIn: false,
    lyricOpen: false,
    harms: [],
    beatsPlusOne: project.meter.count + 1,
  }));
  return project.measures.map((meta, i) => {
    const controls: string[] = [];
    const staffXml = project.staves
      .map((st, si) => {
        const ctx = ctxs[si];
        ctx.acc = new AccidentalState(project.key.fifths);
        ctx.harms = [];
        if (lineStarts.has(i)) ctx.tieIn = false;
        const bar = st.voices[0].bars[i] ?? { events: [] };
        ctx.lineEndId = lineEnds.has(i) ? bar.events[bar.events.length - 1]?.id : undefined;
        const layer = layerXml(bar, project, ctx);
        controls.push(...ctx.harms);
        return `<staff n="${si + 1}"><layer n="1">${layer}</layer></staff>`;
      })
      .join('');
    const left = meta.left ? ` left="rptstart"` : '';
    const right = meta.right !== 'single' ? ` right="${BARLINE[meta.right]}"` : '';
    return `<measure xml:id="${meta.id}" n="${i + 1}"${left}${right}>${staffXml}${controls.join('')}${measureMarks(meta, project)}</measure>`;
  });
}

/** Ölçüleri art arda dizer; ardışık aynı numaralı volta ölçülerini <ending> içine alır. */
function assemble(project: Project, xs: string[], from: number, to: number, between: (i: number) => string = () => ''): string {
  const out: string[] = [];
  let i = from;
  while (i < to) {
    const n = project.measures[i].ending;
    if (!n) {
      out.push(between(i) + xs[i]);
      i++;
      continue;
    }
    const group: string[] = [];
    const first = i;
    while (i < to && project.measures[i].ending === n) {
      group.push((i > first ? between(i) : '') + xs[i]);
      i++;
    }
    out.push(`${between(first)}<ending xml:id="end-${project.measures[first].id}" n="${n}" label="${n}." lendsym="angledown">${group.join('')}</ending>`);
  }
  return out.join('');
}

function wrap(project: Project, section: string): string {
  const clefOf = (c: string) => (c === 'F' ? 'clef.shape="F" clef.line="4"' : 'clef.shape="G" clef.line="2"');
  const defs = project.staves.map((st, si) => `<staffDef n="${si + 1}" lines="5" ${clefOf(st.clef)}/>`).join('');
  const grp = project.staves.length > 1 ? `<staffGrp symbol="brace" bar.thru="true">${defs}</staffGrp>` : `<staffGrp>${defs}</staffGrp>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.1">',
    `<meiHead><fileDesc><titleStmt><title>${esc(project.title)}</title>${
      project.composer ? `<respStmt><persName role="composer">${esc(project.composer)}</persName></respStmt>` : ''
    }</titleStmt><pubStmt/></fileDesc></meiHead>`,
    '<music><body><mdiv><score>',
    `<scoreDef ${keyAttr(project.key.fifths)} ${meterAttrs(project)}>`,
    grp,
    '</scoreDef>',
    `<section>${section}</section>`,
    '</score></mdiv></body></music></mei>',
  ].join('');
}

/** Projeyi tek MEI 5 belgesine çevirir (dışa aktarma ve testler için). `measuresPerLine` verilirse <sb/> ile satır keser. */
export function projectToMei(project: Project, opts: MeiOptions = {}): string {
  const perLine = opts.measuresPerLine;
  const xs = measureXmls(project, new Set([0]), new Set());
  return wrap(project, assemble(project, xs, 0, xs.length, (i) => (perLine && i > 0 && i % perLine === 0 ? '<sb/>' : '')));
}

/**
 * Her satırı ayrı bir MEI belgesi olarak üretir. Satırlar ayrı çizilir: böylece her satırın ölçüleri
 * eşit genişlikte olur, kalabalık satır yalnız kendisi küçülür ve değişiklikte yalnız değişen satır
 * yeniden çizilir (önbellek, aynı MEI metnine göre).
 */
export function projectToMeiLines(project: Project, perLine: number, opts: { pad?: boolean } = { pad: true }): MeiLine[] {
  const n = project.measures.length;
  const starts = new Set<number>();
  const ends = new Set<number>();
  for (let i = 0; i < n; i += perLine) {
    starts.add(i);
    ends.add(Math.min(n, i + perLine) - 1);
  }
  const xs = measureXmls(project, starts, ends);
  const lines: MeiLine[] = [];
  for (let i = 0; i < n; i += perLine) {
    const count = Math.min(perLine, n - i);
    // Eksik son satır görünmez boş ölçülerle tamamlanır: ölçü genişlikleri diğer satırlarla aynı kalır.
    const empty = project.staves.map((_, si) => `<staff n="${si + 1}"><layer n="1"><mSpace/></layer></staff>`).join('');
    const pad = opts.pad
      ? Array.from({ length: perLine - count }, (_, k) => `<measure xml:id="pad-${k}" right="invis">${empty}</measure>`).join('')
      : '';
    const bars = project.staves.flatMap((st) => st.voices[0].bars.slice(i, i + count));
    const need = Math.max(0, ...bars.map((b) => measureNeed(b, project.meter)));
    // Baştaki <sb/>: Verovio "kodlanmış kesme" kipinde kalsın ve satırı tek sistemde sayfa genişliğine sığdırsın.
    lines.push({ first: i, count, need, mei: wrap(project, '<sb/>' + assemble(project, xs, i, i + count) + pad) });
  }
  return lines;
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

