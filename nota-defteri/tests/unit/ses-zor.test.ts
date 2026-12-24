import { describe, expect, it } from 'vitest';
import { HARD_MELODIES, HUMAN, MELODIES, type Voice } from './ses/synth';
import { measure, type Score } from './ses/olcum';

/**
 * Zor koşullar: yankı, eşlik (akor + bas + davul), temel frekansı zayıf ses, ünsüzlü girişler ve süslemeler,
 * rubato, kadın sesi ve hepsi birden. 8 ezgi (4/4, öncüllü, 3/4, aksak 9/8, 6/8, hızlı on altılıklar, tekrar eden heceler) × 2 tohum.
 * SES_AYRINTI=1 ile her kaydın sonucu yazdırılır.
 */
const CONDITIONS: [string, Voice, { notes: number; dur: number; pos: number }][] = [
  ['temel', HUMAN, { notes: 0.98, dur: 0.94, pos: 0.97 }],
  ['yankı', { ...HUMAN, reverb: 1.2 }, { notes: 0.97, dur: 0.92, pos: 0.95 }],
  ['eşlik', { ...HUMAN, accomp: 0.7 }, { notes: 0.97, dur: 0.92, pos: 0.95 }],
  ['güçlü eşlik', { ...HUMAN, accomp: 1.2 }, { notes: 0.95, dur: 0.9, pos: 0.93 }],
  ['zayıf temel', { ...HUMAN, weakF0: true }, { notes: 0.97, dur: 0.92, pos: 0.95 }],
  ['ünsüz+süsleme', { ...HUMAN, consonant: 0.6, ornament: 0.4 }, { notes: 0.95, dur: 0.88, pos: 0.9 }],
  ['rubato', { ...HUMAN, rubato: 0.07 }, { notes: 0.97, dur: 0.92, pos: 0.95 }],
  ['kadın sesi', { ...HUMAN, transpose: 12 }, { notes: 0.97, dur: 0.92, pos: 0.95 }],
  // Hepsi birden (90 sentlik akort kayması dahil: yarım ton sınırında gerçekten belirsiz kalabilir).
  ['hepsi', { ...HUMAN, reverb: 0.8, accomp: 0.6, weakF0: true, consonant: 0.4, ornament: 0.3, rubato: 0.05, noise: 0.04 }, { notes: 0.9, dur: 0.8, pos: 0.85 }],
];

const pct = (x: number) => `${(x * 100).toFixed(0).padStart(3)}`;
const avg = (xs: Score[], k: 'notes' | 'dur' | 'pos') => xs.reduce((a, s) => a + s[k], 0) / xs.length;

describe('sesten nota: zor koşullar', () => {
  const all: Score[] = [];
  for (const [cname, v, min] of CONDITIONS) {
    it(cname, { timeout: 120_000 }, () => {
      const xs: Score[] = [];
      for (const m of [...MELODIES, ...HARD_MELODIES])
        for (const seed of [1, 2]) {
          const s = measure(m, v, seed);
          xs.push(s);
          if (process.env.SES_AYRINTI)
            console.log(`${cname.padEnd(14)} ${m.name.padEnd(24)} ${seed}  nota ${pct(s.notes)} süre ${pct(s.dur)} konum ${pct(s.pos)} tempo ${String(s.bpm).padStart(5)}${s.bpmOk ? '' : ' ✗'}${s.downbeatOk ? '' : ' ÖB✗'}`);
        }
      all.push(...xs);
      console.log(`${cname.padEnd(14)} nota ${pct(avg(xs, 'notes'))} süre ${pct(avg(xs, 'dur'))} konum ${pct(avg(xs, 'pos'))} tempo ${xs.filter((s) => s.bpmOk).length}/${xs.length} ölçübaşı ${xs.filter((s) => s.downbeatOk).length}/${xs.length}`);
      expect(avg(xs, 'notes')).toBeGreaterThanOrEqual(min.notes);
      expect(avg(xs, 'dur')).toBeGreaterThanOrEqual(min.dur);
      expect(avg(xs, 'pos')).toBeGreaterThanOrEqual(min.pos);
    });
  }
  it('genel: nota ≥ %98, konum ≥ %96', () => {
    console.log(`GENEL nota ${pct(avg(all, 'notes'))} süre ${pct(avg(all, 'dur'))} konum ${pct(avg(all, 'pos'))}`);
    expect(avg(all, 'notes')).toBeGreaterThanOrEqual(0.98);
    expect(avg(all, 'pos')).toBeGreaterThanOrEqual(0.96);
  });
});
