/**
 * Porte aralarından şerit kesme: yatay mürekkep yoğunluğu izdüşümü.
 * Gri tonlu görüntüde (0 siyah … 255 beyaz) her satırdaki koyu piksel oranı hesaplanır; mürekkepli
 * bölgeler (porte + üst/alt yazılar) birleştirilir, aralarındaki boşluklardan kesilir.
 */
export interface Strip {
  y0: number;
  y1: number;
}

export function rowInk(gray: Uint8ClampedArray | Uint8Array, w: number, h: number, threshold?: number): Float32Array {
  // Eşik: aydınlatması eşit olmayan fotoğraflar için görüntünün ortalamasına göre.
  let sum = 0;
  for (let i = 0; i < gray.length; i += 7) sum += gray[i];
  const mean = sum / Math.ceil(gray.length / 7);
  const th = threshold ?? Math.min(160, mean * 0.7);
  const out = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let dark = 0;
    const row = y * w;
    for (let x = 0; x < w; x++) if (gray[row + x] < th) dark++;
    out[y] = dark / w;
  }
  return out;
}

/**
 * Şeritler: porte çizgisi satırları (yüksek yoğunluk) çekirdek; çekirdekler, aralarındaki boşluk
 * bir sistemin yüksekliğinin yarısından küçükse birleşir; her şeride üst/alt pay eklenir.
 */
export function findStrips(ink: Float32Array, opts: { minGapRatio?: number; pad?: number } = {}): Strip[] {
  const h = ink.length;
  if (!h) return [];
  let max = 0;
  for (const v of ink) max = Math.max(max, v);
  if (max < 0.05) return [{ y0: 0, y1: h }];
  // Porte çizgileri: en yoğun satırların belirgin kısmı
  const core = max * 0.35;
  const lines: number[] = [];
  for (let y = 0; y < h; y++) if (ink[y] >= core && (y === 0 || ink[y - 1] < core || lines[lines.length - 1] !== y - 1)) lines.push(y);
  if (lines.length < 5) return [{ y0: 0, y1: h }];
  // Ardışık çizgi aralıkları: porte içi aralık (en sık görülen küçük aralık)
  const gaps = lines.slice(1).map((y, i) => y - lines[i]).sort((a, b) => a - b);
  const space = gaps[Math.floor(gaps.length * 0.3)] || 10;
  // Çizgileri porteler halinde grupla (aralık ≤ 2 × çizgi aralığı)
  const staves: Strip[] = [];
  let a = lines[0];
  let prev = lines[0];
  for (const y of lines.slice(1)) {
    if (y - prev > space * 2.2) {
      staves.push({ y0: a, y1: prev });
      a = y;
    }
    prev = y;
  }
  staves.push({ y0: a, y1: prev });
  // Çok ince gruplar (tek çizgi, gürültü) at
  const real = staves.filter((s) => s.y1 - s.y0 >= space * 3);
  if (!real.length) return [{ y0: 0, y1: h }];
  // Komşu porteler arasındaki en boş satırdan kes
  const cuts: number[] = [0];
  for (let i = 0; i + 1 < real.length; i++) {
    let best = real[i].y1;
    let bestV = Infinity;
    for (let y = real[i].y1 + 1; y < real[i + 1].y0; y++) {
      // Boşluğun ortasına yakın olanı yeğle
      const mid = (real[i].y1 + real[i + 1].y0) / 2;
      const v = ink[y] + Math.abs(y - mid) / (h * 50);
      if (v < bestV) ((bestV = v), (best = y));
    }
    cuts.push(best);
  }
  cuts.push(h);
  const pad = opts.pad ?? Math.round(space * 0.8);
  return cuts.slice(0, -1).map((y0, i) => ({ y0: Math.max(0, y0 - pad), y1: Math.min(h, cuts[i + 1] + pad) }));
}
