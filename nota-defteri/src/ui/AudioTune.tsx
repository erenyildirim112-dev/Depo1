import type { AudioSettings, OctaveMode } from '../audio/transcribe';
import { KEY_OPTIONS, keyName } from '../model/pitch';
import type { Project } from '../model/types';
import { OCTAVE_LABEL } from './AudioSheet';

interface Props {
  project: Project;
  onChange: (s: AudioSettings) => void;
  onDismiss: () => void;
}

/** Sesten nota sonucunu yeniden ayarlama şeridi (kaydı yeniden çözümlemeden). */
export function AudioTune({ project, onChange, onDismiss }: Props) {
  const a = project.audio;
  if (!a) return null;
  const s = a.settings;
  const set = (patch: Partial<AudioSettings>) => onChange({ ...s, ...patch });
  return (
    <section className="tune" aria-label="Sesten nota ayarı">
      <div className="tune-row">
        <span className="tune-label">Tempo ♩={project.tempo}</span>
        <button type="button" onClick={() => set({ tempoFactor: s.tempoFactor / 2 })} aria-label="Tempo yarıya">
          ½
        </button>
        <button type="button" onClick={() => set({ tempoFactor: s.tempoFactor * 2 })} aria-label="Tempo iki katı">
          ×2
        </button>
        <span className="tune-label">Ölçü başı</span>
        <button type="button" onClick={() => set({ downbeatShift: s.downbeatShift - 1 })} aria-label="Ölçü başı bir vuruş geri">
          ◀
        </button>
        <button type="button" onClick={() => set({ downbeatShift: s.downbeatShift + 1 })} aria-label="Ölçü başı bir vuruş ileri">
          ▶
        </button>
      </div>
      <div className="tune-row">
        <select aria-label="En kısa nota" value={s.minNote} onChange={(e) => set({ minNote: Number(e.target.value) as 8 | 16 })}>
          <option value={16}>En kısa: 16'lık</option>
          <option value={8}>En kısa: 8'lik</option>
        </select>
        <select aria-label="Yazım oktavı" value={s.octave} onChange={(e) => set({ octave: e.target.value as OctaveMode })}>
          {(Object.keys(OCTAVE_LABEL) as OctaveMode[]).map((k) => (
            <option key={k} value={k}>
              {OCTAVE_LABEL[k]}
            </option>
          ))}
        </select>
        <select
          aria-label="Ton"
          value={s.key ? `${s.key.fifths}:${s.key.mode}` : 'auto'}
          onChange={(e) => {
            if (e.target.value === 'auto') return set({ key: null });
            const [f, m] = e.target.value.split(':');
            set({ key: { fifths: Number(f), mode: m as 'major' | 'minor' } });
          }}
        >
          <option value="auto">Ton: otomatik ({keyName(project.key)})</option>
          {KEY_OPTIONS.map((k) => (
            <option key={`${k.key.fifths}:${k.key.mode}`} value={`${k.key.fifths}:${k.key.mode}`}>
              {k.name}
            </option>
          ))}
        </select>
      </div>
      <p className="small muted">
        Ayar değişince nota kayıttan yeniden yazılır; elle yaptığınız düzeltmeler gider (Geri al ile dönebilirsiniz).{' '}
        <button type="button" className="link" onClick={onDismiss}>
          Bu şeridi kaldır
        </button>
      </p>
    </section>
  );
}
