import { expect, test } from '@playwright/test';

test('örnek ezgi çizilir, değişiklik otomatik kaydedilir ve yeniden açılışta korunur', async ({ page }) => {
  await page.goto('./');
  const score = page.getByTestId('score');
  await expect(score.locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  expect(await score.locator('svg g.note').count()).toBe(29);
  expect(await score.locator('svg g.measure:not([id^="pad-"])').count()).toBe(8);

  // Porte ekrandan taşmaz.
  const box = await score.locator('svg').first().boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(430);
  const docWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(docWidth).toBeLessThanOrEqual(430);

  const title = page.getByLabel('Eser adı');
  await title.fill('Düğün Açılışı');
  await expect(page.getByTestId('save-status')).toHaveText('✓ Kaydedildi');

  await page.reload();
  await expect(page.getByLabel('Eser adı')).toHaveValue('Düğün Açılışı');
});

test('usul değişince eser yeniden ölçülür; geri al eski hâline döner', async ({ page }) => {
  await page.goto('./');
  const score = page.getByTestId('score');
  await expect(score.locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  await page.getByText('Eser ayarları').click();
  await page.getByRole('combobox', { name: /^Usul/ }).selectOption('3/4');
  await expect(score.locator('svg g.measure:not([id^="pad-"])')).toHaveCount(10);
  await expect(page.locator('.meta-line')).toContainText('3/4');
  await page.getByRole('button', { name: 'Geri al', exact: true }).click();
  await expect(score.locator('svg g.measure:not([id^="pad-"])')).toHaveCount(8);
  await page.getByRole('button', { name: 'Yinele' }).click();
  await expect(score.locator('svg g.measure:not([id^="pad-"])')).toHaveCount(10);
});

test('satırda ölçü sayısı ayarı satırları değiştirir', async ({ page }) => {
  await page.goto('./');
  const score = page.getByTestId('score');
  await expect(score.locator('svg g.system')).toHaveCount(2, { timeout: 30_000 });
  await page.getByText('Eser ayarları').click();
  await page.getByLabel('Satırda ölçü').selectOption('2');
  await expect(score.locator('svg g.system')).toHaveCount(4);
});

test('Yeni: mevcut eser kaybolmaz, yeni eser boş ölçülerle açılır', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Yeni', exact: true }).click();
  await expect(page.getByLabel('Eser adı')).toHaveValue('Adsız eser');
  await expect(page.getByTestId('score').locator('svg g.mRest')).toHaveCount(4);
  await page.getByRole('button', { name: 'Eserler ve klasörler' }).click();
  const list = page.getByRole('list', { name: 'Eser listesi' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Örnek Ezgi')).toHaveCount(1);
});
