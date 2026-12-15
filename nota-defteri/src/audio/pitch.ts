/**
 * Tek sesli perde izleme (YIN, de Cheveigné & Kawahara 2002) — ses için 16 kHz mono yeterlidir.
 * Her 10 ms'de bir çerçeve: temel frekans (Hz, sessizse 0), güven (0–1), ses düzeyi (RMS).
 */
export interface Frame {
  /** saniye */
  t: number;
  /** Hz; 0 = perdesiz (nefes, sessizlik, gürültü) */
  f0: number;
  /** 1 − YIN farkı (1'e yakın = net perde) */
  conf: number;
  rms: number;
}

export interface PitchOptions {
  hop?: number; // saniye
  minHz?: number;
  maxHz?: number;
  threshold?: number;
  /** Bu düzeyin altı sessiz sayılır (en yüksek RMS'e göre oran). */
  silence?: number;
  /** İlerleme (0–1), arada bir çağrılır. */
  onProgress?: (p: number) => void;
}

export const ANALYSIS_RATE = 16_000;

export function trackPitch(x: Float32Array, sr: number, opts: PitchOptions = {}): Frame[] {
  const hop = Math.round((opts.hop ?? 0.01) * sr);
  const minHz = opts.minHz ?? 65;
  const maxHz = opts.maxHz ?? 1100;
  const th = opts.threshold ?? 0.15;
  const tauMax = Math.ceil(sr / minHz);
  const tauMin = Math.max(2, Math.floor(sr / maxHz));
  const W = tauMax + 16; // pencere: en pes perdenin bir periyodundan biraz uzun
  const d = new Float32Array(tauMax + 2);
  const frames: Frame[] = [];
  let peak = 0;

  let count = 0;
  for (let start = 0; start + W + tauMax < x.length; start += hop) {
    if (opts.onProgress && ++count % 500 === 0) opts.onProgress(start / x.length);
    // Düzey
    let e = 0;
    for (let i = 0; i < W; i++) e += x[start + i] * x[start + i];
    const rms = Math.sqrt(e / W);
    peak = Math.max(peak, rms);
    const t = (start + W / 2) / sr;
    if (rms < 1e-4) {
      frames.push({ t, f0: 0, conf: 0, rms });
      continue;
    }
    // Fark işlevi ve birikimli ortalamaya göre normalleştirme
    d[0] = 1;
    let sum = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let i = 0; i < W; i++) {
        const v = x[start + i] - x[start + i + tau];
        s += v * v;
      }
      sum += s;
      d[tau] = sum > 0 ? (s * tau) / sum : 1;
    }
    // Eşiğin altındaki ilk çukur
    let best = -1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (d[tau] < th) {
        while (tau + 1 < tauMax && d[tau + 1] < d[tau]) tau++;
        best = tau;
        break;
      }
    }
    if (best < 0) {
      // Eşik aşılmadı: en derin çukur, düşük güvenle
      let m = Infinity;
      for (let tau = tauMin; tau < tauMax; tau++) if (d[tau] < m) ((m = d[tau]), (best = tau));
    }
    // Parabolik ara değer
    const a = d[best - 1] ?? d[best];
    const b = d[best];
    const c = d[best + 1] ?? d[best];
    const den = a - 2 * b + c;
    const shift = den !== 0 ? (0.5 * (a - c)) / den : 0;
    const period = best + Math.max(-1, Math.min(1, shift));
    const conf = Math.max(0, 1 - b);
    frames.push({ t, f0: conf > 1 - th * 2.5 ? sr / period : 0, conf, rms });
  }
  // Göreli sessizlik eşiği
  const quiet = peak * (opts.silence ?? 0.06);
  for (const f of frames) if (f.rms < quiet) f.f0 = 0;
  return frames;
}

export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Basit yeniden örnekleme (alçak geçiren ortalama + doğrusal ara değer), mono girdi. */
export function resample(x: Float32Array, from: number, to = ANALYSIS_RATE): Float32Array {
  if (from === to) return x;
  const ratio = from / to;
  // Örtüşmeyi azaltmak için kayan ortalama (oran kadar örnek)
  const k = Math.max(1, Math.round(ratio));
  let src = x;
  if (k > 1) {
    src = new Float32Array(x.length);
    let acc = 0;
    for (let i = 0; i < x.length; i++) {
      acc += x[i];
      if (i >= k) acc -= x[i - k];
      src[i] = acc / Math.min(i + 1, k);
    }
  }
  const n = Math.floor(x.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * ratio + (k - 1) / 2;
    const j = Math.min(Math.floor(p), src.length - 2);
    const f = p - j;
    out[i] = src[j] * (1 - f) + src[j + 1] * f;
  }
  return out;
}
