/**
 * Transpoze: perde yazımını tona göre doğru yapar (Do majör +2 → Re majör; Fa♯ değil Sol♭ gibi hatalar olmaz).
 * Yeni ton, eşseslerden armatürü en az olanıdır (Re♭ / Do♯ arasında Re♭ = 5 bemol, Do♯ = 7 diyez → Re♭).
 */
import { AEU_ACCIDENTALS, diatonic, keyAlter, midi, STEPS } from './pitch';
import type { KeySig, MusicEvent, Pitch, Project, Step } from './types';

const STEP_SEMI: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Majör tonun (ya da minörün göreceli majörünün) beşliler çemberindeki yeri → tonik (harf, değiştirici). */
function tonic(k: KeySig): { step: Step; alter: number } {
  // Majör tonik: fifths × 7 yarım ton (mod 12), harf: fifths × 4 basamak (mod 7).
  const f = k.mode === 'major' ? k.fifths : k.fifths + 3; // minörün tonu: göreceli majörden 3 beşli yukarı (La = Do + 3)
  const step = STEPS[(((f * 4) % 7) + 7) % 7];
  const semi = (((f * 7) % 12) + 12) % 12;
  let alter = semi - STEP_SEMI[step];
  if (alter > 6) alter -= 12;
  if (alter < -6) alter += 12;
  return { step, alter };
}

/** Ton `semitones` kadar kayınca yeni ton (armatürü en az olan eşses). */
export function transposeKey(k: KeySig, semitones: number): KeySig {
  const s = ((semitones % 12) + 12) % 12;
  // Bir yarım ton = 7 beşli (mod 12). Aday: fifths + 7s, ±12.
  const r = (((k.fifths + 7 * s) % 12) + 12) % 12; // 0…11
  const cands = [r, r - 12].filter((f) => f >= -7 && f <= 7);
  const best = cands.reduce((a, b) => (Math.abs(b) < Math.abs(a) || (Math.abs(b) === Math.abs(a) && b < a) ? b : a));
  return { fifths: best, mode: k.mode };
}

/** Eski tondan yeni tona geçişte harf kayması (basamak) — tonik harfleri arasındaki fark. */
function stepShift(from: KeySig, to: KeySig, semitones: number): number {
  const a = tonic(from);
  const b = tonic(to);
  let shift = STEPS.indexOf(b.step) - STEPS.indexOf(a.step);
  // Yön: yarım ton kaymasıyla aynı işaret ve yakın büyüklükte olsun.
  const approx = Math.round((semitones * 7) / 12);
  while (shift - approx > 3) shift -= 7;
  while (approx - shift > 3) shift += 7;
  return shift;
}

export function transposePitch(p: Pitch, semitones: number, shift: number): Pitch {
  const d = diatonic(p) + shift;
  const octave = Math.floor(d / 7);
  const step = STEPS[((d % 7) + 7) % 7];
  const natural = midi({ step, octave, alter: 0 });
  const alter = midi(p) + semitones - natural;
  if (!p.aeu) return { step, octave, alter };
  // Koma işaretli nota: yarım ses ≈ 4,5 koma; toplam sapmaya en yakın AEU işareti (ya da işaretsiz).
  const k = alter * 4.5 + p.aeu;
  const best = [0, ...AEU_ACCIDENTALS.map((a) => a.aeu)].reduce((x, y) => (Math.abs(y - k) < Math.abs(x - k) ? y : x));
  return best ? { step, octave, alter: 0, aeu: best } : { step, octave, alter: 0 };
}

const ROOT_RE = /^([A-G])(#|b|♯|♭)?/;

/** Akor sembolünü transpoze eder: "F#m7/C#" +1 (yeni ton La majör) → "Gm7/D". */
export function transposeChord(symbol: string, semitones: number, shift: number): string {
  const one = (s: string) => {
    const m = ROOT_RE.exec(s);
    if (!m) return s;
    const alter = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
    const p = transposePitch({ step: m[1] as Step, octave: 4, alter }, semitones, shift);
    const acc = p.alter === 1 ? '#' : p.alter === -1 ? 'b' : p.alter === 2 ? '##' : p.alter === -2 ? 'bb' : '';
    return p.step + acc + s.slice(m[0].length);
  };
  const [main, bass] = symbol.split('/');
  return bass !== undefined && ROOT_RE.test(bass) ? `${one(main)}/${one(bass)}` : one(symbol);
}

/** Bütün eseri transpoze eder (perde, ton, akorlar). Yazımda aşırı değiştirici (𝄪/𝄫) çıkarsa eşsesle sadeleştirir. */
export function transposeProject(p: Project, semitones: number): Project {
  if (semitones === 0) return p;
  const key = transposeKey(p.key, semitones);
  const shift = stepShift(p.key, key, semitones);
  const tp = (x: Pitch) => simplify(transposePitch(x, semitones, shift), key.fifths);
  const te = (e: MusicEvent): MusicEvent => {
    const chord = e.chord ? transposeChord(e.chord, semitones, shift) : undefined;
    if (e.kind === 'rest') return chord ? { ...e, chord } : e;
    return { ...e, pitches: e.pitches.map(tp), ...(chord ? { chord } : {}) };
  };
  return {
    ...p,
    key,
    staves: p.staves.map((s) => ({ ...s, voices: s.voices.map((v) => ({ ...v, bars: v.bars.map((b) => ({ events: b.events.map(te) })) })) })),
  };
}

function simplify(p: Pitch, fifths: number): Pitch {
  if (p.aeu || Math.abs(p.alter) < 2) return p;
  // Çift diyez/bemolü komşu harfe çevir (ör. Fa𝄪 → Sol).
  const m = midi(p);
  const dir = p.alter > 0 ? 1 : -1;
  const d = diatonic(p) + dir;
  const octave = Math.floor(d / 7);
  const step = STEPS[((d % 7) + 7) % 7];
  const alter = m - midi({ step, octave, alter: 0 });
  void fifths;
  return { step, octave, alter };
}

export interface PartOption {
  id: string;
  name: string;
  /** Yazılan = duyulan + bu kadar yarım ton. */
  semitones: number;
}

/** Hazır partiler: transpoze eden çalgılar için yazılı perde. */
export const PARTS: PartOption[] = [
  { id: 'konser', name: 'Konser (Do)', semitones: 0 },
  { id: 'sib', name: 'Si♭ (klarnet, trompet, soprano sax)', semitones: 2 },
  { id: 'mib', name: 'Mi♭ (alto sax)', semitones: 9 },
  { id: 'fa', name: 'Fa (korno)', semitones: 7 },
];

/** Partiyi uygular. Mi♭ alto için +9 (büyük altılı yukarı), oktavı makul aralıkta tutmak için −12 gerekirse. */
export function partView(p: Project, part: PartOption): Project {
  if (part.semitones === 0) return p;
  let s = part.semitones;
  // Ortalama perde çok yükselirse bir oktav aşağı yaz.
  const all = p.staves[0].voices[0].bars.flatMap((b) => b.events.flatMap((e) => (e.kind === 'note' ? e.pitches.map(midi) : [])));
  const avg = all.length ? all.reduce((a, b) => a + b, 0) / all.length : 67;
  if (avg + s > 79) s -= 12;
  return transposeProject(p, s);
}

export { keyAlter };
