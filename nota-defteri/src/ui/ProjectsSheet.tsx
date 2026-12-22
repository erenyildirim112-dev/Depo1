import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_FOLDER_ID } from '../model/factory';
import type { Folder, Project } from '../model/types';
import { TRASH_DAYS, type Repository } from '../storage/db';
import { CloudPanel, type CloudStatus } from './CloudPanel';

interface Props {
  repo: Repository;
  currentId: string;
  /** Liste yenilensin diye değişen sayaç (kayıt/eşitleme). */
  version: number;
  cloud: CloudStatus;
  onCloudChanged: () => void;
  onSyncNow: () => void;
  onOpen: (p: Project) => void;
  onNew: (folderId: string) => void;
  /** Bir işlemden önce bekleyen kaydı yazdırır (açık eserin eski hâli işlemin üstüne yazılmasın). */
  beforeChange: () => Promise<void>;
  /** İşlemden sonra açık eser veritabanından yeniden okunur (taşındıysa, çöpe atıldıysa…). */
  afterChange: () => void;
  onClose: () => void;
}

type View = { kind: 'all' } | { kind: 'folder'; id: string } | { kind: 'trash' };

const date = (t: number) =>
  new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' + new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

export function ProjectsSheet(props: Props) {
  const { repo, currentId, version, onOpen, onClose } = props;
  const [folders, setFolders] = useState<Folder[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [view, setView] = useState<View>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Project[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const refresh = () => setTick((x) => x + 1);

  const load = useCallback(async () => {
    const fs = await repo.folders();
    setFolders(fs);
    const all = await repo.listProjects();
    const c: Record<string, number> = {};
    for (const p of all) c[p.folderId] = (c[p.folderId] ?? 0) + 1;
    c.__trash = (await repo.trash()).length;
    setCounts(c);
    if (view.kind === 'trash') setItems(await repo.trash());
    else setItems(await repo.search(query, view.kind === 'folder' ? view.id : undefined));
  }, [repo, view, query]);

  useEffect(() => {
    void load();
  }, [load, version, tick]);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    try {
      await props.beforeChange();
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(`⚠ ${(e as Error).message}`);
    }
    setMenu(null);
    refresh();
    props.afterChange();
  };

  const folderName = (id: string) => folders.find((f) => f.id === id)?.name ?? 'Çalışmalarım';
  const current = view.kind === 'folder' ? folders.find((f) => f.id === view.id) : undefined;

  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Eserler" ref={dialog} tabIndex={-1}>
        <header className="sheet-head">
          <h2>Eserler</h2>
          <button type="button" className="close" onClick={onClose} aria-label="Kapat">
            ✕
          </button>
        </header>

        <input
          className="search"
          type="search"
          placeholder="Ara: ad, besteci, söz…"
          aria-label="Eser ara"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={view.kind === 'trash'}
        />

        <nav className="folders" aria-label="Klasörler">
          <button type="button" aria-pressed={view.kind === 'all'} onClick={() => setView({ kind: 'all' })}>
            Tümü
          </button>
          {folders.map((f) => (
            <button key={f.id} type="button" aria-pressed={view.kind === 'folder' && view.id === f.id} onClick={() => setView({ kind: 'folder', id: f.id })}>
              {f.system ? '' : '📁 '}
              {f.name} <span className="count">{counts[f.id] ?? 0}</span>
            </button>
          ))}
          <button type="button" aria-pressed={view.kind === 'trash'} onClick={() => setView({ kind: 'trash' })}>
            🗑 Çöp kutusu <span className="count">{counts.__trash ?? 0}</span>
          </button>
          {newFolder === null ? (
            <button type="button" className="add" onClick={() => setNewFolder('')}>
              ＋ Klasör
            </button>
          ) : (
            <form
              className="inline"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  const f = await repo.createFolder(newFolder);
                  setNewFolder(null);
                  setView({ kind: 'folder', id: f.id });
                });
              }}
            >
              <input autoFocus aria-label="Yeni klasör adı" placeholder="ör. Düğün Repertuvarı" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} />
              <button type="submit">Ekle</button>
              <button type="button" onClick={() => setNewFolder(null)}>
                Vazgeç
              </button>
            </form>
          )}
        </nav>

        {current && !current.system && (
          <div className="folder-tools">
            {rename === null ? (
              <>
                <button type="button" onClick={() => setRename(current.name)}>
                  Yeniden adlandır
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = counts[current.id] ?? 0;
                    if (!window.confirm(`“${current.name}” klasörü silinsin mi?${c ? ` İçindeki ${c} eser Çalışmalarım'a taşınır, silinmez.` : ''}`)) return;
                    void act(async () => {
                      await repo.deleteFolder(current.id);
                      setView({ kind: 'all' });
                    }, 'Klasör silindi.');
                  }}
                >
                  Klasörü sil
                </button>
              </>
            ) : (
              <form
                className="inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    await repo.renameFolder(current.id, rename);
                    setRename(null);
                  });
                }}
              >
                <input autoFocus aria-label="Klasör adı" value={rename} onChange={(e) => setRename(e.target.value)} />
                <button type="submit">Kaydet</button>
                <button type="button" onClick={() => setRename(null)}>
                  Vazgeç
                </button>
              </form>
            )}
          </div>
        )}

        {view.kind !== 'trash' && (
          <button type="button" className="new-here" onClick={() => props.onNew(view.kind === 'folder' ? view.id : DEFAULT_FOLDER_ID)}>
            ＋ Yeni eser{view.kind === 'folder' ? ` (${folderName(view.id)})` : ''}
          </button>
        )}
        {view.kind === 'trash' && (
          <p className="small muted">Çöpteki eserler {TRASH_DAYS} gün sonra kalıcı silinir. O zamana kadar geri alınabilir.</p>
        )}

        {msg && (
          <p className="small" role="status">
            {msg}
          </p>
        )}

        <ul className="plist" aria-label="Eser listesi">
          {items.length === 0 && <li className="empty">{query ? 'Eşleşen eser yok.' : view.kind === 'trash' ? 'Çöp kutusu boş.' : 'Bu klasörde eser yok.'}</li>}
          {items.map((p) => (
            <li key={p.id} className={p.id === currentId ? 'current' : ''}>
              <button type="button" className="open" disabled={view.kind === 'trash'} onClick={() => onOpen(p)}>
                <strong>{p.title || 'Adsız eser'}</strong>
                <span className="small muted">
                  {[p.composer, view.kind === 'all' || query ? folderName(p.folderId) : '', date(p.deletedAt ?? p.updatedAt)].filter(Boolean).join(' · ')}
                </span>
              </button>
              {view.kind === 'trash' ? (
                <div className="row-acts">
                  <button type="button" onClick={() => act(() => repo.restoreProject(p.id), `“${p.title}” geri alındı.`)}>
                    Geri al
                  </button>
                  <button
                    type="button"
                    onClick={() => window.confirm(`“${p.title}” kalıcı olarak silinsin mi? Bu geri alınamaz.`) && act(() => repo.purgeProject(p.id), 'Kalıcı silindi.')}
                  >
                    Kalıcı sil
                  </button>
                </div>
              ) : (
                <button type="button" className="more" aria-label={`${p.title} işlemleri`} aria-expanded={menu === p.id} onClick={() => setMenu(menu === p.id ? null : p.id)}>
                  ⋯
                </button>
              )}
              {menu === p.id && (
                <div className="row-menu">
                  <label>
                    Taşı:
                    <select
                      aria-label="Klasöre taşı"
                      value={p.folderId}
                      onChange={(e) => {
                        const to = e.target.value; // olay işlenirken oku: beklemeden sonra kutu eski değerine döner
                        void act(() => repo.moveProject(p.id, to), `“${p.title}” taşındı.`);
                      }}
                    >
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" onClick={() => act(() => repo.copyProject(p.id), 'Kopyalandı.')}>
                    Kopyala
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.confirm(`“${p.title || 'Adsız eser'}” çöp kutusuna atılsın mı? ${TRASH_DAYS} gün içinde geri alabilirsiniz.`) &&
                      act(() => repo.deleteProject(p.id), 'Çöp kutusuna atıldı.')
                    }
                  >
                    Sil
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        <details className="cloud-box">
          <summary>Bulut eşitleme</summary>
          <CloudPanel status={props.cloud} onChanged={props.onCloudChanged} onSyncNow={props.onSyncNow} />
        </details>
      </div>
    </div>
  );
}
