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
  /** Zor koşullar (isteğe bağlı) */
  /** Yankı süresi (RT60, s); 0 = kuru. */
  reverb?: number;
  /** Eşlik düzeyi (sese göre): akor, bas, davul. */
  accomp?: number;
  /** Temel frekans zayıf (pes erkek sesi, telefon mikrofonu): 1. harmonik ×0,1. */
  weakF0?: boolean;
  /** Nota başında ünsüz (sürtünmeli gürültü) olasılığı. */
  consonant?: number;
  /** Nota başında üstten çarpma (süsleme, ~60 ms) olasılığı. */
  ornament?: number;
  /** Rubato: tempo çarpanının yavaş rastgele dalgalanması (ör. 0,06 = ±%6). */
  rubato?: number;
  /** Ezgiyi yarım ton kaydır (kadın sesi için +12). */
  transpose?: number;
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
  const k0 = (1 / v.tempoDrift - 1) / totalBeats;
  // Rubato: vuruş süresi yavaşça dalgalanır (iki farklı dönemli sinüs, rastgele evre); süre integrali sayısal.
  const rub = v.rubato ?? 0;
  const ph1 = rand() * 6.28;
  const ph2 = rand() * 6.28;
  const spbAt = (b: number) => spb0 * (1 + k0 * b) * (1 + rub * (0.7 * Math.sin((2 * Math.PI * b) / 13 + ph1) + 0.3 * Math.sin((2 * Math.PI * b) / 5.3 + ph2)));
  const table: number[] = [0];
  const STEP = 1 / 64;
  for (let b = 0; b < totalBeats + 2; b += STEP) table.push(table[table.length - 1] + spbAt(b + STEP / 2) * STEP);
  const beatTime = (b: number) => {
    const i = Math.min(table.length - 2, Math.floor(b / STEP));
    return table[i] + (table[i + 1] - table[i]) * (b / STEP - i);
  };
  const lead = 0.4;
  const dur = lead + beatTime(totalBeats) + 0.5;
  const out = new Float32Array(Math.ceil(dur * sr));
  const truth: Truth[] = [];
  let beat = 0;
  let phase = 0;
  const tr = v.transpose ?? 0;
  for (const [midi0, len] of m.notes) {
    const start = beat;
    beat += len;
    if (midi0 === null) continue;
    const midi = midi0 + tr;
    truth.push({ at: start, len, midi });
    const orn = rand() < (v.ornament ?? 0) && len >= 0.5;
    const cons = rand() < (v.consonant ?? 0);
    const t0 = lead + beatTime(start) + (rand() * 2 - 1) * v.jitter;
    // Hızlı notalarda nefes alınmaz: ara, nota süresinin en çok %20'si.
    const t1 = lead + beatTime(beat) - Math.min(v.breath, 0.2 * (beatTime(beat) - beatTime(start))) + (rand() * 2 - 1) * v.jitter * 0.5;
    const glide = rand() < 0.5 ? v.glide : 0;
    const vibPhase = rand() * 2 * Math.PI;
    for (let i = Math.floor(t0 * sr); i < Math.min(out.length, t1 * sr); i++) {
      const t = i / sr;
      const u = t - t0;
      const total = lead + beatTime(totalBeats);
      let st = midi + v.offsetCents / 100 + (v.driftCents / 100) * (t / total);
      if (glide && !orn) st += glide * Math.exp(-u / 0.03);
      // Çarpma: ilk ~60 ms üstteki sesten (2 yarım ton), sonra asıl nota.
      if (orn && u < 0.06) st += 2;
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
        s += (Math.sin(phase * h) / h) * formant * (h === 1 && v.weakF0 ? 0.1 : 1);
      }
      // Ünsüzlü girişte sesli harf ~50 ms sonra başlar, önce sürtünmeli gürültü.
      const vowelStart = cons ? 0.05 : 0;
      const env = Math.min(1, Math.max(0, (u - vowelStart) / 0.02), (t1 - t) / 0.03);
      out[i] += 0.25 * s * env;
    }
    if (cons) {
      // "ş/s/h" benzeri: yüksek geçiren gürültü patlaması
      let prev = 0;
      for (let i = Math.floor(t0 * sr); i < Math.min(out.length, (t0 + 0.06) * sr); i++) {
        const g = gauss() * 0.12;
        const hp = g - prev;
        prev = g;
        const u = i / sr - t0;
        out[i] += hp * Math.sin((Math.PI * u) / 0.06);
      }
    }
  }
  if (v.accomp) addAccompaniment(out, m, truth, beatTime, lead, sr, v.accomp, rand, tr);
  if (v.reverb) reverb(out, sr, v.reverb);
  for (let i = 0; i < out.length; i++) out[i] += v.noise * gauss();
  return { samples: out, truth };
}

/**
 * Eşlik: her vuruşta (ezgi sesine göre seçilen) üç sesli akor (piyano benzeri, sönümlü), ölçü başında bas,
 * davul (vuruşlarda pes "küt", sekizliklerde zil gürültüsü). Akor tonları ezgiyle çakışır: gerçekçi zorluk.
 */
function addAccompaniment(out: Float32Array, m: Melody, truth: Truth[], beatTime: (b: number) => number, lead: number, sr: number, level: number, rand: () => number, tr: number) {
  const beatsPerBar = (m.meter.count * 4) / m.meter.unit;
  const total = m.notes.reduce((s, n) => s + n[1], 0);
  const note = (midi: number, t0: number, dur: number, amp: number, decay: number) => {
    const f = 440 * 2 ** ((midi - 69) / 12);
    for (let i = Math.floor(t0 * sr); i < Math.min(out.length, (t0 + dur) * sr); i++) {
      const u = i / sr - t0;
      const env = Math.exp(-u / decay) * Math.min(1, u / 0.005);
      let s = 0;
      for (let h = 1; h <= 6; h++) if (f * h < sr / 2.2) s += Math.sin(2 * Math.PI * f * h * u) / (h * h);
      out[i] += amp * level * env * s;
    }
  };
  const melodyAt = (b: number) => truth.find((t) => t.at <= b && b < t.at + t.len)?.midi ?? truth[0].midi;
  for (let b = 0; b < total; b += 1) {
    const t0 = lead + beatTime(b);
    const dur = beatTime(b + 1) - beatTime(b);
    const mel = melodyAt(b) - tr;
    // Ezgi sesini kök/üçlü/beşli olarak içeren basit bir majör/minör akor (ezgi sesi ortadaki oktavda).
    const root = mel - [0, 4, 7][Math.floor(rand() * 3)];
    const third = rand() < 0.5 ? 3 : 4;
    for (const iv of [0, third, 7]) note(root - 12 + iv + tr, t0, dur * 0.95, 0.12, 0.5);
    if (b % beatsPerBar === 0) note(root - 24 + tr, t0, dur * 1.9, 0.25, 0.8);
    // Davul: pes "küt" her vuruşta, zil sekizliklerde
    for (let i = Math.floor(t0 * sr); i < Math.min(out.length, (t0 + 0.12) * sr); i++) {
      const u = i / sr - t0;
      out[i] += level * 0.35 * Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-u / 0.02)) * u) * Math.exp(-u / 0.05);
    }
    for (const half of [0, 0.5]) {
      const th = lead + beatTime(b + half);
      let prev = 0;
      for (let i = Math.floor(th * sr); i < Math.min(out.length, (th + 0.05) * sr); i++) {
        const u = i / sr - th;
        const g = rand() * 2 - 1;
        out[i] += level * 0.08 * (g - prev) * Math.exp(-u / 0.015);
        prev = g;
      }
    }
  }
}

/** Schroeder yankısı (4 tarak + 2 tümgeçiren), %35 ıslak. */
function reverb(x: Float32Array, sr: number, rt60: number) {
  const combs = [0.0297, 0.0371, 0.0411, 0.0437].map((d) => Math.round(d * sr));
  const wet = new Float32Array(x.length);
  for (const D of combs) {
    const g = 10 ** ((-3 * D) / (sr * rt60));
    const buf = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) buf[i] = x[i] + (i >= D ? g * buf[i - D] : 0);
    for (let i = 0; i < x.length; i++) wet[i] += buf[i] / combs.length;
  }
  for (const [d, g] of [[0.005, 0.7], [0.0017, 0.7]] as const) {
    const D = Math.round(d * sr);
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = -g * wet[i] + (i >= D ? wet[i - D] + g * y[i - D] : 0);
    wet.set(y);
  }
  for (let i = 0; i < x.length; i++) x[i] = 0.75 * x[i] + 0.35 * wet[i];
}

/** Zor küme için ek ezgiler: aksak 9/8, 6/8, hızlı on altılıklar, aynı perdede tekrar eden heceler. */
export const HARD_MELODIES: Melody[] = [
  {
    name: 'aksak 9/8 (2+2+2+3)',
    bpm: 100, // dörtlük = 100 → sekizlik 200
    meter: { count: 9, unit: 8, groups: [2, 2, 2, 3] },
    notes: [
      [57, 1], [59, 1], [60, 1], [59, 1.5],
      [60, 1], [62, 1], [64, 1], [62, 1.5],
      [60, 0.5], [59, 0.5], [57, 1], [59, 1], [60, 1.5],
      [59, 1], [57, 1], [56, 1], [57, 1.5],
    ],
  },
  {
    name: 'oyun havası 6/8',
    bpm: 96, // noktalı dörtlük ≈ 64
    meter: { count: 6, unit: 8, groups: [3, 3] },
    notes: [
      [55, 1], [57, 0.5], [59, 1], [60, 0.5],
      [62, 1.5], [60, 1.5],
      [59, 1], [57, 0.5], [55, 1], [57, 0.5],
      [59, 3],
      [60, 1], [62, 0.5], [64, 1], [62, 0.5],
      [60, 1.5], [59, 1.5],
      [57, 1], [59, 0.5], [57, 1], [55, 0.5],
      [55, 3],
    ],
  },
  {
    name: 'hızlı on altılıklar',
    bpm: 104,
    meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
    notes: [
      [57, 0.25], [59, 0.25], [60, 0.25], [62, 0.25], [64, 0.5], [62, 0.5], [60, 1], [59, 1],
      [60, 0.25], [62, 0.25], [64, 0.25], [65, 0.25], [64, 0.5], [62, 0.5], [60, 2],
      [59, 0.25], [60, 0.25], [59, 0.25], [57, 0.25], [56, 0.5], [57, 0.5], [59, 1], [57, 1],
      [57, 4],
    ],
  },
  {
    name: 'tekrar eden heceler',
    bpm: 88,
    meter: { count: 4, unit: 4, groups: [1, 1, 1, 1] },
    notes: [
      [60, 1], [60, 1], [60, 0.5], [60, 0.5], [62, 1],
      [64, 1], [64, 1], [62, 1], [62, 1],
      [60, 0.5], [60, 0.5], [60, 0.5], [60, 0.5], [59, 1], [59, 1],
      [57, 4],
    ],
  },
];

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
