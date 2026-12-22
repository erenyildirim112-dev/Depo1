import { describe, expect, it } from 'vitest';
import { chordMidi, parseChord } from '../../src/model/chords';
import { invalidBars } from '../../src/model/factory';
import { keyName, midi, pitchLabel } from '../../src/model/pitch';
import { sampleProject } from '../../src/model/sample';
import { PARTS, partView, transposeChord, transposeKey, transposeProject } from '../../src/model/transpose';
import type { NoteEvent, Project } from '../../src/model/types';

const notes = (p: Project) => p.staves[0].voices[0].bars.flatMap((b) => b.events).filter((e): e is NoteEvent => e.kind === 'note');

describe('ton transpozesi', () => {
  it('yeni ton adları', () => {
    expect(keyName(transposeKey({ fifths: 0, mode: 'major' }, 2))).toBe('Re majör');
    expect(keyName(transposeKey({ fifths: 0, mode: 'major' }, 1))).toBe('Re♭ majör');
    expect(keyName(transposeKey({ fifths: 0, mode: 'major' }, -1))).toBe('Si majör');
    expect(keyName(transposeKey({ fifths: 0, mode: 'minor' }, -2))).toBe('Sol minör');
    expect(keyName(transposeKey({ fifths: 0, mode: 'minor' }, 3))).toBe('Do minör');
    expect(keyName(transposeKey({ fifths: -2, mode: 'major' }, 2))).toBe('Do majör');
    expect(keyName(transposeKey({ fifths: 0, mode: 'major' }, 6))).toBe('Sol♭ majör');
  });

  it('tüm 12 yarım tonda: perdeler doğru kayar, yazım tona uyar, ölçüler tam kalır', () => {
    const p = sampleProject();
    for (let s = -11; s <= 11; s++) {
      const t = transposeProject(p, s);
      expect(invalidBars(t)).toEqual([]);
      notes(p).forEach((n, i) => expect(midi(notes(t)[i].pitches[0]), `${s}`).toBe(midi(n.pitches[0]) + s));
      // Tona ait notalar değiştiricisiz/armatürle yazılır: aşırı değiştirici yok.
      expect(notes(t).every((n) => Math.abs(n.pitches[0].alter) <= 1)).toBe(true);
    }
  });

  it('La minör → Si minör: Sol♯ → La♯ olur (Si♭ değil)', () => {
    const t = transposeProject(sampleProject(), 2);
    expect(keyName(t.key)).toBe('Si minör');
    expect(notes(t).map((n) => pitchLabel(n.pitches[0]))).toContain('La♯4');
    expect(notes(t)[0].chord).toBe('Bm');
    expect(notes(t).map((n) => n.chord).filter(Boolean)).toContain('F#7');
  });

  it('akor sembolleri', () => {
    expect(transposeChord('F#m7/C#', 1, 1)).toBe('Gm7/D');
    expect(transposeChord('Bb', 2, 1)).toBe('C');
    expect(transposeChord('E7', -1, 0)).toBe('Eb7');
    expect(transposeChord('N.C.', 3, 2)).toBe('N.C.');
  });

  it('partiler: Si♭ partisi büyük ikili yukarı, Mi♭ alto için uygun oktav', () => {
    const p = sampleProject();
    const sib = partView(p, PARTS.find((x) => x.id === 'sib')!);
    expect(keyName(sib.key)).toBe('Si minör');
    expect(midi(notes(sib)[0].pitches[0])).toBe(midi(notes(p)[0].pitches[0]) + 2);
    const mib = partView(p, PARTS.find((x) => x.id === 'mib')!);
    expect(keyName(mib.key)).toBe('Fa♯ minör');
    expect(midi(notes(mib)[0].pitches[0]) - midi(notes(p)[0].pitches[0])).toBe(-3);
  });
});

describe('akor çözümleme', () => {
  it('nitelikler', () => {
    expect(parseChord('Am')!.intervals).toEqual([0, 3, 7]);
    expect(parseChord('D7')!.kind).toBe('dominant');
    expect(parseChord('Fmaj7')!.intervals).toEqual([0, 4, 7, 11]);
    expect(parseChord('Bbm7b5')!.root).toEqual({ step: 'B', alter: -1 });
    expect(parseChord('C/G')!.bass).toEqual({ step: 'G', alter: 0 });
    expect(parseChord('xyz')).toBeNull();
  });
  it('çalınacak notalar', () => {
    expect(chordMidi('C')).toEqual([36, 48, 52, 55]);
    expect(chordMidi('Am')).toEqual([45, 57, 60, 64]);
  });
});
