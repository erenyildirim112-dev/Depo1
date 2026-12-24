import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createProject } from '../model/factory';
import { History } from '../model/history';
import { METER_OPTIONS, meterId } from '../model/meter';
import { KEY_OPTIONS, keyName } from '../model/pitch';
import { rebar } from '../model/rebar';
import { sampleProject } from '../model/sample';
import type { Clef, Project } from '../model/types';
import { AutoSaver, STATUS_TEXT, type SaveStatus } from '../storage/autosave';
import { NotaDB, Repository, requestPersistence } from '../storage/db';
import { apply, initialEditor, keyToCommand, type Command, type EditorState } from './editor';
import { Keypad } from './Keypad';
import { applyTheme, nextTheme, readTheme, THEME_ICON, THEME_LABEL } from './theme';
import { ScoreView } from './ScoreView';
import { clampPos, getEvent } from '../model/edit';
import { pitchLabel } from '../model/pitch';
import { PARTS, partView, transposeKey, transposeProject } from '../model/transpose';
import { buildTimeline } from '../play/timeline';
import { player } from '../play/player';
import { PlayBar, readPlaySettings, savePlaySettings, type PlaySettings } from './PlayBar';
import { ExportPanel } from './ExportPanel';
import { ProjectsSheet } from './ProjectsSheet';
import { AudioSheet } from './AudioSheet';
import { AudioTune } from './AudioTune';
import { transcribe } from '../audio/transcribe';
import { PhotoSheet } from './PhotoSheet';
import { PhotoReport } from './PhotoReport';
import type { CloudStatus } from './CloudPanel';
import { SyncEngine } from '../sync/engine';
import { readConfig, readSession, SupabaseRemote } from '../sync/supabase';
import { DEFAULT_FOLDER_ID } from '../model/factory';
import { layoutOf, setLayout, staffHasNotes, staffNames, type Layout } from '../model/staves';

const PER_LINE_KEY = 'nota-defteri:satirdaOlcu';

function readPerLine(): number {
  try {
    const n = Number(localStorage.getItem(PER_LINE_KEY));
    return n >= 2 && n <= 8 ? n : 4;
  } catch {
    return 4;
  }
}

export function App() {
  const repo = useRef<Repository | null>(null);
  const saver = useRef<AutoSaver | null>(null);
  const history = useRef<History<Project> | null>(null);
  const lastField = useRef<string | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [audioSheet, setAudioSheet] = useState(false);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cloud, setCloud] = useState<CloudStatus>({ state: 'off' });
  const syncer = useRef<SyncEngine | null>(null);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [perLine, setPerLine] = useState(readPerLine);
  const [fatal, setFatal] = useState<string | null>(null);
  const [, force] = useState(0);
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => applyTheme(theme), [theme]);
  const started = useRef(false);
  const [ed, setEd] = useState<EditorState | null>(null);
  const edRef = useRef<EditorState | null>(null);
  edRef.current = ed;
  const [playing, setPlaying] = useState(false);
  const [loadingSound, setLoadingSound] = useState(false);
  const [playId, setPlayId] = useState<string | null>(null);
  const [playErr, setPlayErr] = useState<string | null>(null);
  const [playSettings, setPlaySettings] = useState<PlaySettings>(readPlaySettings);
  const [partId, setPartId] = useState('konser');
  const part = PARTS.find((x) => x.id === partId) ?? PARTS[0];
  const view = useMemo(() => (project ? partView(project, part) : null), [project, part]);
  const partMode = part.semitones !== 0;
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;
  const playRef = useRef({ playing, settings: playSettings });
  playRef.current = { playing, settings: playSettings };

  const stopPlay = useCallback(() => {
    player().stop();
    setPlaying(false);
    setPlayId(null);
  }, []);

  const togglePlay = useCallback(async () => {
    if (playRef.current.playing) return stopPlay();
    const p = projectRef.current;
    if (!p) return;
    const e = edRef.current;
    const s = playRef.current.settings;
    setPlayErr(null);
    setLoadingSound(true);
    try {
      const tl = buildTimeline(p, { from: e?.active ? e.pos : undefined, countIn: s.countIn });
      setPlaying(true);
      await player().play(tl, {
        tempo: p.tempo,
        instrument: p.instrument,
        metronome: s.metronome,
        chords: s.chords,
        onMark: setPlayId,
        onEnd: () => {
          setPlaying(false);
          setPlayId(null);
        },
      });
    } catch (err) {
      setPlaying(false);
      setPlayErr(`Çalınamadı: ${(err as Error).message}. İnternet bağlantısı ilk çalmada ses dosyaları için gerekir.`);
    } finally {
      setLoadingSound(false);
    }
  }, [stopPlay]);

  const refreshList = useCallback(async () => {
    setListVersion((x) => x + 1);
  }, []);

  /** Bulut eşitlemesini kurar (adres + giriş varsa). */
  const setupSync = useCallback(() => {
    const r = repo.current;
    const cfg = readConfig();
    if (!r || !cfg || !readSession()) {
      syncer.current = null;
      setCloud({ state: 'off' });
      return;
    }
    syncer.current = new SyncEngine(r, new SupabaseRemote(cfg));
  }, []);

  const syncNow = useCallback(async () => {
    const s = syncer.current;
    if (!s) return;
    if (!navigator.onLine) return setCloud({ state: 'error', message: 'İnternet yok' });
    setCloud((c) => ({ ...c, state: 'syncing' }));
    try {
      await saver.current?.flush();
      const rep = await s.sync();
      setCloud({ state: 'ok', at: Date.now(), message: rep.conflicts.length ? `Çakışma: ${rep.conflicts.join(', ')}` : undefined });
      const cur = projectRef.current;
      if (cur && rep.changedIds.includes(cur.id)) {
        const fresh = await repo.current?.getProject(cur.id);
        if (fresh && !fresh.deletedAt && fresh.updatedAt !== cur.updatedAt) {
          history.current?.reset(fresh);
          lastField.current = null;
          setProject(fresh);
          setEd((e) => e && { ...e, pos: clampPos(fresh, e.pos), selected: false, last: null });
        }
      }
      if (rep.pulled || rep.conflicts.length) setListVersion((x) => x + 1);
    } catch (e) {
      setCloud({ state: 'error', message: (e as Error).message });
    }
  }, []);

  const scheduleSync = useCallback(
    (ms = 4000) => {
      if (!syncer.current) return;
      if (syncTimer.current) clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(() => void syncNow(), ms);
    },
    [syncNow],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const r = new Repository(new NotaDB());
        await r.init();
        void requestPersistence();
        repo.current = r;
        r.onChange = () => scheduleSync();
        setupSync();
        void syncNow();
        saver.current = new AutoSaver(
          async (p) => {
            await r.saveProject(p);
            void refreshList();
          },
          (s) => setStatus(s),
        );
        let p = await r.lastProject();
        if (!p) {
          p = sampleProject();
          await r.saveProject(p);
        }
        history.current = new History(p);
        setProject(p);
        setEd(initialEditor(p));
        void refreshList();
      } catch (e) {
        setFatal(`Kayıt alanı açılamadı: ${String(e)}. Gizli sekmede olabilirsiniz; değişiklikler kaydedilmez.`);
        const p = sampleProject();
        history.current = new History(p);
        setProject(p);
        setEd(initialEditor(p));
      }
    })();
  }, [refreshList, setupSync, syncNow, scheduleSync]);

  useEffect(() => {
    const onOnline = () => scheduleSync(500);
    const onVisible = () => document.visibilityState === 'visible' && scheduleSync(500);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [scheduleSync]);

  useEffect(() => {
    const flush = () => void saver.current?.flush();
    const onVis = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  /** Değişikliği uygular, geçmişe ekler ve otomatik kaydı başlatır. Aynı alana art arda yazma tek adım sayılır. */
  const change = useCallback((fn: (p: Project) => Project, field: string | null = null) => {
    const h = history.current;
    if (!h) return;
    const next = { ...fn(h.present), updatedAt: Date.now() };
    if (field && field === lastField.current) h.replace(next);
    else h.push(next);
    lastField.current = field;
    setProject(next);
    saver.current?.schedule(next);
  }, []);

  const undo = useCallback(() => {
    const h = history.current;
    if (!h?.canUndo) return;
    lastField.current = null;
    const p = { ...h.undo() };
    setProject(p);
    setEd((e) => e && { ...e, pos: clampPos(p, e.pos), selected: false, last: null });
    saver.current?.schedule(p);
  }, []);

  const redo = useCallback(() => {
    const h = history.current;
    if (!h?.canRedo) return;
    lastField.current = null;
    const p = { ...h.redo() };
    setProject(p);
    setEd((e) => e && { ...e, pos: clampPos(p, e.pos), selected: false, last: null });
    saver.current?.schedule(p);
  }, []);

  const run = useCallback(
    (cmd: Command) => {
      const h = history.current;
      const cur = edRef.current;
      if (!h || !cur) return;
      const r = apply(h.present, cur, cmd);
      if (r.project !== h.present) change(() => r.project, cmd.type === 'text' ? `text:${cmd.field}` : null);
      setEd(r.ed);
    },
    [change],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.key === ' ' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        void togglePlay();
        return;
      }
      if (e.key === 'Escape' && playRef.current.playing) stopPlay();
      const cmd = keyToCommand(e);
      if (cmd) {
        e.preventDefault();
        run(cmd);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, run, togglePlay, stopPlay]);

  const open = async (p: Project) => {
    stopPlay();
    await saver.current?.flush();
    history.current?.reset(p);
    lastField.current = null;
    setProject(p);
    setEd(initialEditor(p));
    force((x) => x + 1);
    await repo.current?.saveProject(p);
  };

  const newProject = async (folderId = DEFAULT_FOLDER_ID) => {
    const p = createProject({ title: 'Adsız eser', folderId });
    await open(p);
    void refreshList();
  };

  /** Klasör/çöp işleminden sonra açık eseri veritabanından yeniden okur. */
  const reloadCurrent = async () => {
    const cur = projectRef.current;
    const r = repo.current;
    if (!cur || !r) return;
    const fresh = await r.getProject(cur.id);
    if (!fresh || fresh.deletedAt) {
      // Açık eser çöpe atıldı: en son eseri ya da yeni bir eser aç.
      const next = await r.lastProject();
      if (next) await open(next);
      else await newProject();
    } else if (fresh.updatedAt !== cur.updatedAt) {
      history.current?.replace(fresh);
      setProject(fresh);
    }
  };

  const importProject = async (p: Project) => {
    await open(p);
    void refreshList();
  };

  if (!project || !ed || !view) {
    return (
      <main className="boot">
        <p>Nota Defteri açılıyor…</p>
      </main>
    );
  }

  const h = history.current;
  return (
    <div className="app">
      <header className="bar">
        <div className="brand" aria-hidden="true">𝄞</div>
        <input
          className="title"
          aria-label="Eser adı"
          value={project.title}
          onChange={(e) => change((p) => ({ ...p, title: e.target.value }), 'title')}
        />
        <button type="button" className="theme" aria-label={THEME_LABEL[theme]} title={THEME_LABEL[theme]} onClick={() => setTheme(nextTheme)}>
          {THEME_ICON[theme]}
        </button>
        <span className={`status status-${status}`} role="status" aria-live="polite" data-testid="save-status">
          {STATUS_TEXT[status]}
        </span>
      </header>

      {fatal && (
        <p className="warn" role="alert">
          {fatal}
        </p>
      )}

      <nav className="tools" aria-label="Araçlar">
        <button type="button" onClick={undo} disabled={!h?.canUndo} aria-label="Geri al" title="Geri al (⌘Z)">
          ↶ <span>Geri al</span>
        </button>
        <button type="button" onClick={redo} disabled={!h?.canRedo} aria-label="Yinele" title="Yinele (⇧⌘Z)">
          ↷ <span>Yinele</span>
        </button>
        <button type="button" onClick={() => void newProject()} aria-label="Yeni" title="Mevcut eseri kaydedip yeni eser açar">
          ＋ <span>Yeni</span>
        </button>
        <button type="button" onClick={() => setAudioSheet(true)} aria-label="Sesten nota" title="Kayıttan ya da ses dosyasından nota yaz">
          🎤 <span>Sesten</span>
        </button>
        <button type="button" onClick={() => setPhotoSheet(true)} aria-label="Fotoğraftan nota" title="Nota sayfası fotoğrafından nota yaz">
          📷 <span>Fotoğraftan</span>
        </button>
        <button type="button" className="pick" onClick={() => setSheet(true)} aria-label="Eserler ve klasörler" aria-haspopup="dialog">
          📁 <span>Eserler</span>
        </button>
      </nav>

      <details className="props-box">
        <summary>Eser ayarları</summary>
      <section className="props" aria-label="Eser bilgileri">
        <label>
          Besteci / söz
          <input value={project.composer} onChange={(e) => change((p) => ({ ...p, composer: e.target.value }), 'composer')} />
        </label>
        <label>
          Ton
          <select
            value={`${project.key.fifths}:${project.key.mode}`}
            onChange={(e) => {
              const [f, m] = e.target.value.split(':');
              change((p) => ({ ...p, key: { fifths: Number(f), mode: m as 'major' | 'minor' } }));
            }}
          >
            {KEY_OPTIONS.map((k) => (
              <option key={`${k.key.fifths}:${k.key.mode}`} value={`${k.key.fifths}:${k.key.mode}`}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Usul
          <select
            value={meterId(project.meter)}
            onChange={(e) => {
              const m = METER_OPTIONS.find((o) => o.id === e.target.value);
              if (m) change((p) => rebar(p, m.meter));
            }}
          >
            {METER_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Düzen
          <select
            value={layoutOf(project)}
            onChange={(e) => {
              const to = e.target.value as Layout;
              if (to === 'single' && staffHasNotes(project, 1) && !confirm('Sol el portesindeki notalar silinecek. Devam edilsin mi? (Geri al ile geri getirilebilir.)')) return;
              change((p) => setLayout(p, to));
              setEd((x) => x && { ...x, pos: { bar: x.pos.bar, tick: 0 }, selected: false, last: null });
            }}
          >
            <option value="single">Tek porte (ezgi)</option>
            <option value="piano">Piyano (iki porte)</option>
          </select>
        </label>
        <label>
          Nota sistemi
          <select
            value={project.system ?? 'bati'}
            onChange={(e) =>
              change((p) => {
                const r = { ...p };
                if (e.target.value === 'aeu') r.system = 'aeu';
                else delete r.system;
                return r;
              })
            }
          >
            <option value="bati">Batı (♯ ♭)</option>
            <option value="aeu">Türk müziği (AEU koma)</option>
          </select>
        </label>
        <label>
          {project.staves.length > 1 ? 'Anahtar (sağ el)' : 'Anahtar'}
          <select
            value={project.staves[0].clef}
            onChange={(e) =>
              change((p) => ({ ...p, staves: p.staves.map((s, i) => (i === 0 ? { ...s, clef: e.target.value as Clef } : s)) }))
            }
          >
            <option value="G">Sol anahtarı</option>
            <option value="F">Fa anahtarı</option>
          </select>
        </label>
        <label>
          Tempo (♩=)
          <input
            type="number"
            inputMode="numeric"
            min={20}
            max={300}
            value={project.tempo}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v >= 20 && v <= 300) change((p) => ({ ...p, tempo: v }), 'tempo');
            }}
          />
        </label>
        <div className="transpose" role="group" aria-label="Transpoze">
          <span>Transpoze (yarım ton)</span>
          <button type="button" aria-label="Yarım ton aşağı" onClick={() => change((p) => transposeProject(p, -1))}>
            −½
          </button>
          <button type="button" aria-label="Yarım ton yukarı" onClick={() => change((p) => transposeProject(p, 1))}>
            +½
          </button>
          <small className="muted">
            ↑ {keyName(transposeKey(project.key, 1))} · ↓ {keyName(transposeKey(project.key, -1))}
          </small>
        </div>
        <label>
          Parti
          <select value={partId} onChange={(e) => setPartId(e.target.value)}>
            {PARTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Satırda ölçü
          <select
            value={perLine}
            onChange={(e) => {
              const n = Number(e.target.value);
              setPerLine(n);
              try {
                localStorage.setItem(PER_LINE_KEY, String(n));
              } catch {
                /* ayar yalnız bu oturumda kalır */
              }
            }}
          >
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </section>
      </details>

      <div className="meta-line">
        <strong>{project.title || 'Adsız eser'}</strong>
        {project.composer && <span> · {project.composer}</span>}
        <span className="muted">
          {' '}
          · {keyName(view.key)} · {METER_OPTIONS.find((o) => o.id === meterId(project.meter))?.label ?? meterId(project.meter)} · ♩={project.tempo}
        </span>
      </div>

      <PlayBar
        playing={playing}
        loading={loadingSound}
        instrument={project.instrument}
        settings={playSettings}
        fromHere={ed.active && !partMode}
        error={playErr}
        onToggle={() => void togglePlay()}
        onInstrument={(id) => change((p) => ({ ...p, instrument: id }))}
        onSettings={(st) => {
          setPlaySettings(st);
          savePlaySettings(st);
        }}
      />

      {notice && (
        <p className="notice" role="status">
          {notice}{' '}
          <button type="button" className="link" onClick={() => setNotice(null)} aria-label="Bildirimi kapat">
            ✕
          </button>
        </p>
      )}

      {!partMode && project.audio && (
        <AudioTune
          project={project}
          onChange={(st) => {
            change((p) => (p.audio ? transcribe({ ...p.audio, settings: st }, p).project : p));
            setEd((e) => e && { ...e, active: false, selected: false, last: null });
          }}
          onDismiss={() =>
            change((p) => {
              const r = { ...p };
              delete r.audio;
              return r;
            })
          }
        />
      )}

      {!partMode && project.photo && (
        <PhotoReport
          project={project}
          onGo={(m) => {
            const bar = Math.max(0, Math.min(project.measures.length - 1, m - 1));
            setEd((e) => e && { ...e, active: true, selected: true, pos: { bar, tick: 0 }, last: null });
            document.querySelectorAll('.score .measure:not([id^="pad-"])')[bar]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }}
          onDismiss={() =>
            change((p) => {
              const r = { ...p };
              delete r.photo;
              return r;
            })
          }
        />
      )}

      {partMode && (
        <p className="part-note" role="note">
          <strong>{part.name}</strong> partisi gösteriliyor (yazılı perde). Düzenlemek için Eser ayarları → Parti → Konser.
        </p>
      )}

      <ScoreView
        project={view}
        measuresPerLine={perLine}
        cursor={partMode ? { ...ed, active: false } : ed}
        onTap={(hit) => !partMode && run({ type: 'tap', ...hit })}
        playingId={playId}
      />

      {!partMode && <EditInfo project={project} ed={ed} run={run} />}

      <ExportPanel view={view} partName={partMode ? part.name.split(' ')[0] : ''} perLine={perLine} onImport={(p) => void importProject(p)} />

      <footer className="foot">
        Nota Defteri · ses iyileştirmesi önizlemesi · değişiklikler bu cihazda otomatik kaydedilir
        <br />
        Çalgı sesleri: FluidR3_GM (Frank Wen), CC BY 3.0
      </footer>

      {photoSheet && (
        <PhotoSheet
          onClose={() => setPhotoSheet(false)}
          onDone={async (p, note) => {
            setPhotoSheet(false);
            await repo.current?.saveProject(p);
            await open(p);
            void refreshList();
            setNotice(`Fotoğraftan nota hazır: ${note}. Fotoğrafla karşılaştırıp gözden geçirin.`);
          }}
        />
      )}

      {audioSheet && (
        <AudioSheet
          onClose={() => setAudioSheet(false)}
          onDone={async (p, note) => {
            setAudioSheet(false);
            await repo.current?.saveProject(p);
            await open(p);
            void refreshList();
            setNotice(`Sesten nota hazır: ${note}. Tempo ya da ölçü başı yanlışsa aşağıdaki ayarlarla düzeltin.`);
          }}
        />
      )}

      {sheet && repo.current && (
        <ProjectsSheet
          repo={repo.current}
          currentId={project.id}
          version={listVersion}
          cloud={cloud}
          onCloudChanged={() => {
            setupSync();
            void syncNow();
          }}
          onSyncNow={() => void syncNow()}
          onOpen={async (p) => {
            setSheet(false);
            if (p.id !== project.id) await open(p);
          }}
          onNew={async (folderId) => {
            setSheet(false);
            await newProject(folderId);
          }}
          beforeChange={async () => {
            await saver.current?.flush();
          }}
          afterChange={() => void reloadCurrent()}
          onClose={() => setSheet(false)}
        />
      )}

      {!partMode && (
        <Keypad
          dur={ed.dur}
          onCommand={run}
          onUndo={undo}
          canUndo={!!h?.canUndo}
          tuplet={!!ed.tuplet}
          aeu={project.system === 'aeu'}
          staves={staffNames(project)}
          staff={ed.pos.staff ?? 0}
        />
      )}
    </div>
  );
}

function EditInfo({ project, ed, run }: { project: Project; ed: EditorState; run: (c: Command) => void }) {
  const hit = ed.active ? getEvent(project, ed.pos) : null;
  const sel = ed.selected && hit ? hit.e : null;
  if (!ed.active) {
    return <p className="hint">Yazmak için porteye dokunun: dokunduğunuz yükseklik perdeyi belirler. Notaya dokunursanız seçilir.</p>;
  }
  return (
    <div className="edit-info" data-testid="edit-info">
      <span className="where">
        {project.staves.length > 1 && <>{staffNames(project)[ed.pos.staff ?? 0]} · </>}
        {ed.pos.bar + 1}. ölçü{ed.tuplet ? ' · Triole' : ''} · {sel ? 'Seçili: ' : 'İmleç: '}
        <strong>{sel && sel.kind === 'note' ? sel.pitches.map((x) => pitchLabel(x)).join(' + ') : pitchLabel(ed.pitch)}</strong>
      </span>
      {sel && (
        <>
          <label>
            Akor
            <input
              key={`c-${sel.id}`}
              defaultValue={sel.chord ?? ''}
              placeholder="Am, D7…"
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(e) => run({ type: 'text', field: 'chord', value: e.target.value })}
            />
          </label>
          {sel.kind === 'note' && (
            <label>
              Söz
              <input
                key={`l-${sel.id}`}
                defaultValue={sel.lyric ?? ''}
                placeholder="hece-"
                onChange={(e) => run({ type: 'text', field: 'lyric', value: e.target.value })}
              />
            </label>
          )}
        </>
      )}
    </div>
  );
}
