import { z } from 'zod';

/**
 * Fotoğraftan nota: sunucunun Claude'dan istediği ve istemcinin yeniden doğruladığı sıkı JSON şeması.
 * Perdeler DUYULDUĞU GİBİ: anahtar, donanım ve ölçü içi değiştiriciler uygulanmış gerçek perde ("F#4", "Bb3").
 */
export const NoteSchema = z.object({
  rest: z.boolean().describe('Es ise true'),
  pitches: z.array(z.string()).describe('Duyulan perdeler, bilimsel gösterim: "C4" orta Do, "F#4", "Bb3", "C##5". Es için boş dizi. Akor notalarında birden çok.'),
  dur: z.enum(['w', 'h', 'q', 'e', 's', 't']).describe('w birlik, h ikilik, q dörtlük, e sekizlik, s on altılık, t otuz ikilik'),
  dots: z.number().int().describe('Nokta sayısı: 0, 1 ya da 2'),
  tie: z.boolean().describe('Bu nota sonraki notaya bağlıysa true'),
  triplet: z.boolean().describe('Triole (3 nota 2 yerine) grubunun parçasıysa true'),
  chord: z.string().nullable().describe('Bu notanın üstündeki akor sembolü (ör. "Am", "D7", "F#m7b5") ya da null'),
  lyric: z.string().nullable().describe('Bu notanın altındaki söz hecesi (ilk kıta). Hece devam ediyorsa sonu "-". Yoksa null'),
});

export const MeasureSchema = z.object({
  left: z.enum(['normal', 'repeat-start']),
  right: z.enum(['single', 'double', 'end', 'repeat-end']),
  notes: z.array(NoteSchema),
});

export const ScoreSchema = z.object({
  title: z.string().describe('Eser adı; görünmüyorsa boş'),
  composer: z.string().describe('Besteci / söz yazarı; görünmüyorsa boş'),
  key: z.object({
    fifths: z.number().int().describe('Donanım: diyez sayısı pozitif, bemol sayısı negatif (−7…7)'),
    mode: z.enum(['major', 'minor']),
  }),
  meter: z.object({ count: z.number().int(), unit: z.number().int() }).describe('Usul, ör. 4/4 → count 4, unit 4; 9/8 → 9, 8'),
  tempo: z.number().int().nullable().describe('Dörtlük başına vuruş; yazılı değilse null'),
  clef: z.enum(['G', 'F']),
  measures: z.array(MeasureSchema).describe('En üst portedeki ana ezginin ölçüleri, baştan sona, sayfa sırasıyla'),
  uncertain: z
    .array(z.object({ measure: z.number().int().describe('1 tabanlı ölçü numarası'), note: z.string().describe('Neden emin olunamadığı, Türkçe') }))
    .describe('Okunamayan ya da emin olunamayan yerler'),
});

export type PhotoScore = z.infer<typeof ScoreSchema>;
export type PhotoNote = z.infer<typeof NoteSchema>;

/** İstemciden sunucuya giden istek. */
export interface PhotoImage {
  media_type: 'image/jpeg' | 'image/png' | 'image/webp';
  /** base64, önek yok */
  data: string;
  /** Görüntünün ne olduğu (ör. "Sayfa 1 — tam görüntü", "Sayfa 1 — şerit 2/5") */
  label: string;
}

export interface PhotoRequest {
  images: PhotoImage[];
}

/**
 * Bir isteğin sınırları (istemci de uygular; sunucu yeniden denetler).
 * Vercel istek gövdesini 4,5 MB ile sınırlar: her sayfa ayrı istekle gider.
 */
export const PHOTO_LIMITS = {
  maxImages: 12,
  /** base64 karakteri */
  maxImageChars: 2_000_000,
  maxTotalChars: 4_200_000,
} as const;
