import { describe, expect, it } from 'vitest';
import { handle, Limiter, type ModelCall } from '../../sunucu/fotograf';
import { mergePages, parsePitch, photoToProject } from '../../src/photo/convert';
import type { PhotoScore } from '../../src/photo/schema';
import { findStrips, rowInk } from '../../src/photo/strips';
import { barIsFull } from '../../src/model/factory';

const n = (pitch: string | null, dur: 'w' | 'h' | 'q' | 'e' | 's' | 't', extra: Partial<PhotoScore['measures'][0]['notes'][0]> = {}) => ({
  rest: pitch === null,
  pitches: pitch ? [pitch] : [],
  dur,
  dots: 0,
  tie: false,
  triplet: false,
  chord: null,
  lyric: null,
  ...extra,
});

const SCORE: PhotoScore = {
  title: 'Üsküdar’a Gider İken',
  composer: 'Anonim',
  key: { fifths: 0, mode: 'minor' },
  meter: { count: 2, unit: 4 },
  tempo: 80,
  clef: 'G',
  measures: [
    { left: 'repeat-start', right: 'single', notes: [n('A4', 'q', { chord: 'Am', lyric: 'Üs-' }), n('B4', 'e'), n('C5', 'e')] },
    { left: 'normal', right: 'single', notes: [n('B4', 'e'), n('G#4', 'e'), n('A4', 'q', { tie: true })] },
    { left: 'normal', right: 'repeat-end', notes: [n('A4', 'q'), n(null, 'q')] },
    { left: 'normal', right: 'single', notes: [n('E5', 'q'), n('D5', 'e', { triplet: true }), n('C5', 'e', { triplet: true }), n('B4', 'e', { triplet: true })] },
    { left: 'normal', right: 'single', notes: [n('A4', 'q')] },
  ],
  uncertain: [{ measure: 4, note: 'Triole işareti silik' }],
};

describe('fotoğraftan nota: yanıtı esere çevirme', () => {
  it('perdeler, süreler, bağ, triole, akor, söz, tekrar çizgileri', () => {
    const r = photoToProject(structuredClone(SCORE));
    const p = r.project;
    expect(p.title).toBe('Üsküdar’a Gider İken');
    expect(p.folderId).toBe('fotograftan-nota');
    expect(p.meter).toMatchObject({ count: 2, unit: 4 });
    expect(p.tempo).toBe(80);
    const bars = p.staves[0].voices[0].bars;
    expect(bars).toHaveLength(5);
    const e0 = bars[0].events[0];
    expect(e0.kind === 'note' && e0.pitches[0]).toEqual({ step: 'A', octave: 4, alter: 0 });
    expect(e0.chord).toBe('Am');
    expect(e0.kind === 'note' && e0.lyric).toBe('Üs-');
    const gis = bars[1].events[1];
    expect(gis.kind === 'note' && gis.pitches[0]).toEqual({ step: 'G', octave: 4, alter: 1 });
    expect(bars[1].events[2].kind === 'note' && bars[1].events[2].tieNext).toBe(true);
    expect(p.measures[0].left).toBe('repeat-start');
    expect(p.measures[2].right).toBe('repeat-end');
    expect(p.measures[4].right).toBe('end');
    const trip = bars[3].events.filter((e) => e.tuplet);
    expect(trip).toHaveLength(3);
    expect(new Set(trip.map((e) => e.tuplet!.id)).size).toBe(1);
    expect(barIsFull(bars[3], p.meter)).toBe(true);
    // Süresi tutmayan son ölçü listelenir ve esle tamamlanır.
    expect(r.badBars).toEqual([{ measure: 5, detail: expect.stringContaining('1 dörtlük / 2 dörtlük') }]);
    expect(barIsFull(bars[4], p.meter)).toBe(true);
    expect(r.uncertain).toEqual([{ measure: 4, note: 'Triole işareti silik' }]);
    expect(p.photo?.badBars).toHaveLength(1);
  });

  it('fazla süreli ölçü raporlanır; bozuk yanıt reddedilir', () => {
    const s = structuredClone(SCORE);
    s.measures[0].notes.push(n('A4', 'h'));
    expect(photoToProject(s).badBars[0]).toMatchObject({ measure: 1, detail: expect.stringContaining('fazla') });
    expect(() => photoToProject({ title: 'x' })).toThrow(/beklenen biçimde değil/);
    expect(() => photoToProject('<script>')).toThrow();
  });

  it('perde yazımları', () => {
    expect(parsePitch('Bb3')).toEqual({ step: 'B', octave: 3, alter: -1 });
    expect(parsePitch('C##5')).toEqual({ step: 'C', octave: 5, alter: 2 });
    expect(parsePitch('f♯4')).toEqual({ step: 'F', octave: 4, alter: 1 });
    expect(parsePitch('H4')).toBeNull();
  });

  it('sayfa sayfa gelen sonuçlar tek esere birleşir', () => {
    const p1 = structuredClone(SCORE);
    const p2: PhotoScore = { ...structuredClone(SCORE), title: '', composer: '', tempo: null, uncertain: [{ measure: 1, note: 'silik' }] };
    const merged = mergePages([p1, p2]) as PhotoScore;
    expect(merged.title).toBe(SCORE.title);
    expect(merged.measures).toHaveLength(SCORE.measures.length * 2);
    expect(merged.uncertain.at(-1)).toEqual({ measure: SCORE.measures.length + 1, note: '(Sayfa 2) silik' });
    const r = photoToProject(merged);
    expect(r.project.measures).toHaveLength(SCORE.measures.length * 2);
    expect(mergePages([p1])).toBe(p1);
    expect(() => mergePages([p1, { x: 1 }])).toThrow(/Sayfa 2/);
  });
});

describe('fotoğraftan nota: sunucu fonksiyonu', () => {
  const img = { media_type: 'image/jpeg', data: 'QUJDRA==', label: 'Sayfa 1 — tam görüntü' };
  const ok: ModelCall = async () => ({ kind: 'ok', score: SCORE });
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request('https://x.test/api/fotograftan-nota', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const deps = (env = {}, call: ModelCall = ok) => ({ env: { ANTHROPIC_API_KEY: 'sk-ant-gizli', ...env }, limiter: new Limiter(3, 100), call });

  it('geçerli istek → sonuç; anahtar yanıtta hiçbir yerde yok', async () => {
    const res = await handle(post({ images: [img] }), deps());
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text).sonuc.title).toBe(SCORE.title);
    expect(text).not.toContain('sk-ant');
    expect([...res.headers.values()].join(' ')).not.toContain('sk-ant');
  });

  it('anahtar tanımlı değilse açık hata', async () => {
    const res = await handle(post({ images: [img] }), { env: {}, limiter: new Limiter(3, 100) });
    expect(res.status).toBe(500);
    expect((await res.json()).hata).toMatch(/anahtarı tanımlı değil/);
  });

  it('erişim kodu ve izinli kaynak denetimi; OPTIONS ön isteği', async () => {
    const d = deps({ NOTA_ERISIM_KODU: 'gizli-kod', NOTA_IZINLI_KAYNAKLAR: 'https://a.github.io' });
    expect((await handle(post({ images: [img] }, { origin: 'https://a.github.io' }), d)).status).toBe(401);
    expect((await handle(post({ images: [img] }, { origin: 'https://kotu.example', 'x-nota-erisim': 'gizli-kod' }), d)).status).toBe(403);
    const good = await handle(post({ images: [img] }, { origin: 'https://a.github.io', 'x-nota-erisim': 'gizli-kod' }), d);
    expect(good.status).toBe(200);
    expect(good.headers.get('access-control-allow-origin')).toBe('https://a.github.io');
    const pre = await handle(new Request('https://x.test/api', { method: 'OPTIONS', headers: { origin: 'https://a.github.io' } }), d);
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-headers')).toContain('x-nota-erisim');
  });

  it('boyut sınırları ve geçersiz görüntü', async () => {
    const d = deps();
    expect((await handle(post({ images: [] }), d)).status).toBe(400);
    expect((await handle(post({ images: Array(25).fill(img) }), d)).status).toBe(413);
    expect((await handle(post({ images: [{ ...img, media_type: 'text/html' }] }), d)).status).toBe(400);
    expect((await handle(post({ images: [{ ...img, data: 'A'.repeat(5_000_004) }] }), deps())).status).toBe(413);
    expect((await handle(new Request('https://x.test', { method: 'POST', body: '{bozuk' }), deps())).status).toBe(400);
    expect((await handle(new Request('https://x.test', { method: 'GET' }), deps())).status).toBe(405);
  });

  it('oran sınırı: IP başına', async () => {
    const d = deps();
    const from = (ip: string) => post({ images: [img] }, { 'x-forwarded-for': ip });
    for (let i = 0; i < 3; i++) expect((await handle(from('1.1.1.1'), d)).status).toBe(200);
    expect((await handle(from('1.1.1.1'), d)).status).toBe(429);
    expect((await handle(from('2.2.2.2'), d)).status).toBe(200);
  });

  it('günlük sınır', () => {
    const l = new Limiter(100, 2);
    expect(l.take('a', 0)).toBe('ok');
    expect(l.take('b', 1)).toBe('ok');
    expect(l.take('c', 2)).toBe('day');
    expect(l.take('c', 86_400_000 + 5)).toBe('ok');
  });

  it('model reddi ve uzun yanıt Türkçe hata verir', async () => {
    expect((await (await handle(post({ images: [img] }), deps({}, async () => ({ kind: 'refused' })))).json()).hata).toMatch(/reddetti/);
    expect((await (await handle(post({ images: [img] }), deps({}, async () => ({ kind: 'too-long' })))).json()).hata).toMatch(/kalabalık/);
    const boom: ModelCall = async () => {
      throw new Error('iç ayrıntı sk-ant-gizli');
    };
    const r = await handle(post({ images: [img] }), deps({}, boom));
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('sk-ant');
  });
});

describe('fotoğraftan nota: porte aralarından şerit kesme', () => {
  function page(systems: number, w = 400, h = 900, noise = 0.02) {
    const g = new Uint8ClampedArray(w * h).fill(235);
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < g.length; i++) if (rand() < noise) g[i] = 60;
    const top = 60;
    const step = (h - 120) / systems;
    for (let s = 0; s < systems; s++) {
      const y0 = Math.round(top + s * step + step * 0.3);
      for (let l = 0; l < 5; l++) for (let x = 20; x < w - 20; x++) g[(y0 + l * 10) * w + x] = 30;
      // notalar ve söz (seyrek mürekkep)
      for (let k = 0; k < 12; k++) for (let dy = -6; dy < 50; dy++) g[(y0 + dy) * w + 40 + k * 28] = 40;
      for (let x = 30; x < w - 40; x += 3) g[(y0 + 62) * w + x] = 50;
    }
    return { g, w, h };
  }

  it('üç sistemli sayfa üç şeride bölünür; kesimler porte aralarındadır', () => {
    const { g, w, h } = page(3);
    const strips = findStrips(rowInk(g, w, h));
    expect(strips).toHaveLength(3);
    const step = (h - 120) / 3;
    strips.forEach((s, i) => {
      const staffTop = Math.round(60 + i * step + step * 0.3);
      expect(s.y0).toBeLessThanOrEqual(staffTop - 6);
      expect(s.y1).toBeGreaterThanOrEqual(staffTop + 62);
    });
    for (let i = 0; i + 1 < strips.length; i++) expect(strips[i].y1).toBeLessThan(strips[i + 1].y0 + 40);
  });

  it('boş ya da tek sistemli sayfa bölünmez', () => {
    const blank = new Uint8ClampedArray(100 * 100).fill(240);
    expect(findStrips(rowInk(blank, 100, 100))).toEqual([{ y0: 0, y1: 100 }]);
    const { g, w, h } = page(1);
    expect(findStrips(rowInk(g, w, h))).toHaveLength(1);
  });
});
