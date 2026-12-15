import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_FOLDER_ID } from '../model/factory';
import type { Folder, Project } from '../model/types';

interface MetaRow {
  key: string;
  value: unknown;
}

export class NotaDB extends Dexie {
  projects!: EntityTable<Project, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'nota-defteri') {
    super(name);
    this.version(1).stores({
      projects: '&id, folderId, updatedAt, title',
      folders: '&id, order',
      meta: '&key',
    });
  }
}

export const SYSTEM_FOLDERS: Folder[] = [
  { id: DEFAULT_FOLDER_ID, name: 'Çalışmalarım', system: true, order: 0 },
  { id: 'sesten-nota', name: 'Sesten Nota', system: true, order: 1 },
  { id: 'fotograftan-nota', name: 'Fotoğraftan Nota', system: true, order: 2 },
];

export class Repository {
  constructor(readonly db: NotaDB) {}

  async init(): Promise<void> {
    await this.db.transaction('rw', this.db.folders, async () => {
      for (const f of SYSTEM_FOLDERS) if (!(await this.db.folders.get(f.id))) await this.db.folders.add(f);
    });
  }

  folders(): Promise<Folder[]> {
    return this.db.folders.orderBy('order').toArray();
  }

  async saveProject(p: Project): Promise<void> {
    await this.db.transaction('rw', this.db.projects, this.db.meta, async () => {
      await this.db.projects.put(p);
      await this.db.meta.put({ key: 'lastProjectId', value: p.id });
    });
  }

  getProject(id: string): Promise<Project | undefined> {
    return this.db.projects.get(id);
  }

  /** En son güncellenen önce. */
  listProjects(folderId?: string): Promise<Project[]> {
    const coll = folderId ? this.db.projects.where('folderId').equals(folderId) : this.db.projects.toCollection();
    return coll.reverse().sortBy('updatedAt');
  }

  async lastProject(): Promise<Project | undefined> {
    const row = await this.db.meta.get('lastProjectId');
    return typeof row?.value === 'string' ? this.getProject(row.value) : undefined;
  }
}

/** Tarayıcıdan kalıcı depolama ister (iOS'ta silinme riskini azaltır). Sonucu döndürür, hata fırlatmaz. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
