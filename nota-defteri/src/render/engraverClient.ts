import type { EngraveRequest, EngraveResult } from './engraver';

/**
 * Çizimi bir Web Worker'da yapar: Verovio (≈7 MB WASM) ana iş parçacığını kilitlemez.
 * Aynı anda tek istek işlenir; araya giren istekler birleştirilir (yalnız en sonuncusu çizilir).
 */
export class Engraver {
  private worker: Worker;
  private seq = 0;
  private pending = new Map<number, { resolve: (r: EngraveResult) => void; reject: (e: Error) => void }>();

  constructor() {
    this.worker = new Worker(new URL('./verovio.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev) => {
      const { id, ok, error, svg, ms } = ev.data;
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (ok) p.resolve({ svg, ms });
      else p.reject(new Error(error));
    };
    this.worker.onerror = (ev) => {
      for (const p of this.pending.values()) p.reject(new Error(ev.message || 'Çizim motoru yüklenemedi'));
      this.pending.clear();
    };
  }

  render(req: EngraveRequest): Promise<EngraveResult> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, req });
    });
  }
}
