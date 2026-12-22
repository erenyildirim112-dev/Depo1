import { expect, test, type Page } from '@playwright/test';

async function newEmpty(page: Page) {
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Yeni', exact: true }).click();
  await expect(page.getByTestId('score').locator('svg g.mRest')).toHaveCount(4);
}

/** İlk ölçüde, üst çizgiden `spaces` aralık aşağıya dokunur. */
async function tapStaff(page: Page, spaces = 2) {
  const lines = page.getByTestId('score').locator('svg g.measure:not([id^="pad-"])').first().locator('g.staff > path');
  const top = (await lines.nth(0).boundingBox())!;
  const bottom = (await lines.nth(4).boundingBox())!;
  await page.mouse.click(top.x + top.width * 0.4, top.y + ((bottom.y - top.y) / 4) * spaces);
}

const key = (page: Page, name: RegExp | string) => page.getByRole('toolbar', { name: 'Nota klavyesi' }).getByRole('button', { name });

test('porteye dokununca imleç çıkar; dokunulan yükseklik perdedir; ⏎ Yaz o perdeye yazar', async ({ page }) => {
  await newEmpty(page);
  const score = page.getByTestId('score');
  // İlk ölçünün porte çizgileri: alt çizgi (Mi4) ile üst çizgi (Fa5).
  const lines = score.locator('svg g.measure:not([id^="pad-"])').first().locator('g.staff > path');
  const top = (await lines.nth(0).boundingBox())!;
  const bottom = (await lines.nth(4).boundingBox())!;
  const space = (bottom.y - top.y) / 4;
  // Üstten ikinci aralık = Do5.
  await page.mouse.click(top.x + top.width * 0.4, top.y + space * 1.5);
  await expect(page.getByTestId('cursor')).toBeVisible();
  await expect(page.getByTestId('edit-info')).toContainText('Do5');
  await key(page, /İmlecin perdesine yaz/).click();
  await expect(score.locator('svg g.note')).toHaveCount(1);
  await expect(page.getByTestId('edit-info')).toContainText('1. ölçü');

  // Yazılan notaya dokununca seçilir; ▲ ile perdesi değişir.
  const head = score.locator('svg g.note .notehead').first();
  const hb = (await head.boundingBox())!;
  await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await expect(page.getByTestId('edit-info')).toContainText('Seçili: Do5');
  await key(page, /^Perde yukarı/).click();
  await expect(page.getByTestId('edit-info')).toContainText('Seçili: Re5');
});

test('ekran klavyesiyle 8 ölçü yazma (iPhone görünümü)', async ({ page }) => {
  await newEmpty(page);
  await tapStaff(page);
  await expect(page.getByTestId('cursor')).toBeVisible();
  const names = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  const t0 = Date.now();
  for (let i = 0; i < 32; i++) await key(page, new RegExp(`^${names[i % 7]} yaz`)).click();
  await expect(page.getByTestId('score').locator('svg g.note')).toHaveCount(32);
  await expect(page.getByTestId('score').locator('svg g.measure:not([id^="pad-"])')).toHaveCount(9);
  console.log(`32 nota: ${Date.now() - t0} ms`);
  await expect(page.getByTestId('save-status')).toHaveText('✓ Kaydedildi');
  await page.reload();
  await expect(page.getByTestId('score').locator('svg g.note')).toHaveCount(32, { timeout: 30_000 });
});

test('fiziksel klavye kısayolları: süre, nokta, es, değiştirici, geri al/yinele', async ({ page }) => {
  await newEmpty(page);
  const score = page.getByTestId('score');
  await tapStaff(page);
  await page.keyboard.type('4c');
  await page.keyboard.press('+');
  await page.keyboard.type('1.e0');
  await expect(score.locator('svg g.note')).toHaveCount(2);
  await expect(score.locator('svg g.accid')).toHaveCount(1);
  await expect(score.locator('svg g.dots')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(score.locator('svg g.note')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(score.locator('svg g.note')).toHaveCount(1);
  await page.keyboard.press('Control+Shift+z');
  await expect(score.locator('svg g.note')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('cursor')).toHaveCount(0);
});

test('Worker açılamazsa nota yine çizilir (iOS yedek yolu)', async ({ page }) => {
  await page.route(/verovio\.worker-.*\.js$/, (r) => r.abort());
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
});
