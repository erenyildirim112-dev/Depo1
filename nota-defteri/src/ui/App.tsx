import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [list, setList] = useState<Project[]>([]);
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

  const refreshList = useCallback(async () => {
    if (repo.current) setList(await repo.current.listProjects());
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const r = new Repository(new NotaDB());
        await r.init();
        void requestPersistence();
        repo.current = r;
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
  }, [refreshList]);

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
      const cmd = keyToCommand(e);
      if (cmd) {
        e.preventDefault();
        run(cmd);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, run]);

  const open = async (p: Project) => {
    await saver.current?.flush();
    history.current?.reset(p);
    lastField.current = null;
    setProject(p);
    setEd(initialEditor(p));
    force((x) => x + 1);
    await repo.current?.saveProject(p);
  };

  const newProject = async () => {
    const p = createProject({ title: 'Adsız eser' });
    await open(p);
    void refreshList();
  };

  if (!project || !ed) {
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
        <button type="button" onClick={newProject} aria-label="Yeni" title="Mevcut eseri kaydedip yeni eser açar">
          ＋ <span>Yeni</span>
        </button>
        <label className="pick">
          <span className="sr">Eserler</span>
          <select
            aria-label="Eserler"
            value={project.id}
            onChange={async (e) => {
              const p = await repo.current?.getProject(e.target.value);
              if (p) await open(p);
            }}
          >
            {list.some((x) => x.id === project.id) ? null : <option value={project.id}>{project.title}</option>}
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title || 'Adsız eser'}
              </option>
            ))}
          </select>
        </label>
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
          Anahtar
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
          · {keyName(project.key)} · {METER_OPTIONS.find((o) => o.id === meterId(project.meter))?.label ?? meterId(project.meter)} · ♩={project.tempo}
        </span>
      </div>

      <ScoreView project={project} measuresPerLine={perLine} cursor={ed} onTap={(hit) => run({ type: 'tap', ...hit })} />

      <EditInfo project={project} ed={ed} run={run} />

      <footer className="foot">Nota Defteri · 3. adım önizlemesi · değişiklikler bu cihazda otomatik kaydedilir</footer>

      <Keypad dur={ed.dur} onCommand={run} onUndo={undo} canUndo={!!h?.canUndo} />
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
        {ed.pos.bar + 1}. ölçü · {sel ? 'Seçili: ' : 'İmleç: '}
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
