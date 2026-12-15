import type { VerovioToolkit } from 'verovio/esm';

export interface EngraveRequest {
  mei: string;
  /** Kullanılabilir genişlik (CSS piksel). */
  width: number;
  /** Verovio ölçeği (%). Telefonda 40–55 iyi okunur. */
  scale: number;
}

export interface EngraveResult {
  svg: string;
  ms: number;
}

/**
 * Verovio araç takımıyla MEI'yi tek, kendi yüksekliğine uyan bir SVG sayfasına çizer.
 * Sayfa genişliği kapsayıcıya eşitlenir, satırlar MEI'deki <sb/> işaretlerinden kesilir:
 * porte hiçbir zaman ekrandan taşmaz.
 */
export function engrave(tk: VerovioToolkit, req: EngraveRequest): EngraveResult {
  const t0 = performance.now();
  const pageWidth = Math.max(300, Math.round((req.width * 100) / req.scale));
  tk.setOptions({
    pageWidth,
    pageHeight: 60000,
    pageMarginLeft: 20,
    pageMarginRight: 20,
    pageMarginTop: 30,
    pageMarginBottom: 30,
    adjustPageHeight: true,
    breaks: 'encoded',
    scale: req.scale,
    header: 'none',
    footer: 'none',
    svgViewBox: true,
    svgRemoveXlink: true,
    lyricSize: 4,
    spacingSystem: 14,
  });
  if (!tk.loadData(req.mei)) throw new Error('Verovio MEI verisini okuyamadı');
  const pages = tk.getPageCount();
  let svg = '';
  for (let i = 1; i <= pages; i++) svg += tk.renderToSVG(i);
  return { svg, ms: performance.now() - t0 };
}
