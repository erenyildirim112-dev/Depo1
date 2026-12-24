/**
 * Baskın ezgi perdesi (eşlikli kayıtlar için de): Salamon & Gómez "Melodia" yaklaşımının sadeleştirilmiş biçimi.
 *
 * 1. Kısa süreli Fourier dönüşümü (64 ms Hann pencere, 10 ms adım), spektral tepeler (ara değerli frekans).
 * 2. Harmonik toplama: her tepe, kendisinin 1/h'si olan temel frekans adaylarına (h = 1…10) α^(h−1) ağırlıkla oy verir
 *    → 10 sentlik bölmelerde "belirginlik" eğrisi. Zayıf temel frekanslı (pes erkek) seste de doğru perde öne çıkar.
 * 3. Her çerçevede en belirgin birkaç aday; Viterbi ile en belirgin VE en sürekli yol seçilir (perde sıçrayışı cezalı),
 *    "perdesiz" durumu da yolda yer alır. Böylece eşlik akorlarına ya da basa atlamadan ses çizgisi izlenir.
 *
 * Çıktı, YIN izleyicisiyle aynı çerçeve biçimidir: `rms` yerine seçilen perdenin harmonik enerjisi verilir
 * (eşlik sürerken de ses hecesi bitince düşer; tekrar eden notaları ayırmaya yarar).
 */
import type { Frame } from './pitch';

export interface MelodyOptions {
  hop?: number;
  minHz?: number;
  maxHz?: number;
  onProgress?: (p: number) => void;
}

const BIN_CENTS = 10;
const F_REF = 55; // bölme 0 = 55 Hz
const BINS = 600; // 5 oktav: 55 Hz … 1760 Hz
const HARMONICS = 10;
const ALPHA = 0.8;
const OCTAVE_RATIO = 0.9;
const MAX_PEAKS = 40;
/** Oy ağırlığı: aday bölmeye uzaklık (0,1 bölme adımıyla, ±10 bölme = ±1 yarım ton) için cos². */
const WEIGHT = Float64Array.from({ length: 102 }, (_, i) => Math.cos((Math.min(1, i / 100) * Math.PI) / 2) ** 2);

/** Yerinde, 2'nin kuvveti uzunlukta karmaşık FFT. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

const hzToBin = (hz: number) => (1200 * Math.log2(hz / F_REF)) / BIN_CENTS;
const binToHz = (b: number) => F_REF * 2 ** ((b * BIN_CENTS) / 1200);

interface Cand {
  bin: number; // ara değerli
  s: number;
}

export function trackMelody(x: Float32Array, sr: number, opts: MelodyOptions = {}): Frame[] {
  const hop = Math.round((opts.hop ?? 0.01) * sr);
  const W = Math.round(0.064 * sr);
  let N = 1;
  while (N < W * 2) N <<= 1;
  const win = new Float64Array(W);
  for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (W - 1));
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const mag = new Float64Array(N / 2);
  const S = new Float64Array(BINS);
  const peakF = new Float64Array(MAX_PEAKS * 4);
  const peakA = new Float64Array(MAX_PEAKS * 4);
  const lo = Math.max(0, Math.floor(hzToBin(opts.minHz ?? 70)));
  const hi = Math.min(BINS - 2, Math.ceil(hzToBin(opts.maxHz ?? 1100)));
  const kMin = Math.max(2, Math.floor((60 * N) / sr));
  const kMax = Math.min(N / 2 - 2, Math.floor((5000 * N) / sr));
  const frames: { t: number; cands: Cand[]; energy: number }[] = [];
  const total = Math.max(0, Math.floor((x.length - W) / hop) + 1);
  for (let f = 0; f < total; f++) {
    if (opts.onProgress && f % 400 === 0) opts.onProgress(f / total);
    const start = f * hop;
    re.fill(0);
    im.fill(0);
    let e = 0;
    for (let i = 0; i < W; i++) {
      const v = x[start + i];
      re[i] = v * win[i];
      e += v * v;
    }
    const t = (start + W / 2) / sr;
    const rms = Math.sqrt(e / W);
    if (rms < 1e-5) {
      frames.push({ t, cands: [], energy: 0 });
      continue;
    }
    fft(re, im);
    let mmax = 0;
    for (let k = 0; k < N / 2; k++) {
      mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      if (k >= kMin && k <= kMax && mag[k] > mmax) mmax = mag[k];
    }
    // Spektral tepeler (−40 dB üstü), log-genlikte parabolik ara değer; en güçlü 40 tepe oy verir.
    S.fill(0);
    const floor = mmax * 0.01;
    let np = 0;
    for (let k = kMin; k <= kMax && np < MAX_PEAKS * 4; k++) {
      const m = mag[k];
      if (m < floor || m < mag[k - 1] || m < mag[k + 1]) continue;
      const a = Math.log(mag[k - 1] + 1e-12);
      const b = Math.log(m + 1e-12);
      const c = Math.log(mag[k + 1] + 1e-12);
      const den = a - 2 * b + c;
      const d = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
      peakF[np] = ((k + d) * sr) / N;
      peakA[np] = Math.exp(b - 0.25 * (a - c) * d);
      np++;
    }
    let order = Array.from({ length: np }, (_, i) => i);
    if (np > MAX_PEAKS) order = order.sort((p, q) => peakA[q] - peakA[p]).slice(0, MAX_PEAKS);
    for (const pi of order) {
      const freq = peakF[pi];
      const amp = peakA[pi];
      for (let h = 1, w = 1; h <= HARMONICS; h++, w *= ALPHA) {
        const f0 = freq / h;
        if (f0 < F_REF) break;
        const cb = hzToBin(f0);
        const b0 = Math.max(lo - 10, Math.ceil(cb - 10));
        const b1 = Math.min(hi + 10, Math.floor(cb + 10));
        const aw = amp * w;
        for (let bb = b0; bb <= b1; bb++) S[bb] += aw * WEIGHT[Math.round(Math.abs(bb - cb) * 10)];
      }
    }
    // Adaylar: yerel tepeler, en belirgin 6.
    let smax = 0;
    for (let b = lo; b <= hi; b++) if (S[b] > smax) smax = S[b];
    const cands: Cand[] = [];
    for (let b = lo + 1; b < hi; b++) {
      const v = S[b];
      if (v < smax * 0.2 || v < S[b - 1] || v < S[b + 1]) continue;
      const den = S[b - 1] - 2 * v + S[b + 1];
      const d = den < 0 ? (0.5 * (S[b - 1] - S[b + 1])) / den : 0;
      cands.push({ bin: b + Math.max(-0.5, Math.min(0.5, d)), s: v });
    }
    cands.sort((p, q) => q.s - p.s);
    const top = cands.slice(0, 6);
    // Alt harmonik denetimi: temel frekansı zayıf seste (pes erkek, telefon mikrofonu, yankı) 2F ya da 3F adayı öne çıkabilir.
    // F/2'deki (ya da F/3'teki) belirginlik F'ninkine yakınsa, tek harmonikler de oy vermiş demektir: gerçek perde odur.
    // (Temiz seste bu oran ≈ 0,6'dır; 2F hatasında ≈ 1.)
    for (const c of top) {
      for (const shift of [190, 120]) {
        const b2 = Math.round(c.bin) - shift;
        if (b2 - 1 < lo) continue;
        const sub = Math.max(S[b2 - 1], S[b2], S[b2 + 1]);
        if (sub >= OCTAVE_RATIO * c.s) {
          c.bin -= shift === 190 ? 1200 * Math.log2(3) / BIN_CENTS : 120;
          c.s = sub;
          break;
        }
      }
    }
    frames.push({ t, cands: top, energy: smax });
  }

  // Ölçek: sesli çerçevelerin en belirgin adaylarının üst yüzdeliği.
  const tops = frames.map((f) => f.cands[0]?.s ?? 0).filter((v) => v > 0).sort((a, b) => a - b);
  const ref = tops.length ? tops[Math.floor(tops.length * 0.9)] : 1;

  // Viterbi: durumlar = adaylar + perdesiz (sıra 0).
  const UNVOICED = Math.log(0.12); // bu oranın altındaki belirginlik perdesiz sayılır
  const SWITCH = 2.5; // perdeli ↔ perdesiz geçiş cezası
  const JUMP = 0.5; // yarım ton başına sıçrama cezası
  const n = frames.length;
  const back: Int8Array[] = [];
  let prevScore: number[] = [0];
  let prevBins: number[] = [NaN];
  for (let f = 0; f < n; f++) {
    const cs = frames[f].cands;
    const score: number[] = [];
    const bp = new Int8Array(cs.length + 1);
    const em = [UNVOICED, ...cs.map((c) => Math.log(Math.max(1e-6, c.s / ref)))];
    const bins = [NaN, ...cs.map((c) => c.bin)];
    for (let j = 0; j < bins.length; j++) {
      let best = -Infinity;
      let arg = 0;
      for (let i = 0; i < prevBins.length; i++) {
        let tr: number;
        const pv = Number.isNaN(prevBins[i]);
        const cv = Number.isNaN(bins[j]);
        if (pv && cv) tr = 0;
        else if (pv || cv) tr = -SWITCH;
        else tr = -JUMP * Math.min(24, Math.abs(bins[j] - prevBins[i]) / 10);
        const v = prevScore[i] + tr;
        if (v > best) {
          best = v;
          arg = i;
        }
      }
      score.push(best + em[j]);
      bp[j] = arg;
    }
    back.push(bp);
    prevScore = score;
    prevBins = bins;
  }
  // Geri izleme
  const path = new Int8Array(n);
  let j = prevScore.indexOf(Math.max(...prevScore));
  for (let f = n - 1; f >= 0; f--) {
    path[f] = j;
    j = back[f][j];
  }
  return frames.map((fr, f) => {
    const k = path[f];
    if (k === 0) return { t: fr.t, f0: 0, conf: 0, rms: 0 };
    const c = fr.cands[k - 1];
    return { t: fr.t, f0: binToHz(c.bin), conf: Math.min(1, c.s / ref), rms: c.s / ref };
  });
}
