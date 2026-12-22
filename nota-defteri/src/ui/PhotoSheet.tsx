import { useEffect, useRef, useState } from 'react';
import { readServer, requestScore, saveServer } from '../photo/client';
import { mergePages, photoToProject } from '../photo/convert';
import { preparePageForRequest } from '../photo/prepare';
import type { Project } from '../model/types';

interface Props {
  onDone: (p: Project, note: string) => void;
  onClose: () => void;
}

export function PhotoSheet({ onDone, onClose }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [phase, setPhase] = useState<'idle' | 'working'>('idle');
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [server, setServer] = useState(readServer);
  const [showServer, setShowServer] = useState(!readServer().url);
  const abort = useRef<AbortController | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setThumbs(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  useEffect(() => () => abort.current?.abort(), []);

  const add = (list: FileList | null) => {
    // FileList canlıdır: input temizlenmeden önce kopyala.
    const picked = list ? Array.from(list) : [];
    if (picked.length) setFiles((f) => [...f, ...picked].slice(0, 8));
  };

  const run = async () => {
    setError(null);
    setPhase('working');
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      // Her sayfa ayrı istek: gövde sınırı ve süre sınırı aşılmaz.
      const raws: unknown[] = [];
      for (const [i, f] of files.entries()) {
        const of = files.length > 1 ? ` (${i + 1}/${files.length})` : '';
        setStage(`Sayfa hazırlanıyor${of}: porte şeritleri kesiliyor…`);
        const images = await preparePageForRequest(f, i + 1);
        setStage(`Nota okunuyor${of}… (sayfa başına bir iki dakika sürebilir)`);
        raws.push(await requestScore(server, images, ctl.signal));
      }
      const r = photoToProject(mergePages(raws));
      const parts = [`${r.project.measures.length} ölçü`];
      if (r.badBars.length) parts.push(`${r.badBars.length} ölçünün süresi tutmuyor`);
      if (r.uncertain.length) parts.push(`${r.uncertain.length} şüpheli yer`);
      onDone(r.project, parts.join(' · ') + (r.warnings.length ? ` · ${r.warnings.join(' ')}` : ''));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message);
      setPhase('idle');
    }
  };

  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && phase === 'idle' && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Fotoğraftan nota">
        <header className="sheet-head">
          <h2>Fotoğraftan nota</h2>
          <button
            type="button"
            className="close"
            aria-label={phase === 'working' ? 'Vazgeç' : 'Kapat'}
            onClick={() => {
              abort.current?.abort();
              onClose();
            }}
          >
            ✕
          </button>
        </header>

        {phase === 'idle' && (
          <>
            <p className="small muted">
              Nota sayfalarının fotoğrafını çekin ya da galeriden seçin (en fazla 8 sayfa, sırayla). Sayfayı düz ve aydınlık çekin. İlk sürüm en üst portedeki ana ezgiyi okur.
            </p>
            <div className="audio-src">
              <button type="button" onClick={() => cam.current?.click()}>
                📷 Fotoğraf çek
              </button>
              <button type="button" onClick={() => pick.current?.click()}>
                🖼 Galeriden seç
              </button>
            </div>
            <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
            <input
              ref={pick}
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              hidden
              data-testid="photo-files"
              onChange={(e) => (add(e.target.files), (e.target.value = ''))}
            />
            {files.length > 0 && (
              <ol className="thumbs" aria-label="Seçilen sayfalar">
                {thumbs.map((u, i) => (
                  <li key={u}>
                    <img src={u} alt={`Sayfa ${i + 1}`} />
                    <button type="button" aria-label={`Sayfa ${i + 1}'i çıkar`} onClick={() => setFiles((f) => f.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <button type="button" className="new-here" disabled={!files.length || !server.url} onClick={() => void run()}>
              Notaya çevir{files.length ? ` (${files.length} sayfa)` : ''}
            </button>

            <details className="cloud-box" open={showServer} onToggle={(e) => setShowServer((e.target as HTMLDetailsElement).open)}>
              <summary>Sunucu ayarı</summary>
              <div className="cloud">
                <p className="small muted">
                  Fotoğraf okuma, Claude yapay zekâsını kullanan bir sunucu işlevinde yapılır (API anahtarı telefonda durmaz). Kurulum: README → "7. adım".
                </p>
                <label>
                  Sunucu adresi
                  <input
                    value={server.url}
                    placeholder="https://…/api/fotograftan-nota"
                    inputMode="url"
                    autoCapitalize="off"
                    autoCorrect="off"
                    onChange={(e) => setServer((s) => ({ ...s, url: e.target.value }))}
                    onBlur={() => saveServer(server)}
                  />
                </label>
                <label>
                  Erişim kodu (varsa)
                  <input value={server.code} autoCapitalize="off" autoCorrect="off" onChange={(e) => setServer((s) => ({ ...s, code: e.target.value }))} onBlur={() => saveServer(server)} />
                </label>
              </div>
            </details>
          </>
        )}

        {phase === 'working' && (
          <div className="working" role="status" aria-live="polite">
            <p>{stage}</p>
            <progress />
          </div>
        )}

        {error && (
          <p className="small err" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
