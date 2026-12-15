import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getEvent, type Pos } from '../model/edit';
import type { Pitch, Project } from '../model/types';
import { engraver } from '../render/engraverClient';
import { headerUnits, projectToMeiLines } from '../render/mei';
import { cursorGeometry, hitTest, type CursorDraw, type Hit } from './geometry';

function scaleFor(width: number): number {
  if (width < 520) return 44;
  if (width < 900) return 50;
  return 58;
}

interface Props {
  project: Project;
  measuresPerLine: number;
  cursor: { active: boolean; pos: Pos; pitch: Pitch; selected: boolean };
  onTap: (hit: Hit) => void;
  /** Çalınmakta olan olayın id'si (vurgulanır). */
  playingId?: string | null;
}

export function ScoreView({ project, measuresPerLine, cursor, onTap, playingId }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<{ svgs: string[]; firsts: number[]; ms: number; project: Project } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [draw, setDraw] = useState<(CursorDraw & { ox: number; oy: number }) | null>(null);
  const lines = useMemo(() => projectToMeiLines(project, measuresPerLine), [project, measuresPerLine]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    const forProject = project;
    engraver()
      .renderLines({
        lines: lines.map((l) => ({ mei: l.mei, need: l.need })),
        width,
        scale: scaleFor(width),
        perLine: measuresPerLine,
        header: headerUnits(forProject),
      })
      .then((r) => {
        if (cancelled) return;
        setState({ svgs: r.svgs, firsts: lines.map((l) => l.first), ms: r.ms, project: forProject });
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, width, retry]);

  const selId = cursor.active && cursor.selected ? getEvent(project, cursor.pos)?.e.id : undefined;

  // İmleci, çizilmiş SVG'ye göre yerleştir (yalnız çizim güncel modele aitse).
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !state || !cursor.active || cursor.selected || state.project !== project) return setDraw(null);
    const g = cursorGeometry(el, project, cursor.pos, cursor.pitch);
    if (!g) return setDraw(null);
    const r = el.getBoundingClientRect();
    setDraw({ ...g, ox: r.left, oy: r.top });
  }, [state, project, cursor.active, cursor.selected, cursor.pos, cursor.pitch]);

  // Çalınan notayı görünür tut.
  useEffect(() => {
    if (!playingId) return;
    const el = host.current?.querySelector(`[id="${CSS.escape(playingId)}"]`);
    el?.closest('.line')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [playingId]);

  const tap = (ev: React.MouseEvent) => {
    const el = host.current;
    if (!el || !state) return;
    const hit = hitTest(el, state.project, ev.clientX, ev.clientY, ev.target as Element);
    if (hit) onTap(hit);
  };

  return (
    <section className="paper" aria-label="Nota">
      <div
        ref={host}
        className={`score${cursor.active ? ' editing' : ''}`}
        data-testid="score"
        data-render-ms={state ? Math.round(state.ms) : undefined}
        onClick={tap}
      >
        {playingId && <style>{`.score [id="${playingId}"]{fill:var(--play)!important;color:var(--play)!important}`}</style>}
        {selId && <style>{`.score [id="${selId}"]{fill:var(--accent)!important;color:var(--accent)!important}`}</style>}
        {error ? (
          <div className="score-msg" role="alert">
            <p>Nota çizilemedi.</p>
            <p className="detail">{error}</p>
            <button type="button" onClick={() => setRetry((x) => x + 1)}>
              Yeniden dene
            </button>
          </div>
        ) : state ? (
          state.svgs.map((svg, i) => (
            <div className="line" key={i}>
              <div dangerouslySetInnerHTML={{ __html: svg }} />
            </div>
          ))
        ) : (
          <p className="score-msg">Nota motoru yükleniyor…</p>
        )}
        {draw && (
          <div className="cursor" aria-hidden="true" data-testid="cursor">
            {draw.ledgers.map((ly) => (
              <span
                key={ly}
                className="ledger"
                style={{ left: draw.x - draw.ox - draw.space * 1.1, top: ly - draw.oy, width: draw.space * 2.2 }}
              />
            ))}
            <span
              className="head"
              style={{
                left: draw.x - draw.ox - draw.space * 0.65,
                top: draw.y - draw.oy - draw.space * 0.5,
                width: draw.space * 1.3,
                height: draw.space,
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
