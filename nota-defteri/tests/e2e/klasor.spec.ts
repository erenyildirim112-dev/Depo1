import { expect, test, type Page, type Route } from '@playwright/test';

async function ready(page: Page) {
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
}
const openSheet = (page: Page) => page.getByRole('button', { name: 'Eserler ve klasörler' }).click();
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Eserler' });
const folder = (page: Page, name: RegExp | string) => sheet(page).getByRole('navigation', { name: 'Klasörler' }).getByRole('button', { name });
const list = (page: Page) => sheet(page).getByRole('list', { name: 'Eser listesi' });

test('klasör oluştur, eseri taşı, ara, kopyala; çöpe at ve geri al', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await ready(page);
  await openSheet(page);
  const s = sheet(page);
  await folder(page, '＋ Klasör').click();
  await s.getByLabel('Yeni klasör adı').fill('Düğün Repertuvarı');
  await s.getByRole('button', { name: 'Ekle' }).click();
  await expect(folder(page, /Düğün Repertuvarı/)).toHaveAttribute('aria-pressed', 'true');
  await expect(list(page)).toContainText('Bu klasörde eser yok');

  // Örnek Ezgi'yi taşı.
  await folder(page, 'Tümü').click();
  await s.getByRole('button', { name: 'Örnek Ezgi işlemleri' }).click();
  await s.getByLabel('Klasöre taşı').selectOption({ label: 'Düğün Repertuvarı' });
  await expect(s.getByRole('status')).toContainText('taşındı');
  await folder(page, /Düğün Repertuvarı/).click();
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await expect(list(page)).toContainText('Örnek Ezgi');

  // Kopyala.
  await s.getByRole('button', { name: 'Örnek Ezgi işlemleri' }).click();
  await s.getByRole('button', { name: 'Kopyala' }).click();
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
  await expect(list(page)).toContainText('Örnek Ezgi (kopya)');

  // Arama sözlerde de çalışır (Türkçe harf duyarsız).
  await folder(page, 'Tümü').click();
  await s.getByLabel('Eser ara').fill('AKSAM ustune');
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
  await s.getByLabel('Eser ara').fill('yokboyle');
  await expect(list(page)).toContainText('Eşleşen eser yok');
  await s.getByLabel('Eser ara').fill('');

  // Kopyayı çöpe at, geri al.
  await s.getByRole('button', { name: 'Örnek Ezgi (kopya) işlemleri' }).click();
  await s.getByRole('button', { name: 'Sil', exact: true }).click();
  await expect(list(page).getByRole('listitem')).toHaveCount(1);
  await folder(page, /Çöp kutusu/).click();
  await expect(list(page)).toContainText('Örnek Ezgi (kopya)');
  await s.getByRole('button', { name: 'Geri al' }).click();
  await expect(list(page)).toContainText('Çöp kutusu boş');

  // Kalıcı: yeniden açınca klasör ve taşıma duruyor.
  await page.reload();
  await openSheet(page);
  await folder(page, /Düğün Repertuvarı/).click();
  await expect(list(page).getByRole('listitem')).toHaveCount(2);
});

test('açık eser çöpe atılınca başka eser açılır; klasör silinince eserler kaybolmaz', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await ready(page);
  await page.getByRole('button', { name: 'Yeni', exact: true }).click();
  await page.getByLabel('Eser adı').fill('Silinecek');
  await openSheet(page);
  const s = sheet(page);
  await s.getByRole('button', { name: 'Silinecek işlemleri' }).click();
  await s.getByRole('button', { name: 'Sil', exact: true }).click();
  await expect(page.getByLabel('Eser adı')).toHaveValue('Örnek Ezgi');

  await folder(page, '＋ Klasör').click();
  await s.getByLabel('Yeni klasör adı').fill('Geçici');
  await s.getByRole('button', { name: 'Ekle' }).click();
  await s.getByRole('button', { name: /Yeni eser \(Geçici\)/ }).click();
  await page.getByLabel('Eser adı').fill('Geçici eser');
  await openSheet(page);
  await folder(page, /Geçici/).click();
  await s.getByRole('button', { name: 'Klasörü sil' }).click();
  await expect(folder(page, /Geçici/)).toHaveCount(0);
  await folder(page, /Çalışmalarım/).click();
  await expect(list(page)).toContainText('Geçici eser');
});

test('bulut: kodla giriş ve eşitleme (sahte Supabase)', async ({ page }) => {
  const rows: Record<string, unknown>[] = [];
  let clock = 0;
  await page.route('https://deneme.supabase.co/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const json = (b: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    expect(route.request().headers()['apikey']).toBe('anon-anahtar-0123456789abcdef');
    if (url.pathname === '/auth/v1/otp') return json({});
    if (url.pathname === '/auth/v1/verify') {
      expect(route.request().postDataJSON()).toMatchObject({ token: '123456', type: 'email' });
      return json({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600, user: { email: 'muzisyen@example.com' } });
    }
    expect(route.request().headers()['authorization']).toBe('Bearer tok');
    if (url.pathname === '/rest/v1/rpc/nota_yaz') {
      for (const k of route.request().postDataJSON().kayitlar) rows.push({ ...k, server_at: new Date(++clock).toISOString() });
      return json(null);
    }
    if (url.pathname === '/rest/v1/nota_kayitlar') return json([]);
    return route.fulfill({ status: 404, body: '{}' });
  });
  await ready(page);
  await openSheet(page);
  const s = sheet(page);
  await s.getByText('Bulut eşitleme').click();
  await s.getByLabel('Supabase adresi').fill('https://deneme.supabase.co/');
  await s.getByLabel('Herkese açık (anon) anahtar').fill('anon-anahtar-0123456789abcdef');
  await s.getByRole('button', { name: 'Bağla' }).click();
  await s.getByLabel('E-posta').fill('muzisyen@example.com');
  await s.getByRole('button', { name: 'Kod gönder' }).click();
  await s.getByLabel('Kod').fill('123456');
  await s.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(s.getByTestId('cloud-status')).toContainText('Eşitlendi');
  expect(rows.map((r) => r.kind)).toEqual(['project']);

  // Değişiklik birkaç saniye içinde buluta gider.
  await s.getByRole('button', { name: 'Kapat' }).click();
  await page.getByLabel('Eser adı').fill('Bulutta');
  await expect.poll(() => rows.length, { timeout: 15_000 }).toBe(2);
  expect((rows[1].data as { title: string }).title).toBe('Bulutta');
});
