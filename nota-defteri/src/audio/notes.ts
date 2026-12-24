import { hzToMidi, type Frame } from './pitch';

/** Kayıttan çıkarılmış ham nota (saniye, akort kayması düzeltilmiş yarım ton). */
export interface RawNote {
  on: number;
  off: number;
  midi: number;
  /** Düzeltmeden önceki sapma (sent), bilgi için. */
  cents: number;
}

export interface NoteOptions {
  /** Akort kaymasını izleyen pencere (saniye, her iki yana). */
  driftWindow?: number;
  /** Yeni nota için gereken perde farkı (yarım ton). */
  jump?: number;
  /** Farkın kesintisiz sürmesi gereken süre (s). */
  hold?: number;
}

const median = (a: number[]) => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** −0.5…0.5 aralığına sar. */
const wrap = (x: number) => x - Math.round(x);

/**
 * Akort kayması: nota merkezlerinin en yakın yarım tondan sapmasının yerel dairesel ortalaması (süreye göre ağırlıklı).
 * Kare kare değil nota düzeyinde hesaplanır: ±0,6 yarım tonluk vibrato dairesel ortalamayı ters çevirirdi.
 * Dairesel çünkü +0.49 ile −0.49 birbirine yakındır. Sonuç açılır: kayma yarım tonu aşsa da kesintisiz izlenir,
 * böylece parçanın ikinci yarısı yarım ton kaymaz.
 */
export function noteDrift(notes: { t: number; center: number; weight: number }[], window = 4): number[] {
  const out: number[] = [];
  let prev = NaN;
  for (const n of notes) {
    let c = 0;
    let s = 0;
    for (const m of notes) {
      const dt = Math.abs(m.t - n.t);
      if (dt > window) continue;
      const w = m.weight * (1 - dt / (window + 1e-9)) ** 2;
      const a = 2 * Math.PI * wrap(m.center);
      c += w * Math.cos(a);
      s += w * Math.sin(a);
    }
    let d = c === 0 && s === 0 ? (Number.isNaN(prev) ? 0 : prev) : Math.atan2(s, c) / (2 * Math.PI);
    if (!Number.isNaN(prev)) d = prev + wrap(d - prev);
    out.push(d);
    prev = d;
  }
  return out;
}

/** Ani oktav hatalarını (perde izleyicinin yarım/iki katı bulması) komşulara göre düzeltir. */
function fixOctaves(m: Float64Array, voiced: boolean[]) {
  for (let i = 0; i < m.length; i++) {
    if (!voiced[i]) continue;
    const nb: number[] = [];
    for (let j = Math.max(0, i - 6); j <= Math.min(m.length - 1, i + 6); j++) if (j !== i && voiced[j]) nb.push(m[j]);
    if (nb.length < 4) continue;
    const md = median(nb);
    const diff = m[i] - md;
    if (Math.abs(diff) > 9) m[i] -= 12 * Math.round(diff / 12);
  }
}

export function framesToNotes(frames: Frame[], opts: NoteOptions = {}): RawNote[] {
  const n = frames.length;
  if (!n) return [];
  const hop = n > 1 ? frames[1].t - frames[0].t : 0.01;
  const jump = opts.jump ?? 0.75;
  const holdN = Math.max(2, Math.round((opts.hold ?? 0.06) / hop));
  const voiced = frames.map((f) => f.f0 > 0);
  // Kısa perdesiz boşlukları (≤ 20 ms) köprüle.
  for (let i = 1; i < n - 2; i++) {
    if (!voiced[i] && voiced[i - 1]) {
      let j = i;
      while (j < n && !voiced[j] && j - i < 3) j++;
      if (j < n && voiced[j] && j - i <= 2) for (let k = i; k < j; k++) voiced[k] = true;
    }
  }
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (frames[i].f0 > 0) raw[i] = hzToMidi(frames[i].f0);
    else if (voiced[i]) raw[i] = raw[i - 1];
  }
  fixOctaves(raw, voiced);
  const c = raw;
  // 50 ms ortanca süzgeç (gürültü, tek çerçeve sıçramaları).
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (!voiced[i]) continue;
    const w: number[] = [];
    for (let j = i - 2; j <= i + 2; j++) if (j >= 0 && j < n && voiced[j]) w.push(c[j]);
    s[i] = median(w);
  }

  // Perdeli bölümler içinde notalara ayır.
  interface Seg {
    a: number;
    b: number; // [a, b)
  }
  const segs: Seg[] = [];
  let i = 0;
  while (i < n) {
    if (!voiced[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && voiced[j]) j++;
    // [i, j) perdeli bölüm
    let start = i;
    let streak = 0;
    const centerOf = (a: number, b: number) => median(Array.from(s.subarray(Math.max(a, b - 30), b)));
    for (let k = i + 1; k < j; k++) {
      const center = centerOf(start, k);
      if (Math.abs(s[k] - center) > jump) streak++;
      else streak = 0;
      if (streak >= holdN) {
        // Yeni nota: başlangıcı, yeni merkeze eskisinden yakın olan ilk çerçeveye çek.
        const fresh = median(Array.from(s.subarray(k - streak + 1, k + 1)));
        let on = k - streak + 1;
        while (on - 1 > start && Math.abs(s[on - 1] - fresh) < Math.abs(s[on - 1] - center)) on--;
        segs.push({ a: start, b: on });
        start = on;
        streak = 0;
      }
    }
    // Aynı perdede tekrar eden notalar: ses düzeyindeki belirgin çukurlardan böl.
    segs.push({ a: start, b: j });
    i = j;
  }
  const split: Seg[] = [];
  for (const g of segs) {
    let a = g.a;
    for (let k = g.a + 3; k < g.b - 3; k++) {
      const r = frames[k].rms;
      let before = 0;
      let after = 0;
      for (let q = Math.max(g.a, k - 15); q < k; q++) before = Math.max(before, frames[q].rms);
      for (let q = k + 1; q < Math.min(g.b, k + 15); q++) after = Math.max(after, frames[q].rms);
      const isMin = r <= frames[k - 1].rms && r <= frames[k + 1].rms;
      if (isMin && r < 0.45 * before && r < 0.45 * after && k - a >= 6) {
        split.push({ a, b: k });
        a = k;
      }
    }
    split.push({ a, b: g.b });
  }

  const pieces = split
    .filter((g) => g.b > g.a)
    .map((g) => {
      const len = g.b - g.a;
      const body = Array.from(s.subarray(g.a + Math.floor(len * 0.25), g.b));
      return {
        on: frames[g.a].t - hop / 2,
        off: frames[g.b - 1].t + hop / 2,
        center: median(body.length ? body : Array.from(s.subarray(g.a, g.b))),
      };
    });
  // Kayma yalnız güvenilir (en az 120 ms) notalardan; kısa parçacıklar en yakın komşunun kaymasını alır.
  const solid = pieces.filter((x) => x.off - x.on >= 0.12);
  const dr = noteDrift(
    solid.map((x) => ({ t: (x.on + x.off) / 2, center: x.center, weight: Math.min(1, x.off - x.on) })),
    opts.driftWindow ?? 2.5,
  );
  const driftAt = (t: number) => {
    if (!solid.length) return 0;
    let best = 0;
    for (let k = 1; k < solid.length; k++) if (Math.abs((solid[k].on + solid[k].off) / 2 - t) < Math.abs((solid[best].on + solid[best].off) / 2 - t)) best = k;
    return dr[best];
  };
  let notes: RawNote[] = pieces.map((x) => {
    const d = driftAt((x.on + x.off) / 2);
    const m = x.center - d;
    return { on: x.on, off: x.off, midi: m, cents: Math.round((x.center - Math.round(m)) * 100) };
  });

  // Vibrato, kayarak girişler ve çarpmalar (süsleme): 100 ms'den kısa, sonrakine bitişik, ±2 yarım ton içindeki parçacık sonrakine katılır.
  const merged: RawNote[] = [];
  for (let k = 0; k < notes.length; k++) {
    const x = notes[k];
    const next = notes[k + 1];
    if (x.off - x.on < 0.1 && next && next.on - x.off < 0.03 && Math.abs(next.midi - x.midi) <= 2.5) {
      next.on = x.on;
      continue;
    }
    merged.push(x);
  }
  // Çok kısa yalnız parçacıklar (gürültü) atılır; aynı perdede bitişik kalan parçalar birleştirilir.
  notes = [];
  for (const x of merged) {
    if (x.off - x.on < 0.05) continue;
    const prev = notes[notes.length - 1];
    if (prev && Math.round(prev.midi) === Math.round(x.midi) && x.on - prev.off < 0.015 && x.off - x.on < 0.09) {
      prev.off = x.off;
      continue;
    }
    notes.push(x);
  }
  // Nefes aralarına sızan eşlik sesi: 110 ms'den kısa, iki komşusundan da 5+ yarım ton uzak (ya da aralarındaki yolun dışında) notalar atılır
  // (ezgide kısa notalar çoğunlukla adım adım ilerler; büyük sıçrayışlı kısa nota nadirdir).
  const clean = notes.filter((x, k) => {
    const len = x.off - x.on;
    if (len >= 0.25) return true;
    const p = notes[k - 1];
    const q = notes[k + 1];
    const m = Math.round(x.midi);
    const near = (y: RawNote | undefined) => !!y && Math.min(Math.abs(y.on - x.off), Math.abs(x.on - y.off)) < 0.3;
    const far = (y: RawNote | undefined, st: number) => !near(y) || Math.abs(Math.round(y!.midi) - m) >= st;
    // 250 ms'ye kadar: iki komşudan da 7+ yarım ton uzaksa (ezgi dışı pes/tiz akor sesi)
    if (far(p, 7) && far(q, 7) && near(p) && near(q)) return false;
    if (len >= 0.11) return true;
    if (far(p, 5) && far(q, 5) && (p || q)) return false;
    // İki komşunun arasında kalan kısa nota, ikisinin aralığının 2 yarım tondan fazla dışındaysa (ör. 59 → 53 → 57) sızıntıdır.
    if (near(p) && near(q)) {
      const lo = Math.min(Math.round(p!.midi), Math.round(q!.midi)) - 2;
      const hi = Math.max(Math.round(p!.midi), Math.round(q!.midi)) + 2;
      if (m < lo || m > hi) return false;
    }
    return true;
  });
  return clean.map((x) => ({ ...x, midi: Math.round(x.midi) }));
}
