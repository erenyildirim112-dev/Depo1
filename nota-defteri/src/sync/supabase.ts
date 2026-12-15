import type { PullResult, RemoteStore, SyncRecord } from './engine';

/**
 * Supabase'e SDK'sız bağlantı (yalnız fetch): kimlik doğrulama e-posta kodu ile, veriler tek tabloda.
 * Proje adresi ve "anon" anahtarı herkese açık olacak biçimde tasarlanmıştır; erişimi satır güvenliği (RLS) korur.
 * Kurulum: supabase/kurulum.sql
 */
export interface CloudConfig {
  url: string;
  anonKey: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** ms */
  expiresAt: number;
  email: string;
}

const CONFIG_KEY = 'nota-defteri:bulut';
const SESSION_KEY = 'nota-defteri:oturum';

export function readConfig(): CloudConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null') as CloudConfig | null;
    return c?.url && c.anonKey ? c : null;
  } catch {
    return null;
  }
}

export function saveConfig(c: CloudConfig | null) {
  if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify({ url: c.url.trim().replace(/\/+$/, ''), anonKey: c.anonKey.trim() }));
  else localStorage.removeItem(CONFIG_KEY);
}

export function readSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
  } catch {
    return null;
  }
}

function saveSession(s: Session | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

export class CloudError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

async function call<T>(cfg: CloudConfig, path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${cfg.url}${path}`, {
      ...init,
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${init.token ?? cfg.anonKey}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new CloudError('Buluta ulaşılamadı (internet yok mu?)');
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try {
      const j = JSON.parse(text);
      msg = j.msg ?? j.message ?? j.error_description ?? j.error ?? text;
    } catch {
      /* düz metin */
    }
    throw new CloudError(`Bulut hatası (${res.status}): ${msg}`, res.status);
  }
  return (text ? JSON.parse(text) : null) as T;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { email: string };
}

const toSession = (t: TokenResponse): Session => ({
  accessToken: t.access_token,
  refreshToken: t.refresh_token,
  expiresAt: Date.now() + t.expires_in * 1000,
  email: t.user.email,
});

/** Giriş: e-postaya 6 haneli kod gönderir (ana ekrandaki uygulamadan çıkmadan giriş için bağlantı yerine kod). */
export async function sendCode(cfg: CloudConfig, email: string): Promise<void> {
  await call(cfg, '/auth/v1/otp', { method: 'POST', body: JSON.stringify({ email: email.trim(), create_user: true }) });
}

export async function verifyCode(cfg: CloudConfig, email: string, code: string): Promise<Session> {
  const t = await call<TokenResponse>(cfg, '/auth/v1/verify', {
    method: 'POST',
    body: JSON.stringify({ type: 'email', email: email.trim(), token: code.trim() }),
  });
  const s = toSession(t);
  saveSession(s);
  return s;
}

export function signOut() {
  saveSession(null);
}

/** Geçerli erişim anahtarı; süresi dolmak üzereyse yeniler. */
export async function accessToken(cfg: CloudConfig): Promise<string> {
  const s = readSession();
  if (!s) throw new CloudError('Giriş yapılmamış', 401);
  if (s.expiresAt - Date.now() > 60_000) return s.accessToken;
  try {
    const t = await call<TokenResponse>(cfg, '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: s.refreshToken }),
    });
    const n = toSession(t);
    saveSession(n);
    return n.accessToken;
  } catch (e) {
    if (e instanceof CloudError && e.status >= 400 && e.status < 500) signOut();
    throw e;
  }
}

interface Row {
  kind: 'project' | 'folder';
  id: string;
  data: SyncRecord['data'];
  updated_at: number;
  server_at: string;
}

const TABLE = 'nota_kayitlar';
const PAGE = 200;

export class SupabaseRemote implements RemoteStore {
  constructor(private cfg: CloudConfig) {}

  async pull(cursor: string | null): Promise<PullResult> {
    const token = await accessToken(this.cfg);
    const q = new URLSearchParams({ select: 'kind,id,data,updated_at,server_at', order: 'server_at.asc', limit: String(PAGE) });
    if (cursor) q.set('server_at', `gt.${cursor}`);
    const rows = await call<Row[]>(this.cfg, `/rest/v1/${TABLE}?${q}`, { token });
    return {
      records: rows.map((r) => ({ kind: r.kind, id: r.id, data: r.data, updatedAt: Number(r.updated_at) })),
      cursor: rows.length ? rows[rows.length - 1].server_at : cursor,
    };
  }

  async push(records: SyncRecord[]): Promise<void> {
    const token = await accessToken(this.cfg);
    // Sunucu işlevi yalnız daha yeni sürümü yazar (son yazan kazanır, eski cihaz yeniyi ezmez).
    await call(this.cfg, '/rest/v1/rpc/nota_yaz', {
      method: 'POST',
      token,
      body: JSON.stringify({ kayitlar: records.map((r) => ({ kind: r.kind, id: r.id, data: r.data, updated_at: r.updatedAt })) }),
    });
  }
}
