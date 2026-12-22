/** Paylaşma (WhatsApp vb.) ya da indirme. iOS'ta Web Share API dosya paylaşımını destekler. */

/** Dosya adı: Türkçe harfler korunur, yasak karakterler atılır. */
export function fileName(title: string, ext: string): string {
  const base = (title || 'nota').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'nota';
  return `${base}.${ext}`;
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'needs-tap';

/** Dosya hazırlamak uzun sürerse iOS dokunuş iznini düşürür: bu durumda yeni bir dokunuş istenir. */

export async function shareOrDownload(files: File[], title: string, retry = false): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files, title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      if ((e as Error).name === 'NotAllowedError' && !retry) return 'needs-tap';
      // Paylaşım başarısızsa indirmeye düş.
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    // Bağlantı hemen kaldırılırsa bazı tarayıcılar dosya adını unutur.
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10_000);
  }
  return 'downloaded';
}
