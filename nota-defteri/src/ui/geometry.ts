/**
 * Verovio SVG'si ile model arasında konum eşlemesi (ekran koordinatları).
 * Verovio, MEI'deki xml:id'leri SVG öğelerine id olarak taşır: ölçü = MeasureMeta.id, nota/es = olay id'si.
 */
import { eventTicks } from '../model/duration';
import type { Pos } from '../model/edit';
import { bottomLine, fromDiatonic } from '../model/pitch';
import type { Pitch, Project } from '../model/types';

export interface StaffBox {
  bar: number;
  /** Porte sırası (0: üst). */
  staff: number;
  left: number;
  right: number;
  /** Üst ve alt çizginin y'si. */
  top: number;
  bottom: number;
  /** Çizgi aralığı (px). */
  space: number;
}

const byId = (root: Element, id: string) => root.querySelector<SVGGraphicsElement>(`[id="${id.replace(/"/g, '')}"]`);

export function staffBoxes(root: Element, project: Project): StaffBox[] {
  const out: StaffBox[] = [];
  project.measures.forEach((m, bar) => {
    const g = byId(root, m.id);
    if (!g) return;
    const staves = [...g.children].filter((c) => c.classList?.contains('staff'));
    staves.forEach((staffEl, si) => {
      const lines = [...staffEl.children].filter((c) => c.tagName.toLowerCase() === 'path').slice(0, 5);
      if (lines.length < 5) return;
      const rs = lines.map((l) => l.getBoundingClientRect());
      const cy = (r: DOMRect) => r.top + r.height / 2;
      const top = cy(rs[0]);
      const bottom = cy(rs[4]);
      out.push({ bar, staff: si, left: rs[0].left, right: rs[0].right, top, bottom, space: (bottom - top) / 4 });
    });
  });
  return out;
}

interface EvBox {
  idx: number;
  start: number;
  end: number;
  x: number;
  /** Nota başının dikey merkezi (notalarda). */
  y: number | null;
  kind: 'note' | 'rest';
}

export function eventBoxes(root: Element, project: Project, bar: number, staff = 0): EvBox[] {
  const b = (project.staves[staff] ?? project.staves[0]).voices[0].bars[bar];
  if (!b) return [];
  let t = 0;
  const out: EvBox[] = [];
  b.events.forEach((e, idx) => {
    const start = t;
    t += eventTicks(e);
    const el = byId(root, e.id);
    if (!el) return;
    const head = el.querySelector('.notehead') ?? el;
    const r = head.getBoundingClientRect();
    out.push({ idx, start, end: t, x: r.left + r.width / 2, y: e.kind === 'note' ? r.top + r.height / 2 : null, kind: e.kind });
  });
  return out;
}

export interface Hit {
  pos: Pos;
  pitch: Pitch;
  select: boolean;
}

/** Dokunulan noktayı konuma ve perdeye çevirir. Notanın üstüne (ya da çok yakınına) dokunulduysa seçim. */
export function hitTest(root: Element, project: Project, x: number, y: number, target: Element | null): Hit | null {
  const boxes = staffBoxes(root, project);
  const cands = boxes.filter((b) => x >= b.left - 2 && x <= b.right + 2 && y >= b.top - 5 * b.space && y <= b.bottom + 5 * b.space);
  if (!cands.length) return null;
  const sb = cands.reduce((a, b) => (Math.abs((a.top + a.bottom) / 2 - y) <= Math.abs((b.top + b.bottom) / 2 - y) ? a : b));
  const steps = Math.max(-10, Math.min(18, Math.round((sb.bottom - y) / (sb.space / 2))));
  const clef = project.staves[sb.staff].clef;
  const pitch = fromDiatonic(bottomLine(clef) + steps, project.key.fifths);
  const evs = eventBoxes(root, project, sb.bar, sb.staff);
  const mk = (tick: number): Pos => (sb.staff ? { bar: sb.bar, tick, staff: sb.staff } : { bar: sb.bar, tick });
  if (!evs.length) return { pos: mk(0), pitch, select: false };
  // Mürekkebin üstüne tam dokunulduysa o olay.
  const touchedId = target?.closest('g.note, g.chord, g.rest, g.mRest')?.closest('g.chord, g.note, g.rest, g.mRest')?.id;
  const bar = project.staves[sb.staff].voices[0].bars[sb.bar];
  const touched = touchedId ? evs.find((e) => bar.events[e.idx].id === touchedId) : undefined;
  const nearest = touched ?? evs.reduce((a, b) => (Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b));
  const close = nearest.y !== null && Math.abs(nearest.y - y) <= sb.space * 0.9 && Math.abs(nearest.x - x) <= sb.space * 1.4;
  const select = nearest.kind === 'note' && (!!touched || close);
  return { pos: mk(nearest.start), pitch, select };
}

export interface CursorDraw {
  x: number;
  y: number;
  space: number;
  ledgers: number[];
}

/** İmlecin çizileceği yer (ekran koordinatı). */
export function cursorGeometry(root: Element, project: Project, pos: Pos, pitch: Pitch): CursorDraw | null {
  const staff = pos.staff ?? 0;
  const sb = staffBoxes(root, project).find((b) => b.bar === pos.bar && b.staff === staff);
  if (!sb) return null;
  const evs = eventBoxes(root, project, pos.bar, staff);
  let x: number;
  const cov = evs.find((e) => e.start <= pos.tick && pos.tick < e.end);
  if (!cov) x = sb.left + sb.space * 2;
  else {
    const nextX = evs.find((e) => e.start >= cov.end)?.x ?? sb.right - sb.space;
    const frac = (pos.tick - cov.start) / (cov.end - cov.start);
    x = cov.x + (nextX - cov.x) * frac;
    // Tam ölçü esi ortada durur; imleç ölçü başına gelsin.
    const single = evs.length === 1 && project.staves[staff].voices[0].bars[pos.bar].events[0].kind === 'rest';
    if (single && pos.tick === 0) x = Math.min(x, sb.left + (sb.right - sb.left) * 0.25);
  }
  const d = (pitch.octave * 7 + 'CDEFGAB'.indexOf(pitch.step)) - bottomLine(project.staves[staff].clef);
  const y = sb.bottom - (d * sb.space) / 2;
  const ledgers: number[] = [];
  for (let k = -2; k >= d; k -= 2) ledgers.push(sb.bottom - (k * sb.space) / 2);
  for (let k = 10; k <= d; k += 2) ledgers.push(sb.bottom - (k * sb.space) / 2);
  return { x, y, space: sb.space, ledgers };
}
