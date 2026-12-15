import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { beforeAll, describe, expect, it } from 'vitest';
import { writeAt } from '../../src/model/edit';
import { bar, d, p } from '../../src/model/factory';
import { sampleProject } from '../../src/model/sample';
import type { Project } from '../../src/model/types';
import { EngraveLog, engraveLines, lineScale } from '../../src/render/engraver';
import { headerUnits, measureNeed, projectToMeiLines } from '../../src/render/mei';

let tk: VerovioToolkit;
beforeAll(async () => {
  tk = new VerovioToolkit(await (createVerovioModule as unknown as (o: object) => Promise<never>)({ printErr: new EngraveLog().push, print: () => {} }));
});

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

/** SVG'deki her ölçünün porte çizgisi uzunluğu. */
function widths(svg: string): number[] {
  return svg
    .split('class="measure"')
    .slice(1)
    .map((m) => /<path d="M(\d+) \d+ L(\d+) \d+"/.exec(m))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => +m[2] - +m[1]);
}

const req = (pr: Project, perLine: number, width = 400) => {
  const lines = projectToMeiLines(pr, perLine);
  return { lines: lines.map((l) => ({ mei: l.mei, need: l.need })), width, scale: 44, perLine, header: headerUnits(pr) };
};

function many(n: number): Project {
  const pr = sampleProject();
  const bars = Array.from({ length: Math.ceil(n / 8) }, () => pr.staves[0].voices[0].bars).flat().slice(0, n);
  return {
    ...pr,
    measures: bars.map((_, i) => ({ id: `m${i}`, right: i === n - 1 ? 'end' : 'single' })),
    staves: [{ ...pr.staves[0], voices: [{ ...pr.staves[0].voices[0], bars: bars.map((b) => ({ events: b.events.map((e, k) => ({ ...e, id: `e${Math.random().toString(36).slice(2)}${k}` })) })) }] }],
  };
}

describe('satır satır çizim', () => {
  it('her satır tek sistem; satırdaki ölçü sayısı sabit; son satır görünmez ölçülerle tamamlanır', () => {
    const pr = sampleProject();
    const lines = projectToMeiLines(pr, 3);
    expect(lines.map((l) => [l.first, l.count])).toEqual([[0, 3], [3, 3], [6, 2]]);
    expect(lines[2].mei).toContain('xml:id="pad-0"');
    const r = engraveLines(tk, req(pr, 3));
    for (const svg of r.svgs) {
      expect(count(svg, /class="system"/g)).toBe(1);
      expect(count(svg, /class="measure"/g)).toBe(3);
    }
  });

  it('ölçüler eşit genişlikte (satır başı anahtar ve çift çizgi payı hariç, %6 içinde)', () => {
    const pr = sampleProject();
    pr.staves[0].voices[0].bars[2] = bar(Array.from({ length: 8 }, (_, i) => [['C5', 'D5', 'E5', 'F5'][i % 4], '8'] as [string, string]));
    const r = engraveLines(tk, { ...req(pr, 4), width: 1200 });
    for (const svg of r.svgs) {
      const w = widths(svg).slice(1, 3); // 2. ve 3. ölçü: anahtar ve özel çizgi yok
      expect(Math.abs(w[0] - w[1]) / w[0]).toBeLessThan(0.06);
    }
  });

  it('kalabalık satır küçülür, diğerleri küçülmez; ölçü sayısı değişmez', () => {
    const pr = sampleProject();
    const quarters = () => bar([['A4', '4'], ['B4', '4'], ['C5', '4'], ['D5', '4']]);
    pr.staves[0].voices[0].bars = pr.staves[0].voices[0].bars.map((_, i) =>
      i === 5 ? bar(Array.from({ length: 16 }, (_, k) => [['C5', 'D5', 'E5', 'F5'][k % 4], '16'] as [string, string])) : quarters(),
    );
    const rq = req(pr, 4, 600);
    const r = engraveLines(tk, rq);
    expect(r.scales[0]).toBe(44);
    expect(r.scales[1]).toBeLessThan(r.scales[0]);
    expect(count(r.svgs[1], /class="measure"/g)).toBe(4);
    expect(measureNeed(pr.staves[0].voices[0].bars[5], pr.meter)).toBeGreaterThan(measureNeed(pr.staves[0].voices[0].bars[3], pr.meter));
    expect(lineScale(rq, 0)).toBe(44);
  });

  it('satır sonundaki bağ, satır sonuna kadar çizilir', () => {
    const pr = sampleProject();
    // 4. ölçünün son notası 5. ölçüye bağlı olsun.
    const p2 = writeAt(pr, { bar: 3, tick: 960 }, { kind: 'note', pitches: [p('D5')], dur: d('1') }).project;
    const lines = projectToMeiLines(p2, 4);
    expect(lines[0].mei).toMatch(/<tie staff="1" startid="#[^"]+" tstamp2="0m\+5"\/>/);
    const r = engraveLines(tk, req(p2, 4));
    expect(count(r.svgs[0], /class="tie"/g)).toBeGreaterThan(0);
  });

  it('200 ölçülük eserde bir nota değişince yalnız o satır yeniden çizilir (< 50 ms)', () => {
    let pr = many(200);
    engraveLines(tk, req(pr, 4)); // ısınma + önbellek
    pr = writeAt(pr, { bar: 120, tick: 0 }, { kind: 'note', pitches: [p('E5')], dur: d('4') }).project;
    const t0 = performance.now();
    const rq = req(pr, 4);
    const r = engraveLines(tk, rq);
    const total = performance.now() - t0;
    expect(r.svgs).toHaveLength(50);
    console.log(`200 ölçü, tek değişiklik: MEI+çizim ${total.toFixed(1)} ms`);
    expect(total).toBeLessThan(50);
  });
});
