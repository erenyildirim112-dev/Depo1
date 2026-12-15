import { describe, expect, it } from 'vitest';
import { analyze, buildScore, DEFAULT_AUDIO_SETTINGS, transcribe } from '../../src/audio/transcribe';
import { detectKey, spellMidi } from '../../src/audio/key';
import { barIsFull } from '../../src/model/factory';
import { HUMAN, MELODIES, synthesize, type Melody, type Voice } from './ses/synth';

function score(m: Melody, v: Voice, seed: number) {
  const { samples, truth } = synthesize(m, v, seed);
  const raw = analyze(samples);
  const { grid, info } = buildScore(raw, { ...DEFAULT_AUDIO_SETTINGS, meter: m.meter });
  // Izgara birimi on altılık: dörtlük = 4 birim.
  const g0 = grid[0]?.at ?? 0;
  const t0 = truth[0].at;
  const found = new Map(grid.map((g) => [g.at - g0, g]));
  let pitchOk = 0;
  let rhythmOk = 0;
  for (const t of truth) {
    const g = found.get(Math.round((t.at - t0) * 4));
    if (g && g.midi === t.midi) pitchOk++;
    if (g && g.len === Math.round(t.len * 4)) rhythmOk++;
  }
  return { pitch: pitchOk / truth.length, rhythm: rhythmOk / truth.length, info, raw, grid, truth };
}

describe('sesten nota: sentetik insan sesi kümesi', () => {
  const results: { name: string; pitch: number; rhythm: number }[] = [];
  for (const m of MELODIES) {
    for (const seed of [1, 2, 3]) {
      it(`${m.name} (tohum ${seed})`, () => {
        const r = score(m, HUMAN, seed);
        results.push({ name: `${m.name}/${seed}`, pitch: r.pitch, rhythm: r.rhythm });
        expect(Math.abs(r.info.bpm - m.bpm) / m.bpm, `tempo ${r.info.bpm} ≠ ${m.bpm}`).toBeLessThan(0.06);
        expect(r.pitch).toBeGreaterThanOrEqual(0.9);
      });
    }
  }
  it('toplam: perde ≥ %97, ritim ≥ %95', () => {
    const n = results.length;
    const pitch = results.reduce((s, r) => s + r.pitch, 0) / n;
    const rhythm = results.reduce((s, r) => s + r.rhythm, 0) / n;
    console.log(results.map((r) => `${r.name}: perde ${(r.pitch * 100).toFixed(1)} ritim ${(r.rhythm * 100).toFixed(1)}`).join('\n'));
    console.log(`TOPLAM perde %${(pitch * 100).toFixed(1)} ritim %${(rhythm * 100).toFixed(1)}`);
    expect(pitch).toBeGreaterThanOrEqual(0.97);
    expect(rhythm).toBeGreaterThanOrEqual(0.95);
  });
});

describe('sesten nota: ayrıntılar', () => {
  it('akort kayması bir yarım tonu aşsa da ikinci yarı kaymaz', () => {
    const r = score(MELODIES[0], { ...HUMAN, offsetCents: 20, driftCents: 140 }, 7);
    expect(r.pitch).toBeGreaterThanOrEqual(0.96);
  });

  it('gürültülü kayıt ve yavaşlayan icra', () => {
    const r = score(MELODIES[3], { ...HUMAN, noise: 0.06, tempoDrift: 0.93 }, 5);
    expect(r.pitch).toBeGreaterThanOrEqual(0.95);
    expect(r.rhythm).toBeGreaterThanOrEqual(0.9);
  });

  it('ölçü başı: öncüllü ezgide ilk nota 4. vuruşa yazılır', () => {
    const m = MELODIES[1]; // öncül 3 dörtlük boş, ilk nota 4. vuruşta
    const { samples } = synthesize(m, HUMAN, 1);
    const raw = analyze(samples);
    const { info, events } = buildScore(raw, { ...DEFAULT_AUDIO_SETTINGS, meter: m.meter });
    expect(info.downbeat).toBe(12);
    expect(events[0].kind).toBe('rest');
  });

  it('ton tespiti ve tona göre yazım (La minörde Sol♯, Fa majörde Si♭)', () => {
    const { samples } = synthesize(MELODIES[1], HUMAN, 2);
    const { info } = buildScore(analyze(samples), { ...DEFAULT_AUDIO_SETTINGS, meter: MELODIES[1].meter });
    expect(info.key).toEqual({ fifths: 0, mode: 'minor' });
    expect(spellMidi(68, { fifths: 0, mode: 'minor' })).toEqual({ step: 'G', octave: 4, alter: 1 });
    expect(spellMidi(70, { fifths: -1, mode: 'major' })).toEqual({ step: 'B', octave: 4, alter: -1 });
    expect(spellMidi(66, { fifths: 2, mode: 'major' })).toEqual({ step: 'F', octave: 4, alter: 1 });
    expect(spellMidi(61, { fifths: -3, mode: 'major' })).toEqual({ step: 'D', octave: 4, alter: -1 });
    expect(detectKey([60, 62, 64, 65, 67, 69, 71, 72].map((midi) => ({ midi, len: 4 })))).toEqual({ fifths: 0, mode: 'major' });
  });

  it('eser: tüm ölçüler tam, son nota ölçü sonuna uzar, erkek sesi bir oktav yukarı yazılır; Tempo ×2 süreleri iki katına çıkarır', () => {
    const m = MELODIES[0];
    const { samples } = synthesize(m, HUMAN, 1);
    const source = { name: 'Deneme', duration: 18, notes: analyze(samples), settings: { ...DEFAULT_AUDIO_SETTINGS, meter: m.meter } };
    const { project, info } = transcribe(source);
    expect(info.shift).toBe(12);
    expect(project.folderId).toBe('sesten-nota');
    expect(project.tempo).toBe(Math.round(info.bpm));
    const bars = project.staves[0].voices[0].bars;
    expect(bars.every((b) => barIsFull(b, m.meter))).toBe(true);
    expect(bars.length).toBe(7);
    const first = bars[0].events[0];
    expect(first.kind === 'note' && first.pitches[0]).toEqual({ step: 'A', octave: 4, alter: 0 });
    // Yeniden ayar aynı eseri günceller.
    const again = transcribe({ ...source, settings: { ...source.settings, tempoFactor: 2 } }, project);
    expect(again.project.id).toBe(project.id);
    expect(again.info.bpm).toBeCloseTo(info.bpm * 2, 0);
    const n2 = again.project.staves[0].voices[0].bars.length;
    expect(n2 === 13 || n2 === 14).toBe(true);
    const firstNote = again.project.staves[0].voices[0].bars.flatMap((b) => b.events).find((e) => e.kind === 'note')!;
    expect(firstNote.dur).toEqual({ base: 2, dots: 0 });
  });
});
