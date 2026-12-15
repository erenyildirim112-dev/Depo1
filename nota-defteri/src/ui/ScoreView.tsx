import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../model/types';
import { Engraver } from '../render/engraverClient';
import { projectToMei } from '../render/mei';

let shared: Engraver | null = null;
const engraver = () => (shared ??= new Engraver());

function scaleFor(width: number): number {
  if (width < 520) return 40;
  if (width < 900) return 48;
  return 56;
}

export function ScoreView({ project, measuresPerLine }: { project: Project; measuresPerLine: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<{ svg: string; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mei = useMemo(() => projectToMei(project, { measuresPerLine }), [project, measuresPerLine]);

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
    engraver()
      .render({ mei, width, scale: scaleFor(width) })
      .then((r) => {
        if (cancelled) return;
        setState(r);
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [mei, width]);

  return (
    <section className="paper" aria-label="Nota">
      <div ref={host} className="score" data-testid="score" data-render-ms={state ? Math.round(state.ms) : undefined}>
        {error ? (
          <p className="score-msg" role="alert">Nota çizilemedi: {error}</p>
        ) : state ? (
          <div dangerouslySetInnerHTML={{ __html: state.svg }} />
        ) : (
          <p className="score-msg">Nota motoru yükleniyor…</p>
        )}
      </div>
    </section>
  );
}
