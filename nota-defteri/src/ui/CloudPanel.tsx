import { useState } from 'react';
import { readConfig, readSession, saveConfig, sendCode, signOut, verifyCode, type CloudConfig } from '../sync/supabase';

export interface CloudStatus {
  state: 'off' | 'syncing' | 'ok' | 'error';
  at?: number;
  message?: string;
}

interface Props {
  status: CloudStatus;
  onChanged: () => void;
  onSyncNow: () => void;
}

const time = (t?: number) => (t ? new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '');

export function CloudPanel({ status, onChanged, onSyncNow }: Props) {
  const [cfg, setCfg] = useState<CloudConfig | null>(readConfig);
  const [session, setSession] = useState(readSession);
  const [url, setUrl] = useState(cfg?.url ?? '');
  const [key, setKey] = useState(cfg?.anonKey ?? '');
  const [email, setEmail] = useState(session?.email ?? '');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!cfg) {
    return (
      <div className="cloud">
        <p className="small muted">
          Eserleriniz bu cihazda saklanır ve çevrimdışı çalışır. Telefon, tablet ve bilgisayar arasında eşitlemek için bir Supabase projesi bağlayın
          (kurulum: <code>supabase/kurulum.sql</code>).
        </p>
        <label>
          Supabase adresi
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" inputMode="url" autoCapitalize="off" autoCorrect="off" />
        </label>
        <label>
          Herkese açık (anon) anahtar
          <input value={key} onChange={(e) => setKey(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        </label>
        <button
          type="button"
          disabled={!/^https:\/\/.+/.test(url.trim()) || key.trim().length < 20}
          onClick={() => {
            saveConfig({ url, anonKey: key });
            setCfg(readConfig());
          }}
        >
          Bağla
        </button>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="cloud">
        <p className="small muted">Giriş için e-postanıza 6 haneli kod gönderilir.</p>
        <label>
          E-posta
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="off" />
        </label>
        {!sent ? (
          <button type="button" disabled={busy || !/.+@.+\..+/.test(email)} onClick={() => guard(async () => (await sendCode(cfg, email), setSent(true)))}>
            {busy ? 'Gönderiliyor…' : 'Kod gönder'}
          </button>
        ) : (
          <>
            <label>
              Kod
              <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <button
              type="button"
              disabled={busy || code.trim().length < 6}
              onClick={() =>
                guard(async () => {
                  setSession(await verifyCode(cfg, email, code));
                  onChanged();
                })
              }
            >
              Giriş yap
            </button>
            <button type="button" className="link" onClick={() => setSent(false)}>
              Kodu yeniden gönder
            </button>
          </>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            saveConfig(null);
            setCfg(null);
          }}
        >
          Bulut bağlantısını kaldır
        </button>
        {msg && <p className="small err">{msg}</p>}
      </div>
    );
  }

  return (
    <div className="cloud">
      <p className="small">
        <strong>{session.email}</strong> ile eşitleniyor.{' '}
        <span data-testid="cloud-status" className={status.state === 'error' ? 'err' : 'muted'}>
          {status.state === 'syncing' && 'Eşitleniyor…'}
          {status.state === 'ok' && `✓ Eşitlendi ${time(status.at)}`}
          {status.state === 'error' && `⚠ ${status.message ?? 'Eşitlenemedi'} — değişiklikler bu cihazda güvende, sonra yeniden denenecek.`}
        </span>
      </p>
      <div className="row">
        <button type="button" onClick={onSyncNow} disabled={status.state === 'syncing'}>
          Şimdi eşitle
        </button>
        <button
          type="button"
          onClick={() => {
            signOut();
            setSession(null);
            onChanged();
          }}
        >
          Çıkış
        </button>
      </div>
    </div>
  );
}
