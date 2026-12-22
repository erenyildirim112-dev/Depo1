import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createProject } from '../../src/model/factory';
import { sampleProject } from '../../src/model/sample';
import type { Project } from '../../src/model/types';
import { AutoSaver, BACKUP_KEY, type SaveStatus } from '../../src/storage/autosave';
import { NotaDB, Repository } from '../../src/storage/db';

let n = 0;
const freshRepo = async () => {
  const r = new Repository(new NotaDB(`test-${++n}`));
  await r.init();
  return r;
};

describe('IndexedDB deposu', () => {
  it('sistem klasörleri bir kez oluşur', async () => {
    const r = await freshRepo();
    await r.init();
    expect((await r.folders()).map((f) => f.name)).toEqual(['Çalışmalarım', 'Sesten Nota', 'Fotoğraftan Nota']);
  });

  it('kaydet → oku aynı proje; son açılan hatırlanır', async () => {
    const r = await freshRepo();
    const a = sampleProject(1);
    const b = createProject({ title: 'İkinci', now: 2 });
    await r.saveProject(a);
    await r.saveProject(b);
    expect(await r.getProject(a.id)).toEqual(a);
    expect((await r.lastProject())?.id).toBe(b.id);
    expect((await r.listProjects()).map((x) => x.title)).toEqual(['İkinci', 'Örnek Ezgi']);
    expect(await r.listProjects('sesten-nota')).toEqual([]);
  });
});

describe('otomatik kayıt', () => {
  it('art arda değişiklikleri tek kayda indirir ve durumu bildirir', async () => {
    vi.useFakeTimers();
    const saved: Project[] = [];
    const statuses: SaveStatus[] = [];
    const s = new AutoSaver(async (p) => void saved.push(p), (x) => statuses.push(x), 400, null);
    const p = createProject();
    s.schedule({ ...p, title: 'a' });
    s.schedule({ ...p, title: 'ab' });
    s.schedule({ ...p, title: 'abc' });
    expect(saved).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(450);
    expect(saved.map((x) => x.title)).toEqual(['abc']);
    expect(statuses.at(-1)).toBe('saved');
    expect(statuses[0]).toBe('saving');
    vi.useRealTimers();
  });

  it('flush bekleyen kaydı hemen yazar', async () => {
    const saved: string[] = [];
    const s = new AutoSaver(async (p) => void saved.push(p.title), () => {}, 10_000, null);
    s.schedule(createProject({ title: 'x' }));
    await s.flush();
    expect(saved).toEqual(['x']);
  });

  it('hata kullanıcıya bildirilir ve yerel yedek tutulur', async () => {
    const store = new Map<string, string>();
    const statuses: SaveStatus[] = [];
    const s = new AutoSaver(
      async () => {
        throw new Error('disk dolu');
      },
      (x) => statuses.push(x),
      0,
      { setItem: (k, v) => void store.set(k, v) },
    );
    const p = createProject({ title: 'Kaybolmasın' });
    s.schedule(p);
    await s.flush();
    expect(statuses.at(-1)).toBe('error');
    expect(JSON.parse(store.get(BACKUP_KEY)!).title).toBe('Kaybolmasın');
  });
});
