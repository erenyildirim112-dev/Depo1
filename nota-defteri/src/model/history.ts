/**
 * Geri al / yinele yığını. Değişmez (immutable) durumlarla çalışır: her değişiklik yeni bir
 * nesne üretir, yığın eski nesnelere başvuru tutar. Sınırı aşan en eski adım atılır.
 */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];

  constructor(
    private current: T,
    private readonly limit = 200,
  ) {}

  get present(): T {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  push(next: T): T {
    if (next === this.current) return next;
    this.past.push(this.current);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.current = next;
    return next;
  }

  /** Geçmişe ekleme yapmadan şimdiki durumu değiştirir (ör. yazarken her harf ayrı adım olmasın). */
  replace(next: T): T {
    this.current = next;
    return next;
  }

  undo(): T {
    const prev = this.past.pop();
    if (prev === undefined) return this.current;
    this.future.push(this.current);
    this.current = prev;
    return prev;
  }

  redo(): T {
    const next = this.future.pop();
    if (next === undefined) return this.current;
    this.past.push(this.current);
    this.current = next;
    return next;
  }

  reset(state: T): void {
    this.past = [];
    this.future = [];
    this.current = state;
  }
}
