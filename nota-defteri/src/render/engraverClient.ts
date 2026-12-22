import type { VerovioToolkit } from 'verovio/esm';
import { EngraveLog, engrave, engraveLines, engravePages, type EngraveRequest, type EngraveResult, type LinesRequest, type LinesResult, type PagesRequest } from './engraver';

type Kind = 'lines' | 'single' | 'pages';
interface Pending {
  kind: Kind;
  req: unknown;
  resolve: (r: never) => void;
  reject: (e: Error) => void;
}

/**
 * Çizimi önce bir Web Worker'da yapar (Verovio ≈8 MB WASM ana iş parçacığını kilitlemesin).
 * Worker açılamazsa (bazı iOS/Safari ve kum havuzlu ortamlarda olabiliyor) çizimi ana iş
 * parçacığında yapar. Hata olursa ayrıntısıyla bildirir.
 */
export class Engraver {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private main: Promise<VerovioToolkit> | null = null;
  private log = new EngraveLog();
  mode: 'worker' | 'main' = 'worker';
  workerError: string | null = null;

  constructor() {
    try {
      this.worker = new Worker(new URL('./verovio.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev) => {
        const { id, ok, error, res, init } = ev.data;
        if (init) return this.fallBack(`Worker içinde motor açılamadı: ${error}`);
        const p = this.pending.get(id);
        if (!p) return;
        this.pending.delete(id);
        if (ok) p.resolve(res as never);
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
    for (const p of waiting) this.runMain(p.kind, p.req).then(p.resolve, p.reject);
  }

  private toolkit(): Promise<VerovioToolkit> {
    return (this.main ??= (async () => {
      const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([import('verovio/wasm'), import('verovio/esm')]);
      const mod = await (createVerovioModule as unknown as (o: object) => Promise<object>)({ printErr: this.log.push, print: () => {} });
      return new VerovioToolkit(mod as never);
    })().catch((e) => {
      this.main = null;
      throw new Error(`Nota motoru yüklenemedi: ${e instanceof Error ? e.message : String(e)}${this.workerError ? ` · worker: ${this.workerError}` : ''}`);
    }));
  }

  private async runMain(kind: Kind, req: unknown): Promise<never> {
    const tk = await this.toolkit();
    return (kind === 'lines' ? engraveLines(tk, req as LinesRequest) : kind === 'pages' ? engravePages(tk, req as PagesRequest) : engrave(tk, req as EngraveRequest)) as never;
  }

  private call<T>(kind: Kind, req: unknown): Promise<T> {
    if (this.mode === 'main' || !this.worker) return this.runMain(kind, req);
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { kind, req, resolve: resolve as (r: never) => void, reject });
      this.worker!.postMessage({ id, kind, req });
    });
  }

  render(req: EngraveRequest): Promise<EngraveResult> {
    return this.call('single', req);
  }

  renderLines(req: LinesRequest): Promise<LinesResult> {
    return this.call('lines', req);
  }

  renderPages(req: PagesRequest): Promise<string[]> {
    return this.call('pages', req);
  }
}

let shared: Engraver | null = null;
export const engraver = () => (shared ??= new Engraver());
