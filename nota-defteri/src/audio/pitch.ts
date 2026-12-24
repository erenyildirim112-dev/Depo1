/**
 * Perde çerçevesi ve yardımcılar. Perdeyi `melody.ts` (baskın ezgi izleyici) bulur; ses için 16 kHz mono yeterlidir.
 * Her 10 ms'de bir çerçeve: temel frekans (Hz, perdesizse 0), güven (0–1), seçilen perdenin göreli gücü.
 */
export interface Frame {
  /** saniye */
  t: number;
  /** Hz; 0 = perdesiz (nefes, sessizlik, gürültü) */
  f0: number;
  /** 1'e yakın = net perde */
  conf: number;
  rms: number;
}

/** Çözümleme örnekleme hızı. */
export const ANALYSIS_RATE = 16_000;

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
