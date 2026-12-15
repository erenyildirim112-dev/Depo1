import type { RawNote } from './notes';
import { ANALYSIS_RATE, resample } from './pitch';

/** Kayıt/dosya üst sınırı (tarif: 2–5 dk). */
export const MAX_SECONDS = 300;

type AC = typeof AudioContext;
const audioCtor = (): AC => window.AudioContext ?? (window as unknown as { webkitAudioContext: AC }).webkitAudioContext;

/** Ses ya da video dosyasını (m4a, mp3, wav, mov, mp4…) 16 kHz mono örneklere çevirir. */
export async function decodeToMono(data: ArrayBuffer): Promise<{ samples: Float32Array; duration: number; truncated: boolean }> {
  const ctx = new (audioCtor())();
  try {
    const buf = await new Promise<AudioBuffer>((ok, err) =>
      ctx.decodeAudioData(data, ok, (e) => err(new Error(`Ses çözülemedi${e ? `: ${e.message ?? e}` : ''}. Dosya biçimi desteklenmiyor olabilir.`))),
    );
    const len = Math.min(buf.length, Math.floor(MAX_SECONDS * buf.sampleRate));
    const mono = new Float32Array(len);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < len; i++) mono[i] += ch[i] / buf.numberOfChannels;
    }
    return { samples: resample(mono, buf.sampleRate, ANALYSIS_RATE), duration: len / buf.sampleRate, truncated: len < buf.length };
  } finally {
    void ctx.close?.();
  }
}

/** Mikrofon kaydı (MediaRecorder). iPhone'da audio/mp4 üretir. Düzey göstergesi için `level()` (0–1). */
export class MicRecorder {
  private stream: MediaStream | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf = new Float32Array(2048);
  startedAt = 0;

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Bu tarayıcı mikrofon kaydını desteklemiyor.');
    try {
      // Şarkı sesi için işleme kapalı: gürültü bastırma ve otomatik kazanç perdeyi/dinamiği bozar.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      const name = (e as Error).name;
      throw new Error(
        name === 'NotAllowedError' ? 'Mikrofon izni verilmedi. Ayarlar → Safari → Mikrofon (ya da adres çubuğundaki aA menüsü) üzerinden izin verin.' : `Mikrofon açılamadı: ${(e as Error).message}`,
      );
    }
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t));
    this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
    this.startedAt = performance.now();
    this.ctx = new (audioCtor())();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    src.connect(this.analyser);
  }

  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let m = 0;
    for (const v of this.buf) m = Math.max(m, Math.abs(v));
    return Math.min(1, m);
  }

  elapsed(): number {
    return this.startedAt ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  async stop(): Promise<Blob> {
    const rec = this.rec;
    if (!rec) throw new Error('Kayıt yok');
    const done = new Promise<void>((ok) => (rec.onstop = () => ok()));
    if (rec.state !== 'inactive') rec.stop();
    await done;
    this.release();
    return new Blob(this.chunks, { type: rec.mimeType || 'audio/mp4' });
  }

  release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close?.();
    this.stream = null;
    this.ctx = null;
    this.analyser = null;
    this.startedAt = 0;
  }
}

/** Çözümlemeyi işçide yapar; işçi açılamazsa ana iş parçacığında. */
export async function analyzeInWorker(samples: Float32Array, onProgress: (p: number) => void): Promise<RawNote[]> {
  try {
    const w = new Worker(new URL('./audio.worker.ts', import.meta.url), { type: 'module' });
    return await new Promise<RawNote[]>((ok, err) => {
      w.onmessage = (e) => {
        if (e.data.kind === 'progress') onProgress(e.data.p);
        else if (e.data.kind === 'done') ok(e.data.notes);
        else err(new Error(e.data.message));
      };
      w.onerror = (e) => err(new Error(e.message || 'işçi hatası'));
      const copy = samples.slice(); // kopya gönderilir: işçi çökerse ana iş parçacığında yeniden denenebilir
      w.postMessage({ samples: copy, sr: ANALYSIS_RATE }, [copy.buffer]);
    }).finally(() => w.terminate());
  } catch {
    const { analyze } = await import('./transcribe');
    return analyze(samples, ANALYSIS_RATE, onProgress);
  }
}
