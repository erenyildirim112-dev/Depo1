import type { VerovioToolkit } from 'verovio/esm';
import { engrave, type EngraveRequest, type EngraveResult } from './engraver';

type Mode = 'worker' | 'main';

/**
 * Çizimi önce bir Web Worker'da yapar (Verovio ≈7 MB WASM ana iş parçacığını kilitlemesin).
 * Worker açılamazsa (bazı iOS/Safari ve kum havuzlu ortamlarda olabiliyor) çizimi ana iş
 * parçacığında yapar. Hata olursa ayrıntısıyla bildirir.
 */
export class Engraver {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, { req: EngraveRequest; resolve: (r: EngraveResult) => void; reject: (e: Error) => void }>();
  private main: Promise<VerovioToolkit> | null = null;
  mode: Mode = 'worker';
  workerError: string | null = null;

  constructor() {
    try {
      this.worker = new Worker(new URL('./verovio.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev) => {
        const { id, ok, error, svg, ms, init } = ev.data;
        if (init) return this.fallBack(`Worker içinde motor açılamadı: ${error}`);
        const p = this.pending.get(id);
        if (!p) return;
        this.pending.delete(id);
        if (ok) p.resolve({ svg, ms });
        else p.reject(new Error(error));
      };
      this.worker.onerror = (ev) => {
        ev.preventDefault?.();
        this.fallBack(`${ev.message || 'Worker açılamadı'}${ev.filename ? ` (${ev.filename}:${ev.lineno})` : ''}`);
      };
    } catch (e) {
      this.fallBack(String(e));
    }
  }

  private fallBack(reason: string) {
    if (this.mode === 'main') return;
    this.mode = 'main';
    this.workerError = reason;
    this.worker?.terminate();
    this.worker = null;
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const p of waiting) this.renderMain(p.req).then(p.resolve, p.reject);
  }

  private toolkit(): Promise<VerovioToolkit> {
    return (this.main ??= (async () => {
      const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([import('verovio/wasm'), import('verovio/esm')]);
      return new VerovioToolkit(await createVerovioModule());
    })().catch((e) => {
      this.main = null;
      throw new Error(`Nota motoru yüklenemedi: ${e instanceof Error ? e.message : String(e)}${this.workerError ? ` · worker: ${this.workerError}` : ''}`);
    }));
  }

  private async renderMain(req: EngraveRequest): Promise<EngraveResult> {
    return engrave(await this.toolkit(), req);
  }

  render(req: EngraveRequest): Promise<EngraveResult> {
    if (this.mode === 'main' || !this.worker) return this.renderMain(req);
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { req, resolve, reject });
      this.worker!.postMessage({ id, req });
    });
  }
}
