import { useEffect, useRef, useState } from 'react';
import { analyzeInWorker, decodeToMono, MAX_SECONDS, MicRecorder } from '../audio/input';
import { DEFAULT_AUDIO_SETTINGS, transcribe, type AudioSettings, type OctaveMode } from '../audio/transcribe';
import { METER_OPTIONS, meterId } from '../model/meter';
import type { Project } from '../model/types';

interface Props {
  onDone: (p: Project, note: string) => void;
  onClose: () => void;
}

const SETTINGS_KEY = 'nota-defteri:sestenAyar';

function readSettings(): AudioSettings {
  try {
    return { ...DEFAULT_AUDIO_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'), tempoFactor: 1, downbeatShift: 0, key: null };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export const OCTAVE_LABEL: Record<OctaveMode, string> = {
  auto: 'Otomatik',
  heard: 'Duyulduğu gibi',
  up: '+1 oktav (erkek vokal)',
  down: '−1 oktav',
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function AudioSheet({ onDone, onClose }: Props) {
  const [settings, setSettings] = useState<AudioSettings>(readSettings);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'working'>('idle');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [time, setTime] = useState(0);
  const rec = useRef<MicRecorder | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ bpm: settings.bpm, meter: settings.meter, minNote: settings.minNote, octave: settings.octave }));
    } catch {
      /* yalnız bu oturum */
    }
  }, [settings]);

  // Kayıt sırasında düzey ve süre
  useEffect(() => {
    if (phase !== 'recording') return;
    let raf = 0;
    const tick = () => {
      const r = rec.current;
      if (!r) return;
      setLevel(r.level());
      const t = r.elapsed();
      setTime(t);
      if (t >= MAX_SECONDS) void stopRecording();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => rec.current?.release(), []);

  const process = async (data: ArrayBuffer, name: string) => {
    setPhase('working');
    setError(null);
    try {
      setStage('Ses çözülüyor…');
      setProgress(0.05);
      const { samples, duration, truncated } = await decodeToMono(data);
      if (duration < 1) throw new Error('Kayıt çok kısa.');
      setStage('Perdeler izleniyor…');
      const notes = await analyzeInWorker(samples, (p) => setProgress(0.1 + p * 0.8));
      if (notes.length < 2) throw new Error('Kayıtta nota bulunamadı. Daha yakından ve gürültüsüz bir ortamda deneyin.');
      setStage('Nota yazılıyor…');
      setProgress(0.95);
      const { project, info } = transcribe({ name, duration, notes, settings });
      const parts = [`${info.noteCount} nota`, `♩=${info.bpm}`];
      if (info.shift) parts.push(info.shift > 0 ? 'bir oktav yukarı yazıldı' : 'bir oktav aşağı yazıldı');
      if (truncated) parts.push(`ilk ${MAX_SECONDS / 60} dakika alındı`);
      onDone(project, parts.join(' · '));
    } catch (e) {
      setError((e as Error).message);
      setPhase('idle');
    }
  };

  const startRecording = async () => {
    setError(null);
    const r = new MicRecorder();
    try {
      await r.start();
      rec.current = r;
      setTime(0);
      setPhase('recording');
    } catch (e) {
      r.release();
      setError((e as Error).message);
    }
  };

  async function stopRecording() {
    const r = rec.current;
    rec.current = null;
    if (!r) return;
    try {
      const blob = await r.stop();
      const when = new Date().toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      await process(await blob.arrayBuffer(), `Ses kaydı ${when}`);
    } catch (e) {
      setError((e as Error).message);
      setPhase('idle');
    }
  }

  const set = (patch: Partial<AudioSettings>) => setSettings((s) => ({ ...s, ...patch }));

  return (
    <div className="sheet-back" onClick={(e) => e.target === e.currentTarget && phase === 'idle' && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Sesten nota">
        <header className="sheet-head">
          <h2>Sesten nota</h2>
          <button type="button" className="close" onClick={onClose} aria-label="Kapat" disabled={phase !== 'idle'}>
            ✕
          </button>
        </header>

        {phase === 'idle' && (
          <>
            <p className="small muted">
              Ezgi (şarkı, ıslık, tek çalgı) notaya çevrilir; eşlikli kayıtlarda ve şarkı dosyalarında da en baskın ezgi izlenir. En iyi sonuç için telefonu ağzınızdan bir karış uzakta tutun. En fazla{' '}
              {MAX_SECONDS / 60} dakika.
            </p>
            <div className="audio-src">
              <button type="button" className="rec" onClick={() => void startRecording()}>
                ● Kaydı başlat
              </button>
              <button type="button" onClick={() => fileRef.current?.click()}>
                📂 Dosya seç
              </button>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.mov,.mp4"
                data-testid="audio-file"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) await process(await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, ''));
                }}
              />
            </div>
            <div className="props audio-opts">
              <label>
                Tempo
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Otomatik"
                  min={30}
                  max={240}
                  value={settings.bpm ?? ''}
                  onChange={(e) => set({ bpm: e.target.value ? Math.max(30, Math.min(240, Number(e.target.value))) : null })}
                />
              </label>
              <label>
                Usul
                <select value={meterId(settings.meter)} onChange={(e) => set({ meter: METER_OPTIONS.find((o) => o.id === e.target.value)!.meter })}>
                  {METER_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                En kısa nota
                <select value={settings.minNote} onChange={(e) => set({ minNote: Number(e.target.value) as 8 | 16 })}>
                  <option value={16}>On altılık</option>
                  <option value={8}>Sekizlik</option>
                </select>
              </label>
              <label>
                Yazım oktavı
                <select value={settings.octave} onChange={(e) => set({ octave: e.target.value as OctaveMode })}>
                  {(Object.keys(OCTAVE_LABEL) as OctaveMode[]).map((k) => (
                    <option key={k} value={k}>
                      {OCTAVE_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}

        {phase === 'recording' && (
          <div className="recording" role="status">
            <div className="rec-time">● {mmss(time)}</div>
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${Math.round(Math.sqrt(level) * 100)}%` }} />
            </div>
            <p className="small muted">Kaydediliyor… Bitirince nota yazılır. ({mmss(MAX_SECONDS - time)} kaldı)</p>
            <button type="button" className="rec on" onClick={() => void stopRecording()}>
              ■ Bitir ve nota yaz
            </button>
          </div>
        )}

        {phase === 'working' && (
          <div className="working" role="status" aria-live="polite">
            <p>{stage}</p>
            <progress max={1} value={progress} />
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
