/** Porte düzeni: tek porte (ezgi) ya da piyano (sağ el Sol anahtarı + sol el Fa anahtarı). */
import { emptyBar } from './factory';
import { newId } from './id';
import type { Project } from './types';

export type Layout = 'single' | 'piano';

export const layoutOf = (p: Project): Layout => (p.staves.length > 1 ? 'piano' : 'single');

export function staffNames(p: Project): string[] {
  return p.staves.length > 1 ? ['Sağ el', 'Sol el'] : ['Ezgi'];
}

/** Portede nota var mı (tek porteye dönerken uyarı için). */
export function staffHasNotes(p: Project, staff: number): boolean {
  return !!p.staves[staff]?.voices.some((v) => v.bars.some((b) => b.events.some((e) => e.kind === 'note')));
}

export function setLayout(p: Project, layout: Layout): Project {
  if (layout === layoutOf(p)) return p;
  if (layout === 'single') return { ...p, staves: [p.staves[0]] };
  return {
    ...p,
    staves: [
      { ...p.staves[0], clef: 'G' },
      { id: newId('s'), clef: 'F', voices: [{ id: newId('v'), bars: p.measures.map(() => emptyBar(p.meter)) }] },
    ],
  };
}
