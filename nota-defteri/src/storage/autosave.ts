import type { Project } from '../model/types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  saving: 'Kaydediliyor…',
  saved: '✓ Kaydedildi',
  error: '⚠ Kaydedilemedi — yerel yedek tutuldu',
};

export const BACKUP_KEY = 'nota-defteri:yedek';

interface Storage {
  setItem(k: string, v: string): void;
}

/**
 * Otomatik kayıt: her değişiklikten kısa bir süre sonra (debounce) kaydeder, kullanıcıya hiç sormaz.
 * Kaydetme hata verirse durumu "error" yapar ve projeyi localStorage'a yedekler; sonraki
 * değişiklikte yeniden dener. `flush()` sayfa kapanırken bekleyen kaydı hemen yazar.
 */
export class AutoSaver {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private queued: Project | null = null;
  private running: Promise<void> = Promise.resolve();
  status: SaveStatus = 'idle';

  constructor(
    private readonly save: (p: Project) => Promise<void>,
    private readonly onStatus: (s: SaveStatus, err?: unknown) => void,
    private readonly delay = 400,
    private readonly backup: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
  ) {}

  schedule(p: Project): void {
    this.queued = p;
    this.set('saving');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }

  /** Bekleyen kaydı hemen yazar; önceki yazma bitene kadar bekler (sıra korunur). */
  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const p = this.queued;
    if (!p) return this.running;
    this.queued = null;
    this.running = this.running.then(async () => {
      try {
        await this.save(p);
        if (!this.queued) this.set('saved');
      } catch (err) {
        try {
          this.backup?.setItem(BACKUP_KEY, JSON.stringify(p));
        } catch {
          /* yedek de yazılamadı; durum zaten hata */
        }
        this.set('error', err);
      }
    });
    return this.running;
  }

  private set(s: SaveStatus, err?: unknown) {
    this.status = s;
    this.onStatus(s, err);
  }
}
