import { PHOTO_LIMITS, type PhotoImage } from './schema';
import { findStrips, rowInk } from './strips';

/** Fotoğrafı tarayıcıya çizdirir. iPhone'da HEIC de çözülür (Safari); sonuç JPEG olarak gönderilir. */
async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new Error('Fotoğraf açılamadı. HEIC ise iPhone Ayarlar → Kamera → Biçimler → "En Uyumlu" seçeneğini deneyin.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

async function toJpeg(c: HTMLCanvasElement, quality = 0.85): Promise<string> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', quality));
  if (!blob) throw new Error('Görüntü kodlanamadı');
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Bir sayfa: bütün görüntü (uzun kenar 1600 px) + porte aralarından kesilmiş yüksek çözünürlüklü şeritler (genişlik ≤ 2000 px).
 */
export async function preparePage(file: Blob, pageNo: number, maxStrips = 10, scale = 1): Promise<PhotoImage[]> {
  const bmp = await loadBitmap(file);
  const W = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const H = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  // Bütün sayfa
  const k = Math.min(1, (1600 * scale) / Math.max(W, H));
  const whole = canvas(W * k, H * k);
  const wc = whole.getContext('2d')!;
  wc.fillStyle = '#fff';
  wc.fillRect(0, 0, whole.width, whole.height);
  wc.drawImage(bmp, 0, 0, whole.width, whole.height);
  const out: PhotoImage[] = [{ media_type: 'image/jpeg', data: await toJpeg(whole, scale < 1 ? 0.75 : 0.82), label: `Sayfa ${pageNo} — tam görüntü` }];

  // Şerit bulma: ~1000 px genişlikte gri tonlu kopya üzerinde
  const ks = Math.min(1, 1000 / W);
  const small = canvas(W * ks, H * ks);
  const sc = small.getContext('2d', { willReadFrequently: true })!;
  sc.drawImage(bmp, 0, 0, small.width, small.height);
  const px = sc.getImageData(0, 0, small.width, small.height).data;
  const gray = new Uint8ClampedArray(small.width * small.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  let strips = findStrips(rowInk(gray, small.width, small.height));
  if (strips.length <= 1) return out; // tek sistem: bütün görüntü yeterli
  if (strips.length > maxStrips) {
    // Komşuları birleştirerek sınıra indir
    const per = Math.ceil(strips.length / maxStrips);
    const merged = [];
    for (let i = 0; i < strips.length; i += per) merged.push({ y0: strips[i].y0, y1: strips[Math.min(strips.length, i + per) - 1].y1 });
    strips = merged;
  }
  const kw = Math.min(1, (2000 * scale) / W);
  for (const [i, s] of strips.entries()) {
    const y0 = s.y0 / ks;
    const hh = (s.y1 - s.y0) / ks;
    const c = canvas(W * kw, hh * kw);
    const cx = c.getContext('2d')!;
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(bmp, 0, y0, W, hh, 0, 0, c.width, c.height);
    out.push({ media_type: 'image/jpeg', data: await toJpeg(c, scale < 1 ? 0.78 : 0.85), label: `Sayfa ${pageNo} — şerit ${i + 1}/${strips.length}` });
  }
  if ('close' in bmp) bmp.close();
  return out;
}

/** Tek bir isteğe sığar mı? */
export function fitsRequest(images: PhotoImage[]): boolean {
  const total = images.reduce((s, x) => s + x.data.length, 0);
  return images.length <= PHOTO_LIMITS.maxImages && total <= PHOTO_LIMITS.maxTotalChars && images.every((x) => x.data.length <= PHOTO_LIMITS.maxImageChars);
}

/** Bir sayfayı tek isteğe sığacak biçimde hazırlar: gerekirse çözünürlüğü düşürür. */
export async function preparePageForRequest(file: Blob, pageNo: number): Promise<PhotoImage[]> {
  for (const scale of [1, 0.8, 0.65, 0.5]) {
    const images = await preparePage(file, pageNo, PHOTO_LIMITS.maxImages - 1, scale);
    if (fitsRequest(images)) return images;
  }
  throw new Error(`Sayfa ${pageNo} çok büyük: fotoğrafı daha düşük çözünürlükte deneyin.`);
}
