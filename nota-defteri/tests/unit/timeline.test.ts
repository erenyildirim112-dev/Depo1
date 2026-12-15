import { describe, expect, it } from 'vitest';
import { createProject, bar } from '../../src/model/factory';
import { sampleProject } from '../../src/model/sample';
import { setBarline } from '../../src/model/edit';
import { buildTimeline, measureOrder, ticksToSec } from '../../src/play/timeline';

describe('çalma zaman çizelgesi', () => {
  it('bağlı notalar tek ses olur; esler ses üretmez', () => {
    const tl = buildTimeline(sampleProject());
    // Örnek ezgi: 29 nota, 7-8. ölçüdeki La bağlı → 28 ses.
    expect(tl.notes).toHaveLength(28);
    const last = tl.notes[tl.notes.length - 1];
    expect(last.midi).toEqual([69]);
    expect(last.len).toBe(960 + 960);
    expect(tl.marks).toHaveLength(30);
    expect(tl.total).toBe(8 * 1920);
  });

  it('akorlar bir sonraki akora kadar sürer', () => {
    const tl = buildTimeline(sampleProject());
    expect(tl.chords[0]).toMatchObject({ at: 0, len: 1920 });
    expect(tl.chords.at(-1)!.at + tl.chords.at(-1)!.len).toBe(tl.total);
  });

  it('metronom vuruşları ve 1 ölçü sayma', () => {
    const tl = buildTimeline(sampleProject(), { countIn: true });
    expect(tl.beats.filter((b) => b.strong)).toHaveLength(8);
    expect(tl.beats).toHaveLength(32);
    expect(tl.countIn).toHaveLength(4);
    expect(tl.countInLen).toBe(1920);
  });

  it('aksak usulde vuruşlar gruplara göre', () => {
    const p = createProject({ measures: 1, meter: { count: 9, unit: 8, groups: [2, 2, 2, 3] } });
    expect(buildTimeline(p).beats.map((b) => b.at)).toEqual([0, 480, 960, 1440]);
  });

  it('seçili notadan başlama', () => {
    const tl = buildTimeline(sampleProject(), { from: { bar: 2, tick: 480 } });
    expect(tl.notes[0]).toMatchObject({ at: 0, midi: [72] });
    expect(tl.total).toBe(6 * 1920 - 480);
  });

  it('tekrar işaretleri bir kez tekrarlanır', () => {
    let p = createProject({ measures: 4 });
    p = setBarline(p, 1, 'repeat-end');
    expect(measureOrder(p)).toEqual([0, 1, 0, 1, 2, 3]);
    p = setBarline(p, 1, 'repeat-start');
    expect(measureOrder(p)).toEqual([0, 1, 1, 2, 3]);
    void bar;
  });

  it('tempo dönüşümü', () => {
    expect(ticksToSec(480, 60)).toBe(1);
    expect(ticksToSec(1920, 120)).toBe(2);
  });
});
