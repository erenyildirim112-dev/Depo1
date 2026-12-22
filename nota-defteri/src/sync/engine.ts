import { newId } from '../model/id';
import type { Folder, Project } from '../model/types';
import type { Repository } from '../storage/db';

/** Bulutta tutulan tek kayıt. `data: null` = kalıcı silinmiş (iz). */
export interface SyncRecord {
  kind: 'project' | 'folder';
  id: string;
  data: Project | Folder | null;
  /** İstemci saatiyle son değişiklik (ms) — son yazan kazanır. */
  updatedAt: number;
}

export interface PullResult {
  records: SyncRecord[];
  /** Sonraki çekme için imleç (sunucu zamanı). */
  cursor: string | null;
}

/** Bulut deposu (Supabase ya da test için bellek içi). */
export interface RemoteStore {
  pull(cursor: string | null): Promise<PullResult>;
  push(records: SyncRecord[]): Promise<void>;
}

export interface SyncReport {
  pulled: number;
  pushed: number;
  /** İki cihazda birden değişen eserler: buluttaki sürüm esas alındı, bu cihazdaki kopya olarak saklandı. */
  conflicts: string[];
  /** Yerelde değişen eser kimlikleri (açık eser yeniden yüklensin diye). */
  changedIds: string[];
}

const KNOWN = 'sync.known';
const CURSOR = 'sync.cursor';
export const PURGED = 'sync.purged';

const keyOf = (kind: string, id: string) => `${kind}:${id}`;

/**
 * Çevrimdışı öncelikli eşitleme. Her kaydın en son buluttakiyle uzlaşılan sürümü (`known`) tutulur:
 *  - yerel sürüm known'dan farklıysa gönderilir,
 *  - bulut sürümü daha yeniyse yerele yazılır,
 *  - ikisi de değişmişse hiçbir şey kaybolmaz: bulut esas alınır, yerel sürüm kopya olarak eklenir.
 */
export class SyncEngine {
  private running: Promise<SyncReport> | null = null;

  constructor(
    private repo: Repository,
    private remote: RemoteStore,
  ) {}

  sync(): Promise<SyncReport> {
    // Aynı anda iki eşitleme çalışmasın.
    this.running ??= this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run(): Promise<SyncReport> {
    const db = this.repo.db;
    const known: Record<string, number> = { ...((await this.repo.getMeta<Record<string, number>>(KNOWN)) ?? {}) };
    const report: SyncReport = { pulled: 0, pushed: 0, conflicts: [], changedIds: [] };

    // 1) Çek.
    let cursor = (await this.repo.getMeta<string>(CURSOR)) ?? null;
    for (;;) {
      const page = await this.remote.pull(cursor);
      for (const r of page.records) {
        const k = keyOf(r.kind, r.id);
        const local = r.kind === 'project' ? await db.projects.get(r.id) : await db.folders.get(r.id);
        const base = known[k];
        if (local && local.updatedAt === r.updatedAt) {
          known[k] = r.updatedAt;
          continue;
        }
        const localChanged = !!local && local.updatedAt !== base;
        const remoteNewer = !local || r.updatedAt > (local.updatedAt ?? 0);
        if (localChanged && base !== undefined && r.kind === 'project' && r.data && local) {
          // İki cihazda da değişti: hiçbirini kaybetme. Yeni olan asıl kalır, eskisi kopya olarak eklenir.
          const older = (remoteNewer ? local : r.data) as Project;
          const label = remoteNewer ? 'bu cihazdaki sürüm' : 'öbür cihazdaki sürüm';
          const copy: Project = { ...older, id: newId('p'), title: `${older.title} (${label})`, updatedAt: Date.now() };
          await db.projects.put(copy);
          report.conflicts.push(copy.title);
          if (!remoteNewer) {
            known[k] = r.updatedAt; // yerel sürüm aşağıda gönderilir
            continue;
          }
        } else if (!remoteNewer) {
          continue;
        }
        if (r.data === null) {
          if (r.kind === 'project') await db.projects.delete(r.id);
          else await db.folders.delete(r.id);
        } else if (r.kind === 'project') await db.projects.put(r.data as Project);
        else await db.folders.put(r.data as Folder);
        known[k] = r.updatedAt;
        report.pulled++;
        if (r.kind === 'project') report.changedIds.push(r.id);
      }
      cursor = page.cursor ?? cursor;
      if (!page.records.length || !page.cursor) break;
    }
    await this.repo.setMeta(CURSOR, cursor);

    // 2) Gönder.
    const out: SyncRecord[] = [];
    for (const p of await db.projects.toArray()) {
      if (known[keyOf('project', p.id)] !== p.updatedAt) out.push({ kind: 'project', id: p.id, data: p, updatedAt: p.updatedAt });
    }
    for (const f of await db.folders.toArray()) {
      if (f.system) continue; // her cihazda zaten var
      const u = f.updatedAt ?? 0;
      if (known[keyOf('folder', f.id)] !== u) out.push({ kind: 'folder', id: f.id, data: f, updatedAt: u });
    }
    const purged = (await this.repo.getMeta<Record<string, number>>(PURGED)) ?? {};
    for (const [id, at] of Object.entries(purged)) out.push({ kind: 'project', id, data: null, updatedAt: at });

    for (let i = 0; i < out.length; i += 50) {
      const chunk = out.slice(i, i + 50);
      await this.remote.push(chunk);
      for (const r of chunk) known[keyOf(r.kind, r.id)] = r.updatedAt;
      report.pushed += chunk.length;
    }
    if (Object.keys(purged).length) await this.repo.setMeta(PURGED, {});
    await this.repo.setMeta(KNOWN, known);
    return report;
  }
}

/** Testler ve çevrimdışı deneme için bellek içi bulut. Sunucudaki gibi yalnız daha yeni sürüm yazılır. */
export class MemoryRemote implements RemoteStore {
  rows = new Map<string, SyncRecord & { serverAt: number }>();
  private clock = 0;
  failNext = false;

  async pull(cursor: string | null): Promise<PullResult> {
    const since = cursor ? Number(cursor) : 0;
    const records = [...this.rows.values()].filter((r) => r.serverAt > since).sort((a, b) => a.serverAt - b.serverAt);
    const page = records.slice(0, 3);
    return {
      records: page.map(({ serverAt: _s, ...r }) => structuredClone(r)),
      cursor: page.length ? String(page[page.length - 1].serverAt) : cursor,
    };
  }

  async push(records: SyncRecord[]): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('ağ yok');
    }
    for (const r of records) {
      const k = keyOf(r.kind, r.id);
      const cur = this.rows.get(k);
      if (cur && cur.updatedAt >= r.updatedAt) continue;
      this.rows.set(k, { ...structuredClone(r), serverAt: ++this.clock });
    }
  }
}
