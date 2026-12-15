import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { beforeAll, describe, expect, it } from 'vitest';
import { bar, createProject } from '../../src/model/factory';
import { METER_OPTIONS } from '../../src/model/meter';
import { rebar } from '../../src/model/rebar';
import { sampleProject } from '../../src/model/sample';
import { engrave } from '../../src/render/engraver';
import { projectToMei } from '../../src/render/mei';

let tk: VerovioToolkit;
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule());
});

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe('MEI üretimi', () => {
  it('örnek ezgi: değiştirici, bağ, söz, akor, kiriş', () => {
    const mei = projectToMei(sampleProject());
    expect(mei).toContain('key.sig="0"');
    expect(count(mei, /accid="s"/g)).toBeGreaterThan(0); // Sol♯ La minörde işaretli
    expect(mei).toContain('tie="i"');
    expect(mei).toContain('tie="t"');
    expect(mei).toContain('<harm');
    expect(mei).toContain('wordpos="i"');
    expect(mei).toContain('<beam>');
    expect(mei).toContain('right="end"');
    expect(mei).toContain('right="dbl"');
  });

  it('ölçü içinde tekrarlanan değiştirici yeniden yazılmaz, sonraki ölçüde yazılır', () => {
    const pr = createProject({ measures: 2 });
    pr.staves[0].voices[0].bars = [
      bar([['F#4', '4'], ['F#4', '4'], ['F4', '2']]),
      bar([['F#4', '1']]),
    ];
    const mei = projectToMei(pr);
    expect(count(mei, /accid="s"/g)).toBe(2);
    expect(count(mei, /accid="n"/g)).toBe(1);
  });

  it('armatürdeki değiştirici yazılmaz ama duyulur', () => {
    const pr = createProject({ measures: 1 });
    pr.key = { fifths: 1, mode: 'major' };
    pr.staves[0].voices[0].bars = [bar([['F#4', '1']])];
    const mei = projectToMei(pr);
    expect(mei).not.toContain('accid="s"');
    expect(mei).toContain('accid.ges="s"');
    expect(mei).toContain('key.sig="1s"');
  });

  it('boş ölçü tam ölçü esi olur; satır başına ölçü sayısı <sb/> ile', () => {
    const pr = createProject({ measures: 9 });
    const mei = projectToMei(pr, { measuresPerLine: 4 });
    expect(count(mei, /<mRest/g)).toBe(9);
    expect(count(mei, /<sb\/>/g)).toBe(2);
  });

  it('aksak usul toplamalı yazılır', () => {
    const pr = rebar(sampleProject(), METER_OPTIONS.find((o) => o.id === '9/8')!.meter);
    expect(projectToMei(pr)).toContain('meter.count="2+2+2+3" meter.unit="8"');
  });

  it('özel karakterler kaçışlanır', () => {
    const pr = createProject({ title: 'Ah & <Vah> "dost"' });
    expect(projectToMei(pr)).toContain('Ah &amp; &lt;Vah&gt; &quot;dost&quot;');
  });
});

describe('Verovio çizimi', () => {
  it('örnek ezgi SVG olarak çizilir, tüm notalar ve sözler görünür', () => {
    const pr = sampleProject();
    const { svg } = engrave(tk, { mei: projectToMei(pr, { measuresPerLine: 4 }), width: 400, scale: 40 });
    expect(svg.startsWith('<svg')).toBe(true);
    const noteCount = pr.staves[0].voices[0].bars.flatMap((b) => b.events).filter((e) => e.kind === 'note').length;
    expect(count(svg, /class="note"/g)).toBe(noteCount);
    expect(count(svg, /class="measure"/g)).toBe(8);
    expect(count(svg, /class="system"/g)).toBe(2);
    expect(count(svg, /class="harm"/g)).toBe(8);
    expect(svg).toContain('dinle');
  });

  it('her usulde ve Fa anahtarında hatasız çizer', () => {
    for (const o of METER_OPTIONS) {
      const pr = rebar(sampleProject(), o.meter);
      pr.staves[0].clef = o.id === '6/8' ? 'F' : 'G';
      const { svg } = engrave(tk, { mei: projectToMei(pr, { measuresPerLine: 4 }), width: 400, scale: 40 });
      expect(count(svg, /class="measure"/g), o.id).toBe(pr.measures.length);
    }
  });

  it('200 ölçülük eser makul sürede çizilir', () => {
    let pr = sampleProject();
    const bars = pr.staves[0].voices[0].bars;
    const many = Array.from({ length: 25 }, () => bars).flat();
    pr = { ...pr, measures: many.map((_, i) => ({ id: `m${i}`, right: i === 199 ? 'end' : 'single' })), staves: [{ ...pr.staves[0], voices: [{ ...pr.staves[0].voices[0], bars: many }] }] };
    const t0 = performance.now();
    const mei = projectToMei(pr, { measuresPerLine: 4 });
    const meiMs = performance.now() - t0;
    const { ms } = engrave(tk, { mei, width: 400, scale: 40 });
    expect(meiMs).toBeLessThan(50);
    console.log(`200 ölçü: MEI ${meiMs.toFixed(1)} ms, Verovio ${ms.toFixed(0)} ms`);
  });
});
