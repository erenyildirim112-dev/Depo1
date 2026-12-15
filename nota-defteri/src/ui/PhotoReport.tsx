import type { Project } from '../model/types';

interface Props {
  project: Project;
  onGo: (measure: number) => void;
  onDismiss: () => void;
}

/** Fotoğraftan nota sonrası gözden geçirme listesi: süresi tutmayan ölçüler ve şüpheli yerler. */
export function PhotoReport({ project, onGo, onDismiss }: Props) {
  const r = project.photo;
  if (!r || (!r.badBars.length && !r.uncertain.length)) return null;
  return (
    <section className="tune photo-report" aria-label="Gözden geçirilecek yerler">
      {r.badBars.length > 0 && (
        <>
          <strong className="small">Süresi tutmayan ölçüler</strong>
          <ul>
            {r.badBars.map((b) => (
              <li key={`b${b.measure}`}>
                <button type="button" className="link" onClick={() => onGo(b.measure)}>
                  {b.measure}. ölçü
                </button>{' '}
                <span className="small muted">{b.detail}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {r.uncertain.length > 0 && (
        <>
          <strong className="small">Emin olunamayan yerler</strong>
          <ul>
            {r.uncertain.map((u, i) => (
              <li key={`u${i}`}>
                <button type="button" className="link" onClick={() => onGo(u.measure)}>
                  {u.measure}. ölçü
                </button>{' '}
                <span className="small muted">{u.note}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="small muted">
        Fotoğrafla karşılaştırıp düzeltin.{' '}
        <button type="button" className="link" onClick={onDismiss}>
          Listeyi kaldır
        </button>
      </p>
    </section>
  );
}
