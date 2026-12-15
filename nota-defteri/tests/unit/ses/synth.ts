/**
 * Sentetik "insan sesi" kayıtları: vibrato, kayarak giriş, akort sapması ve zamanla kayma, nefes araları,
 * ritim oynaması, gürültü, erkek sesi (zengin harmonikler + formant). Tohumlu rastgele: her çalıştırma aynı.
 */
export interface Melody {
  name: string;
  bpm: number;
  meter: { count: number; unit: number; groups: number[] };
  /** [midi | null (es), süre (dörtlük cinsinden)] */
  notes: [number | null, number][];
  /** Baştaki öncül (dörtlük cinsinden) — ilk ölçü başından önceki boşluk. */
  pickup?: number;
}

export interface Voice {
  offsetCents: number;
  /** Parça boyunca toplam kayma (sent, doğrusal). */
  driftCents: number;
  vibrato: number; // yarım ton genlik
  vibratoHz: number;
  glide: number; // kayarak girişte başlangıç farkı (yarım ton), olasılık %50
  jitter: number; // s
  noise: number; // gürültü genliği (tepe = 1'e göre)
  breath: number; // notalar arası sessizlik (s)
  tempoDrift: number; // parça sonunda tempo çarpanı (1 = sabit)
}

export const HUMAN: Voice = {
  offsetCents: 35,
  driftCents: 55,
  vibrato: 0.6,
  vibratoHz: 5.5,
  glide: -1.5,
  jitter: 0.025,
  noise: 0.03,
  breath: 0.06,
  tempoDrift: 1.04,
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Truth {
  /** dörtlük cinsinden başlangıç (öncül dahil değil), süre, perde */
  at: number;
  len: number;
  midi: number;
}

export function synthesize(m: Melody, v: Voice, seed = 1, sr = 16_000): { samples: Float32Array; truth: Truth[] } {
  const rand = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
  const totalBeats = m.notes.reduce((s, n) => s + n[1], 0);
  const spb0 = 60 / m.bpm;
  // Tempo yavaşça değişir: vuruş süresi doğrusal olarak spb0 → spb0 / tempoDrift.
  const beatTime = (b: number) => {
    const k = (1 / v.tempoDrift - 1) / totalBeats;
    return spb0 * (b + (k * b * b) / 2);
  };
  const lead = 0.4;
  const dur = lead + beatTime(totalBeats) + 0.5;
  const out = new Float32Array(Math.ceil(dur * sr));
  const truth: Truth[] = [];
  let beat = 0;
  let phase = 0;
  for (const [midi, len] of m.notes) {
    const start = beat;
    beat += len;
    if (midi === null) continue;
    truth.push({ at: start, len, midi });
    const t0 = lead + beatTime(start) + (rand() * 2 - 1) * v.jitter;
    const t1 = lead + beatTime(beat) - v.breath + (rand() * 2 - 1) * v.jitter * 0.5;
    const glide = rand() < 0.5 ? v.glide : 0;
    const vibPhase = rand() * 2 * Math.PI;
    for (let i = Math.floor(t0 * sr); i < Math.min(out.length, t1 * sr); i++) {
      const t = i / sr;
      const u = t - t0;
      const total = lead + beatTime(totalBeats);
      let st = midi + v.offsetCents / 100 + (v.driftCents / 100) * (t / total);
      if (glide) st += glide * Math.exp(-u / 0.03);
      const vibOn = Math.min(1, Math.max(0, (u - 0.12) / 0.15));
      st += v.vibrato * vibOn * Math.sin(2 * Math.PI * v.vibratoHz * u + vibPhase);
      const f = 440 * 2 ** ((st - 69) / 12);
      phase += (2 * Math.PI * f) / sr;
      let s = 0;
      for (let h = 1; h <= 12; h++) {
        const fh = f * h;
        if (fh > sr / 2.2) break;
        // "a" sesli harfine benzer formantlar (700, 1200 Hz) + 1/h eğim
        const formant = 1 + 2.5 * Math.exp(-(((fh - 700) / 180) ** 2)) + 1.5 * Math.exp(-(((fh - 1200) / 200) ** 2));
        s += (Math.sin(phase * h) / h) * formant;
      }
      const env = Math.min(1, u / 0.02, (t1 - t) / 0.03);
      out[i] += 0.25 * s * env;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] += v.noise * gauss();
  return { samples: out, truth };
}

// Test kümesi: erkek vokal aralığı (La2–Mi4), farklı usuller ve ritimler. Hepsi özgün.
export const MELODIES: Melody[] = [
  {
    name: 'türkü 4/4',
    bpm: 92,
    meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
    notes: [
      [57, 1], [60, 1], [62, 1], [64, 1],
      [65, 1.5], [64, 0.5], [62, 1], [60, 1],
      [62, 0.5], [64, 0.5], [62, 0.5], [60, 0.5], [59, 1], [57, 1],
      [57, 2], [null, 1], [64, 1],
      [65, 1], [64, 1], [62, 1], [60, 1],
      [59, 1.5], [60, 0.5], [59, 1], [56, 1],
      [57, 4],
    ],
  },
  {
    name: 'arabesk 4/4 öncüllü',
    bpm: 76,
    pickup: 3,
    meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
    notes: [
      [52, 1],
      [57, 2], [56, 0.5], [57, 0.5], [59, 1],
      [60, 1], [59, 0.5], [57, 0.5], [56, 2],
      [57, 0.5], [59, 0.5], [60, 0.5], [62, 0.5], [64, 1], [62, 1],
      [60, 1], [59, 1], [57, 2],
    ],
  },
  {
    name: 'vals 3/4',
    bpm: 132,
    meter: { count: 3, unit: 4, groups: [1, 1, 1] },
    notes: [
      [55, 2], [59, 1],
      [62, 2], [60, 1],
      [59, 1], [57, 1], [55, 1],
      [57, 3],
      [59, 2], [62, 1],
      [64, 2], [62, 1],
      [60, 1], [59, 1], [57, 1],
      [55, 3],
    ],
  },
  {
    name: 'pop 4/4 on altılıklı',
    bpm: 84,
    meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
    notes: [
      [55, 0.5], [57, 0.5], [59, 0.5], [60, 0.5], [59, 1], [57, 1],
      [55, 0.75], [57, 0.25], [59, 1], [55, 2],
      [60, 0.5], [60, 0.5], [59, 0.5], [57, 0.5], [59, 1], [62, 1],
      [60, 0.75], [59, 0.25], [57, 1], [55, 2],
      [55, 1], [57, 1], [59, 1], [60, 1],
      [62, 1.5], [60, 0.5], [59, 2],
    ],
  },
];
