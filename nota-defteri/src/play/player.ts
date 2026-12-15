import { instrumentById, pickSample, samplesOf, type Instrument } from './instruments';
import { ticksToSec, type Timeline } from './timeline';

export interface PlayOptions {
  tempo: number;
  instrument: string;
  metronome: boolean;
  chords: boolean;
  /** Çalınan olay değişince (id) ya da bitince (null). */
  onMark?: (id: string | null) => void;
  onEnd?: () => void;
}

type Buffers = Map<number, AudioBuffer>;

/**
 * Web Audio ile çalar. iOS: ses bağlamı yalnız dokunuşla açılır — `play()` bir dokunuşun içinden çağrılmalı.
 * Sessiz anahtar Web Audio'yu susturabilir: `navigator.audioSession.type = 'playback'` (Safari 16.4+) bunu aşar.
 */
export class Player {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, Promise<Buffers>>();
  private nodes: AudioScheduledSourceNode[] = [];
  private raf = 0;
  private master: GainNode | null = null;
  playing = false;

  private context(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /** Dokunuşla çağrılır: bağlamı açar, iOS'ta sessiz anahtarı aşmayı dener. */
  async unlock(): Promise<void> {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      /* desteklenmiyor */
    }
    const ctx = this.context();
    if (ctx.state !== 'running') await ctx.resume();
    // Bazı iOS sürümleri ilk sesi ancak gerçek bir kaynak başlatılınca açar.
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start();
  }

  load(id: string): Promise<Buffers> {
    let p = this.buffers.get(id);
    if (!p) {
      const ins = instrumentById(id);
      p = this.fetchAll(ins);
      this.buffers.set(id, p);
      p.catch(() => this.buffers.delete(id));
    }
    return p;
  }

  private async fetchAll(ins: Instrument): Promise<Buffers> {
    const ctx = this.context();
    const base = new URL(`./sesler/${ins.dir}/`, document.baseURI);
    const out: Buffers = new Map();
    await Promise.all(
      samplesOf(ins).map(async ({ midi, file }) => {
        const res = await fetch(new URL(file, base));
        if (!res.ok) throw new Error(`Ses dosyası alınamadı: ${ins.dir}/${file}`);
        const data = await res.arrayBuffer();
        out.set(midi, await new Promise<AudioBuffer>((ok, err) => ctx.decodeAudioData(data, ok, err)));
      }),
    );
    return out;
  }

  private voice(buffers: Buffers, ins: Instrument, midiNote: number, when: number, dur: number, vel: number) {
    const ctx = this.ctx!;
    const { midi, rate } = pickSample([...buffers.keys()], midiNote);
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(midi)!;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const end = when + Math.max(0.05, dur);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vel, when + 0.008);
    if (ins.sustained) g.gain.setValueAtTime(vel, end);
    else g.gain.setTargetAtTime(vel * 0.6, when + 0.05, Math.max(0.2, dur));
    g.gain.setTargetAtTime(0, end, ins.release / 3);
    src.connect(g).connect(this.master!);
    src.start(when);
    src.stop(end + ins.release * 2);
    this.nodes.push(src);
  }

  private click(when: number, strong: boolean) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = strong ? 1500 : 1000;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.3, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    o.connect(g).connect(this.master!);
    o.start(when);
    o.stop(when + 0.06);
    this.nodes.push(o);
  }

  async play(tl: Timeline, opts: PlayOptions): Promise<void> {
    this.stop();
    await this.unlock();
    const ins = instrumentById(opts.instrument);
    const [buffers, chordBuffers] = await Promise.all([this.load(ins.id), opts.chords && tl.chords.length ? this.load('piyano') : null]);
    const ctx = this.ctx!;
    const sec = (t: number) => ticksToSec(t, opts.tempo);
    const t0 = ctx.currentTime + 0.12 + sec(tl.countInLen);
    for (const b of tl.countIn) this.click(t0 - sec(tl.countInLen) + sec(b.at), b.strong);
    for (const n of tl.notes) for (const m of n.midi) this.voice(buffers, ins, m, t0 + sec(n.at), sec(n.len) * 0.97, n.velocity);
    if (chordBuffers) {
      const piano = instrumentById('piyano');
      for (const c of tl.chords) for (const m of c.midi) this.voice(chordBuffers, piano, m, t0 + sec(c.at), sec(c.len), c.velocity * 0.6);
    }
    if (opts.metronome) for (const b of tl.beats) this.click(t0 + sec(b.at), b.strong);
    this.playing = true;
    let idx = -1;
    const endAt = t0 + sec(tl.total);
    const tick = () => {
      if (!this.playing) return;
      const now = ctx.currentTime;
      while (idx + 1 < tl.marks.length && t0 + sec(tl.marks[idx + 1].at) <= now) {
        idx++;
        opts.onMark?.(tl.marks[idx].id);
      }
      if (now >= endAt + 0.1) {
        this.stop();
        opts.onEnd?.();
        return;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        /* zaten durmuş */
      }
    }
    this.nodes = [];
  }
}

let shared: Player | null = null;
export const player = () => (shared ??= new Player());
