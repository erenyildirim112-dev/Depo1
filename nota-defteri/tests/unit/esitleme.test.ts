import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createProject } from '../../src/model/factory';
import { NotaDB, Repository } from '../../src/storage/db';
import { MemoryRemote, SyncEngine } from '../../src/sync/engine';

let n = 0;
const device = async (remote: MemoryRemote) => {
  const repo = new Repository(new NotaDB(`esit-${++n}`));
  await repo.init();
  return { repo, sync: new SyncEngine(repo, remote) };
};

describe('bulut eşitleme', () => {
  it('bir cihazdaki eser ve klasör ötekine geçer', async () => {
    const cloud = new MemoryRemote();
    const a = await device(cloud);
    const b = await device(cloud);
    const f = await a.repo.createFolder('Düğün');
    for (let i = 0; i < 5; i++) await a.repo.saveProject(createProject({ title: `Eser ${i}`, folderId: f.id, now: 100 + i }));
    const ra = await a.sync.sync();
    expect(ra.pushed).toBe(6);
    const rb = await b.sync.sync(); // sayfalı çekme (sayfa = 3)
    expect(rb.pulled).toBe(6);
    expect((await b.repo.listProjects(f.id)).map((p) => p.title).sort()).toEqual(['Eser 0', 'Eser 1', 'Eser 2', 'Eser 3', 'Eser 4']);
    // Değişiklik yoksa ikinci eşitleme boştur.
    expect(await b.sync.sync()).toMatchObject({ pulled: 0, pushed: 0 });
    expect(await a.sync.sync()).toMatchObject({ pulled: 0, pushed: 0 });
  });

  it('düzenleme, çöpe atma ve kalıcı silme diğer cihaza yansır', async () => {
    const cloud = new MemoryRemote();
    const a = await device(cloud);
    const b = await device(cloud);
    const p = createProject({ title: 'İlk', now: 1 });
    await a.repo.saveProject(p);
    await a.sync.sync();
    await b.sync.sync();
    await b.repo.saveProject({ ...p, title: 'Değişti', updatedAt: 50 });
    await b.sync.sync();
    const r = await a.sync.sync();
    expect(r.changedIds).toEqual([p.id]);
    expect((await a.repo.getProject(p.id))?.title).toBe('Değişti');
    await a.repo.deleteProject(p.id, 60);
    await a.sync.sync();
    await b.sync.sync();
    expect((await b.repo.trash()).map((x) => x.id)).toEqual([p.id]);
    await b.repo.purgeProject(p.id, 70);
    await b.sync.sync();
    await a.sync.sync();
    expect(await a.repo.getProject(p.id)).toBeUndefined();
  });

  it('iki cihazda aynı eser değişirse hiçbiri kaybolmaz', async () => {
    const cloud = new MemoryRemote();
    const a = await device(cloud);
    const b = await device(cloud);
    const p = createProject({ title: 'Ortak', now: 1 });
    await a.repo.saveProject(p);
    await a.sync.sync();
    await b.sync.sync();
    // Çevrimdışı iki değişiklik: B daha sonra.
    await a.repo.saveProject({ ...p, composer: 'A cihazı', updatedAt: 10 });
    await b.repo.saveProject({ ...p, composer: 'B cihazı', updatedAt: 20 });
    await b.sync.sync();
    const r = await a.sync.sync();
    expect(r.conflicts).toEqual(['Ortak (bu cihazdaki sürüm)']);
    expect((await a.repo.getProject(p.id))?.composer).toBe('B cihazı');
    const list = await a.repo.listProjects();
    expect(list.map((x) => x.composer).sort()).toEqual(['A cihazı', 'B cihazı']);
    // Kopya da buluta, oradan B'ye gider.
    await b.sync.sync();
    expect((await b.repo.listProjects()).map((x) => x.title).sort()).toEqual(['Ortak', 'Ortak (bu cihazdaki sürüm)']);
  });

  it('ağ hatasında veri kaybolmaz, sonraki denemede gönderilir', async () => {
    const cloud = new MemoryRemote();
    const a = await device(cloud);
    await a.repo.saveProject(createProject({ title: 'Kayıp olmasın', now: 5 }));
    cloud.failNext = true;
    await expect(a.sync.sync()).rejects.toThrow('ağ yok');
    expect(cloud.rows.size).toBe(0);
    await a.sync.sync();
    expect(cloud.rows.size).toBe(1);
  });
});
