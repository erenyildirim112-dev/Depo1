import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createProject, DEFAULT_FOLDER_ID } from '../../src/model/factory';
import { sampleProject } from '../../src/model/sample';
import { fold, NotaDB, Repository, TRASH_DAYS } from '../../src/storage/db';

let n = 0;
const fresh = async () => {
  const r = new Repository(new NotaDB(`klasor-${++n}`));
  await r.init();
  return r;
};

describe('klasörler', () => {
  it('kullanıcı klasörü oluşur, aynı ad (harf farkı yok sayılarak) reddedilir', async () => {
    const r = await fresh();
    const f = await r.createFolder('  Düğün Repertuvarı ');
    expect(f.name).toBe('Düğün Repertuvarı');
    expect((await r.folders()).map((x) => x.name)).toEqual(['Çalışmalarım', 'Sesten Nota', 'Fotoğraftan Nota', 'Düğün Repertuvarı']);
    await expect(r.createFolder('DÜĞÜN REPERTUVARI')).rejects.toThrow(/zaten var/);
    await expect(r.createFolder('  ')).rejects.toThrow(/boş/);
  });

  it('sistem klasörü silinemez, yeniden adlandırılamaz', async () => {
    const r = await fresh();
    await expect(r.deleteFolder(DEFAULT_FOLDER_ID)).rejects.toThrow();
    await expect(r.renameFolder('sesten-nota', 'x')).rejects.toThrow();
  });

  it('klasör silinince içindeki eserler kaybolmaz, Çalışmalarım\'a taşınır', async () => {
    const r = await fresh();
    const f = await r.createFolder('Düğün');
    const p = createProject({ title: 'Halay', folderId: f.id });
    await r.saveProject(p);
    expect(await r.deleteFolder(f.id)).toBe(1);
    expect((await r.folders()).some((x) => x.id === f.id)).toBe(false);
    expect((await r.getProject(p.id))?.folderId).toBe(DEFAULT_FOLDER_ID);
  });

  it('yeniden adlandırma', async () => {
    const r = await fresh();
    const f = await r.createFolder('Dugun');
    await r.renameFolder(f.id, 'Düğün');
    expect((await r.folders()).at(-1)?.name).toBe('Düğün');
  });
});

describe('eser işlemleri', () => {
  it('taşı ve kopyala', async () => {
    const r = await fresh();
    const f = await r.createFolder('Arabesk');
    const p = sampleProject(1);
    await r.saveProject(p);
    await r.moveProject(p.id, f.id, 5);
    expect((await r.listProjects(f.id)).map((x) => x.id)).toEqual([p.id]);
    const c1 = await r.copyProject(p.id, 6);
    const c2 = await r.copyProject(p.id, 7);
    expect(c1.title).toBe('Örnek Ezgi (kopya)');
    expect(c2.title).toBe('Örnek Ezgi (kopya 2)');
    expect(c1.id).not.toBe(p.id);
    expect(c1.folderId).toBe(f.id);
    expect(c1.staves).toEqual(p.staves);
    // Kopya bağımsızdır.
    c1.staves[0].voices[0].bars[0].events = [];
    expect((await r.getProject(p.id))!.staves[0].voices[0].bars[0].events.length).toBeGreaterThan(0);
  });

  it('sil → çöp kutusu → geri al; kalıcı sil', async () => {
    const r = await fresh();
    const p = sampleProject(1);
    await r.saveProject(p);
    await r.deleteProject(p.id, 10);
    expect(await r.listProjects()).toHaveLength(0);
    expect((await r.trash()).map((x) => x.id)).toEqual([p.id]);
    expect(await r.lastProject()).toBeUndefined();
    await r.restoreProject(p.id, 11);
    expect((await r.listProjects()).map((x) => x.id)).toEqual([p.id]);
    await r.deleteProject(p.id, 12);
    await r.purgeProject(p.id);
    expect(await r.getProject(p.id)).toBeUndefined();
    expect(await r.getMeta('sync.purged')).toHaveProperty(p.id);
  });

  it('silinen klasördeki eser geri alınınca Çalışmalarım\'a döner', async () => {
    const r = await fresh();
    const f = await r.createFolder('Geçici');
    const p = createProject({ title: 'A', folderId: f.id });
    await r.saveProject(p);
    await r.deleteProject(p.id);
    await r.deleteFolder(f.id);
    await r.restoreProject(p.id);
    expect((await r.getProject(p.id))?.folderId).toBe(DEFAULT_FOLDER_ID);
  });

  it(`çöpte ${TRASH_DAYS} günden eski eser açılışta temizlenir`, async () => {
    const db = new NotaDB(`klasor-${++n}`);
    const r = new Repository(db);
    await r.init(0);
    const p = sampleProject(1);
    await r.saveProject(p);
    await r.deleteProject(p.id, 1000);
    await new Repository(db).init(1000 + (TRASH_DAYS + 1) * 86_400_000);
    expect(await r.getProject(p.id)).toBeUndefined();
  });

  it('arama: ad, besteci ve sözlerde; Türkçe harf duyarsız', async () => {
    const r = await fresh();
    await r.saveProject(sampleProject(1)); // sözler: "Bir ez-gi yaz-dım ak-şam üs-tü-ne…"
    await r.saveProject(createProject({ title: 'Çiçek Dağı', composer: 'Anonim', now: 2 }));
    await r.saveProject(createProject({ title: 'İstanbul', now: 3 }));
    const titles = async (q: string) => (await r.search(q)).map((p) => p.title);
    expect(await titles('cicek')).toEqual(['Çiçek Dağı']);
    expect(await titles('ISTANBUL')).toEqual(['İstanbul']);
    expect(await titles('akşam üstüne')).toEqual(['Örnek Ezgi']);
    expect(await titles('anonim dagi')).toEqual(['Çiçek Dağı']);
    expect(await titles('')).toHaveLength(3);
    expect(fold('IŞIK')).toBe('isik');
  });
});
