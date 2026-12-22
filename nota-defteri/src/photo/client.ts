import type { PhotoImage } from './schema';

const KEY = 'nota-defteri:fotoSunucu';

export interface PhotoServer {
  /** Sunucu fonksiyonunun adresi, ör. https://nota-defteri.vercel.app/api/fotograftan-nota */
  url: string;
  /** Sunucuda NOTA_ERISIM_KODU tanımlıysa */
  code: string;
}

/** Varsayılan: uygulama sunucu fonksiyonuyla aynı yerde yayınlanıyorsa (Vercel) göreli adres. */
export function readServer(): PhotoServer {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PhotoServer | null;
    if (s?.url) return s;
  } catch {
    /* varsayılan */
  }
  const onPages = location.hostname.endsWith('github.io');
  return { url: onPages ? '' : new URL('api/fotograftan-nota', document.baseURI).href, code: '' };
}

export function saveServer(s: PhotoServer) {
  localStorage.setItem(KEY, JSON.stringify({ url: s.url.trim(), code: s.code.trim() }));
}

/** Sunucuya gönderir; sonuç güvenilmezdir — çağıran `photoToProject` ile doğrular. */
export async function requestScore(server: PhotoServer, images: PhotoImage[], signal?: AbortSignal): Promise<unknown> {
  if (!server.url) throw new Error('Fotoğraftan nota sunucusu ayarlanmamış (aşağıdaki "Sunucu ayarı").');
  let res: Response;
  try {
    res = await fetch(server.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(server.code ? { 'x-nota-erisim': server.code } : {}) },
      body: JSON.stringify({ images }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Sunucuya ulaşılamadı. İnternet bağlantısını ve sunucu adresini kontrol edin.');
  }
  let body: { sonuc?: unknown; hata?: string } = {};
  try {
    body = await res.json();
  } catch {
    /* boş */
  }
  if (!res.ok) throw new Error(body.hata ?? `Sunucu hatası (${res.status})`);
  if (!body.sonuc) throw new Error('Sunucu boş yanıt döndü');
  return body.sonuc;
}
