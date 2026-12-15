import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { writeAt } from '../../src/model/edit';
import { createProject, d, p } from '../../src/model/factory';
import { METER_OPTIONS } from '../../src/model/meter';
import { rebar } from '../../src/model/rebar';
import { sampleProject } from '../../src/model/sample';
import type { Project } from '../../src/model/types';
import { fromMusicXml, toMusicXml } from '../../src/io/musicxml';

const parse = (s: string) => new DOMParser().parseFromString(s, 'application/xml') as unknown as Document;

/** Kimlikleri atıp karşılaştırılabilir model. */
function strip(pr: Project) {
  return {
    title: pr.title,
    composer: pr.composer,
    key: pr.key,
    meter: pr.meter,
    tempo: pr.tempo,
    clef: pr.staves[0].clef,
    measures: pr.measures.map(({ right, left }) => ({ right, ...(left ? { left } : {}) })),
    bars: pr.staves[0].voices[0].bars.map((b) =>
      b.events.map((e) => ({
        kind: e.kind,
        dur: e.dur,
        ...(e.kind === 'note' ? { pitches: e.pitches, ...(e.tieNext ? { tieNext: true } : {}), ...(e.lyric ? { lyric: e.lyric } : {}) } : {}),
        ...(e.chord ? { chord: e.chord } : {}),
        ...(e.tuplet ? { tuplet: [e.tuplet.num, e.tuplet.numbase] } : {}),
      })),
    ),
  };
}

const roundTrip = (pr: Project) => fromMusicXml(toMusicXml(pr), parse);

describe('MusicXML gidiş-dönüş (yaz → oku → aynı model)', () => {
  it('örnek ezgi: perdeler, süreler, bağ, söz, akor, çizgiler, ton, usul, tempo', () => {
    const pr = sampleProject();
    const r = roundTrip(pr);
    expect(r.fixedBars).toEqual([]);
    expect(strip(r.project)).toEqual(strip(pr));
  });

  it('her usulde (aksaklar dahil) ve Fa anahtarında', () => {
    for (const o of METER_OPTIONS) {
      const pr = rebar(sampleProject(), o.meter);
      pr.staves[0].clef = 'F';
      pr.key = { fifths: -3, mode: 'major' };
      const r = roundTrip(pr);
      expect(strip(r.project), o.id).toEqual(strip(pr));
    }
  });

  it('akor (çok sesli nota), noktalı, değiştiriciler, karmaşık akor sembolleri, tekrar işaretleri', () => {
    let pr = createProject({ measures: 3, title: 'Ah & <Vah>', composer: 'Anonim' });
    pr = writeAt(pr, { bar: 0, tick: 0 }, { kind: 'note', pitches: [p('C4'), p('E4'), p('G#4')], dur: d('4.'), extra: { chord: 'C+' } }).project;
    pr = writeAt(pr, { bar: 0, tick: 720 }, { kind: 'note', pitches: [p('Bb4')], dur: d('8'), extra: { chord: 'F#m7b5/C' } }).project;
    pr = writeAt(pr, { bar: 1, tick: 0 }, { kind: 'note', pitches: [p('F##4')], dur: d('16'), extra: { chord: 'Ebmaj7' } }).project;
    pr.measures[0].left = 'repeat-start';
    pr.measures[1].right = 'repeat-end';
    pr.measures[2].right = 'double';
    const r = roundTrip(pr);
    expect(strip(r.project)).toEqual(strip(pr));
  });

  it('triole', () => {
    const pr = createProject({ measures: 1 });
    const t = { id: 't1', num: 3, numbase: 2 };
    pr.staves[0].voices[0].bars[0] = {
      events: [
        { id: 'a', kind: 'note', pitches: [p('C5')], dur: d('8'), tuplet: t },
        { id: 'b', kind: 'note', pitches: [p('D5')], dur: d('8'), tuplet: t },
        { id: 'c', kind: 'note', pitches: [p('E5')], dur: d('8'), tuplet: t },
        { id: 'r', kind: 'rest', dur: d('4.') },
        { id: 'r2', kind: 'rest', dur: d('8') },
        { id: 'r3', kind: 'rest', dur: d('4') },
      ],
    };
    const r = roundTrip(pr);
    expect(strip(r.project)).toEqual(strip(pr));
  });

  it('MusicXML yapısı: değiştirici yalnız gerektiğinde, kirişler, harmony, tam ölçü esi', () => {
    const xml = toMusicXml(sampleProject());
    expect(xml).toContain('<accidental>sharp</accidental>');
    expect(xml).toContain('<beam number="1">begin</beam>');
    expect(xml).toContain('<kind text="m">minor</kind>');
    expect(xml).toContain('<syllabic>begin</syllabic>');
    expect(xml).toContain('<bar-style>light-heavy</bar-style>');
    expect(toMusicXml(createProject({ measures: 1 }))).toContain('<rest measure="yes"/>');
  });

  it('başka programdan gelen dosya: divisions farkı, kind text yok, eksik ölçü (anacrusis) esle tamamlanır', () => {
    const xml = `<?xml version="1.0"?><score-partwise version="3.1"><movement-title>Dış</movement-title>
      <part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list>
      <part id="P1">
        <measure number="0"><attributes><divisions>2</divisions><key><fifths>2</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
          <harmony><root><root-step>D</root-step></root><kind>dominant</kind></harmony>
          <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note></measure>
        <measure number="1"><note><pitch><step>A</step><octave>4</octave></pitch><duration>6</duration><voice>1</voice><type>half</type><dot/></note>
          <note><backup/></note></measure>
      </part></score-partwise>`;
    const r = fromMusicXml(xml, parse);
    expect(r.project.title).toBe('Dış');
    expect(r.project.key.fifths).toBe(2);
    expect(r.project.meter).toEqual({ count: 3, unit: 4, groups: [1, 1, 1] });
    expect(r.fixedBars).toEqual([1]);
    const b0 = r.project.staves[0].voices[0].bars[0].events;
    expect(b0[0]).toMatchObject({ kind: 'note', chord: 'D7', dur: { base: 4, dots: 0 } });
    expect(b0.reduce((a, e) => a + (e.dur.base === 2 ? 960 : 480), 0)).toBe(1440);
  });

  it('MusicXML olmayan dosya anlaşılır hata verir', () => {
    expect(() => fromMusicXml('<html></html>', parse)).toThrow(/MusicXML/);
  });
});
