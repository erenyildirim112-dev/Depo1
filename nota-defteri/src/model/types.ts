/**
 * Nota Defteri iç veri modeli.
 *
 * Eser (Project) → porteler (Staff) → sesler (Voice) → ölçü içerikleri (Bar) → olaylar (MusicEvent).
 * Ölçüye ait, tüm portelerde ortak bilgiler (çizgiler, usul değişimi) `Project.measures` içindedir;
 * `voice.bars[i]` ile `project.measures[i]` aynı ölçüyü anlatır.
 *
 * Süreler tam sayı "tick" ile ölçülür: birlik = 1920 tick (dörtlük = 480, MIDI'deki 480 PPQ ile aynı).
 * 1920 sayısı 2, 3 ve 5'e bölündüğü için 1/128'e kadar düz notalar, triole ve beşleme tam sayı kalır.
 */

export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** Perde: harf + oktav (bilimsel gösterim, Do4 = orta Do) + değiştirici (yarım ton; −2…+2). */
export interface Pitch {
  step: Step;
  octave: number;
  alter: number;
}

/** Temel süre: 1 birlik, 2 ikilik, 4 dörtlük, 8 sekizlik, 16 on altılık, 32 otuz ikilik, 64 altmış dörtlük. */
export type DurBase = 1 | 2 | 4 | 8 | 16 | 32 | 64;

export interface Duration {
  base: DurBase;
  dots: 0 | 1 | 2;
}

/** Tuplet (triole vb.): `num` notalık süre `numbase` notalık yere sığar (triole: 3 / 2). */
export interface TupletRef {
  id: string;
  num: number;
  numbase: number;
}

interface EventBase {
  id: string;
  dur: Duration;
  tuplet?: TupletRef;
}

export interface NoteEvent extends EventBase {
  kind: 'note';
  /** Bir perde = tek nota; birden çok perde = akor (aynı sapta). */
  pitches: Pitch[];
  /** Bu nota bir sonrakine bağlı mı (bağ / tie). */
  tieNext?: boolean;
  /** Akor sembolü: "Am", "D7", "Fmaj7"… */
  chord?: string;
  /** Söz hecesi. Sonu "-" ise hece sonraki notada devam eder. */
  lyric?: string;
}

export interface RestEvent extends EventBase {
  kind: 'rest';
  chord?: string;
}

export type MusicEvent = NoteEvent | RestEvent;

export interface Bar {
  events: MusicEvent[];
}

export interface Voice {
  id: string;
  bars: Bar[];
}

export type Clef = 'G' | 'F';

export interface Staff {
  id: string;
  clef: Clef;
  voices: Voice[];
}

export type Barline = 'single' | 'double' | 'end' | 'repeat-start' | 'repeat-end' | 'repeat-both';

export interface MeasureMeta {
  id: string;
  /** Ölçünün sağ çizgisi. */
  right: Barline;
  /** Ölçünün sol çizgisi (yalnız tekrar başı için). */
  left?: 'repeat-start';
}

export type Mode = 'major' | 'minor';

/** Ton: armatürdeki diyez (+) / bemol (−) sayısı ve kip. */
export interface KeySig {
  fifths: number;
  mode: Mode;
}

/**
 * Usul: pay/payda ve vuruş gruplaması.
 * Ör. 9/8 aksak = { count: 9, unit: 8, groups: [2, 2, 2, 3] }.
 * `groups` toplamı `count`'a eşittir ve `unit` cinsindendir.
 */
export interface Meter {
  count: number;
  unit: number;
  groups: number[];
}

export interface Project {
  schemaVersion: 1;
  id: string;
  title: string;
  composer: string;
  key: KeySig;
  meter: Meter;
  /** Dörtlük başına vuruş (BPM). */
  tempo: number;
  /** Yarım ton cinsinden transpoze (−11…+11). */
  transpose: number;
  /** Çalma sesi (ör. "piyano"). */
  instrument: string;
  folderId: string;
  createdAt: number;
  updatedAt: number;
  measures: MeasureMeta[];
  staves: Staff[];
  /** Sesten nota: ham notalar ve ayarlar (yeniden ayar için). */
  audio?: import('../audio/transcribe').AudioSource;
  /** Fotoğraftan nota: süresi tutmayan ölçüler ve emin olunamayan yerler (kullanıcı gözden geçirsin diye). */
  photo?: { badBars: { measure: number; detail: string }[]; uncertain: { measure: number; note: string }[] };
  /** Çöp kutusuna atıldığı an (yoksa etkin). Çöpten geri alınabilir; 30 gün sonra kalıcı silinir. */
  deletedAt?: number;
}

export interface Folder {
  id: string;
  name: string;
  /** Sistem klasörleri silinemez/yeniden adlandırılamaz. */
  system: boolean;
  order: number;
  /** Eşitleme için (sistem klasörlerinde 0). */
  updatedAt?: number;
  /** Silinmiş kullanıcı klasörü (eşitleme için iz). */
  deletedAt?: number;
}
