import type { VerovioToolkit } from 'verovio/esm';

export interface EngraveRequest {
  mei: string;
  /** Kullanılabilir genişlik (CSS piksel). */
  width: number;
  /** Verovio ölçeği (%). */
  scale: number;
}

export interface EngraveResult {
  svg: string;
  ms: number;
}

export interface LinesResult {
  svgs: string[];
  /** Her satırın kullanılan ölçeği (kalabalık satır küçülür). */
  scales: number[];
  ms: number;
}

/** Verovio'nun uyarı çıktısını toplar (konsolu kirletmesin): createVerovioModule({ printErr: log.push }). */
export class EngraveLog {
  text = '';
  push = (line: string) => {
    this.text += `${line}\n`;
  };
  take(): string {
    const t = this.text;
    this.text = '';
    return t;
  }
}

const BASE_OPTIONS = {
  pageHeight: 60000,
  pageMarginLeft: 20,
  pageMarginRight: 20,
  pageMarginTop: 30,
  pageMarginBottom: 30,
  adjustPageHeight: true,
  header: 'none',
  footer: 'none',
  svgViewBox: true,
  svgRemoveXlink: true,
  lyricSize: 4,
  // Süreyle doğru orantılı aralık: dolu ölçüler aynı genişlikte olur (Finale'deki gibi zaman orantılı yerleşim).
  spacingNonLinear: 1,
  spacingLinear: 0.25,
} as const;

/** Tüm eseri tek SVG'ye çizer (dışa aktarma için). */
export function engrave(tk: VerovioToolkit, req: EngraveRequest): EngraveResult {
  const t0 = performance.now();
  tk.setOptions({
    ...BASE_OPTIONS,
    pageWidth: Math.max(300, Math.round((req.width * 100) / req.scale)),
    breaks: 'encoded',
    scale: req.scale,
    spacingSystem: 14,
  });
  if (!tk.loadData(req.mei)) throw new Error('Verovio MEI verisini okuyamadı');
  let svg = '';
  for (let i = 1; i <= tk.getPageCount(); i++) svg += tk.renderToSVG(i);
  return { svg, ms: performance.now() - t0 };
}

export interface LineSpec {
  mei: string;
  /** En kalabalık ölçünün gereksinimi (Verovio birimi). */
  need: number;
}

export interface LinesRequest {
  lines: LineSpec[];
  width: number;
  scale: number;
  perLine: number;
  header: number;
}

/** Sol + sağ kenar boşluğu (iç birim; Verovio'nun çizim birimi sayfa biriminin 10 katıdır). */
const MARGINS = 400;

/** Satırın ölçeği: en kalabalık ölçü sığmıyorsa satır küçülür (ölçü sayısı değişmez). */
export function lineScale(req: Pick<LinesRequest, 'width' | 'scale' | 'perLine' | 'header'>, need: number): number {
  // Kullanılabilir iç genişlik = (genişlik × 100 / ölçek) × 10
  const fit = Math.floor((req.width * 1000) / (req.perLine * need + MARGINS + req.header));
  // Okunabilirlik sınırı: bunun altına inilmez (çok kalabalık satırda sözler sıkışabilir).
  return Math.max(26, Math.min(req.scale, fit));
}

const cache = new Map<string, string>();
const CACHE_MAX = 600;

/**
 * Satırları ayrı ayrı çizer. Aynı satır (aynı MEI, genişlik, ölçek) önbellekten gelir: bir notayı
 * değiştirmek yalnız o satırı yeniden çizdirir.
 */
export function engraveLines(tk: VerovioToolkit, req: LinesRequest): LinesResult {
  const t0 = performance.now();
  const svgs: string[] = [];
  const scales: number[] = [];
  let current = '';
  for (const line of req.lines) {
    const scale = lineScale(req, line.need);
    const key = `${req.width}|${scale}|${line.mei}`;
    let svg = cache.get(key);
    if (svg === undefined) {
      const opt = `${scale}|${req.width}`;
      if (opt !== current) {
        tk.setOptions({ ...BASE_OPTIONS, pageWidth: Math.max(300, Math.round((req.width * 100) / scale)), breaks: 'encoded', scale });
        current = opt;
      }
      if (!tk.loadData(line.mei)) throw new Error('Verovio MEI verisini okuyamadı');
      svg = tk.renderToSVG(1);
      cache.set(key, svg);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
    }
    svgs.push(svg);
    scales.push(scale);
  }
  return { svgs, scales, ms: performance.now() - t0 };
}

export interface PagesRequest {
  mei: string;
  /** A4 sayfa için ölçek (%). */
  scale: number;
}

/**
 * A4 sayfalara çizer (PDF/PNG için). Sayfa kesimleri sistemler (porte satırları) arasındadır;
 * başlık ve besteci ilk sayfanın başında (MEI başlığından).
 */
export function engravePages(tk: VerovioToolkit, req: PagesRequest): string[] {
  tk.setOptions({
    ...BASE_OPTIONS,
    pageWidth: 2100,
    pageHeight: 2970,
    pageMarginLeft: 100,
    pageMarginRight: 100,
    pageMarginTop: 80,
    pageMarginBottom: 80,
    adjustPageHeight: false,
    breaks: 'encoded',
    scale: req.scale,
    header: 'auto',
    footer: 'none',
    spacingSystem: 10,
    // Kağıtta eşit ölçü genişliği şart değil: kısa notalara (ve sözlere) daha çok yer.
    spacingNonLinear: 0.6,
    lyricSize: 4.5,
  });
  if (!tk.loadData(req.mei)) throw new Error('Verovio MEI verisini okuyamadı');
  const out: string[] = [];
  for (let i = 1; i <= tk.getPageCount(); i++) out.push(tk.renderToSVG(i));
  return out;
}
