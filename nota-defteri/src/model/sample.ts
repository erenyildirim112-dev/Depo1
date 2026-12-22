import { bar, createProject } from './factory';
import type { Project } from './types';

/**
 * Örnek ezgi (bu proje için yazılmış özgün bir melodi, La minör, 4/4).
 * Akor sembolü, söz, bağ, noktalı nota, sekizlik kirişleri ve değiştirici içerir;
 * Verovio çiziminin ve modelin uçtan uca sınanmasında kullanılır.
 */
export function sampleProject(now = Date.now()): Project {
  const proj = createProject({ title: 'Örnek Ezgi', composer: 'Nota Defteri', measures: 8, now });
  proj.key = { fifths: 0, mode: 'minor' };
  proj.tempo = 96;
  const bars = [
    bar([['A4', '4', { chord: 'Am', lyric: 'Bir' }], ['C5', '4', { lyric: 'ez-' }], ['E5', '4', { lyric: 'gi' }], ['D5', '8', { lyric: 'yaz-' }], ['C5', '8', { lyric: 'dım' }]]),
    bar([['B4', '4.', { chord: 'E7', lyric: 'ak-' }], ['A4', '8', { lyric: 'şam' }], ['G#4', '2', { lyric: 'üs-' }]]),
    bar([['A4', '8', { chord: 'Am', lyric: 'tü-' }], ['B4', '8', { lyric: 'ne' }], ['C5', '8'], ['D5', '8'], ['E5', '2', { lyric: 'sen' }]]),
    bar([['F5', '4', { chord: 'Dm', lyric: 'gel' }], ['E5', '4', { lyric: 'de' }], ['D5', '2', { lyric: 'dinle' }]]),
    bar([['D5', '4.', { chord: 'Dm', lyric: 'şar-' }], ['C5', '8', { lyric: 'kı-' }], ['B4', '4', { chord: 'E', lyric: 'mı' }], ['A4', '4', { lyric: 'bu' }]]),
    bar([['G#4', '4', { chord: 'E7', lyric: 'ge-' }], ['A4', '4', { lyric: 'ce' }], ['B4', '2', { lyric: 'son' }]]),
    bar([['C5', '8', { chord: 'Am', lyric: 'ka-' }], ['B4', '8', { lyric: 'dar' }], ['A4', '8'], ['G#4', '8'], ['A4', '2', { tieNext: true, lyric: 'yaz' }]]),
    bar([['A4', '2'], ['r', '2']]),
  ];
  proj.staves[0].voices[0].bars = bars;
  proj.measures[3].right = 'double';
  return proj;
}
