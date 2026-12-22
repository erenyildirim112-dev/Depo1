import { expect, test, type Page } from '@playwright/test';

async function newEmpty(page: Page) {
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Yeni', exact: true }).click();
  await expect(page.getByTestId('score').locator('svg g.mRest')).toHaveCount(4);
}

/** `staffIndex`. portenin ilk ölçüsünde, üst çizgiden `spaces` aralık aşağıya dokunur. */
async function tapStaff(page: Page, spaces = 2, staffIndex = 0) {
  const staff = page.getByTestId('score').locator('svg g.measure:not([id^="pad-"])').first().locator('g.staff').nth(staffIndex);
  await staff.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const lines = staff.locator(':scope > path');
  const top = (await lines.nth(0).boundingBox())!;
  const bottom = (await lines.nth(4).boundingBox())!;
  await page.mouse.click(top.x + top.width * 0.4, top.y + ((bottom.y - top.y) / 4) * spaces);
}

const pad = (page: Page) => page.getByRole('toolbar', { name: 'Nota klavyesi' });
const key = (page: Page, name: RegExp | string) => pad(page).getByRole('button', { name });

test('triole, artikülasyon, dinamik, volta ve D.C. al Fine', async ({ page }) => {
  await newEmpty(page);
  const score = page.getByTestId('score');
  await tapStaff(page);
  await key(page, /^Sekizlik/).click();
  await key(page, /^Triole/).click();
  await expect(page.getByTestId('edit-info')).toContainText('Triole');
  for (const n of ['Do', 'Re', 'Mi']) await key(page, new RegExp(`^${n} yaz`)).click();
  await expect(score.locator('svg g.tuplet')).toHaveCount(1);
  await expect(score.locator('svg g.tuplet g.note')).toHaveCount(3);

  // Az önce yazılan notaya (Mi) staccato ve mf.
  await key(page, /^İşaretler/).click();
  await key(page, 'Staccato').click();
  await expect(score.locator('svg g.artic')).toHaveCount(1);
  await key(page, 'Dinamik mf').click();
  await expect(score.locator('svg g.dynam')).toHaveCount(1);

  // Triole kapalı: dörtlük yaz, sonra fermata.
  await key(page, /^Triole/).click();
  await key(page, /^Dörtlük/).click();
  await key(page, /^Sol yaz/).click();
  await key(page, 'Fermata (durak)').click();
  await expect(score.locator('svg g.fermata')).toHaveCount(1);

  // Ölçü işaretleri: 1. son ve D.C. al Fine.
  await key(page, '1. son (volta)').click();
  await expect(score.locator('svg g.ending')).toHaveCount(1);
  await pad(page).getByLabel('Yönlendirme (ölçü sonuna)').selectOption('dc-fine');
  await expect(score.locator('svg g.dir')).toContainText('D.C. al Fine');
  await key(page, 'Segno').click();
  await expect(score.locator('svg g.repeatMark')).toHaveCount(1);

  await page.screenshot({ path: 'test-results/isaretler.png' });
  // Hepsi kaydedilir ve yeniden açılınca durur.
  await expect(page.getByTestId('save-status')).toHaveText('✓ Kaydedildi');
  await page.reload();
  await expect(score.locator('svg g.tuplet')).toHaveCount(1, { timeout: 30_000 });
  await expect(score.locator('svg g.dynam')).toHaveCount(1);
  await expect(score.locator('svg g.ending')).toHaveCount(1);
});

test('piyano düzeni: iki porte, sol ele yazma; Türk müziği koma işaretleri', async ({ page }) => {
  await newEmpty(page);
  const score = page.getByTestId('score');
  await page.getByText('Eser ayarları').click();
  await page.getByLabel('Düzen').selectOption('piano');
  await page.getByText('Eser ayarları').click();
  const first = score.locator('svg g.measure:not([id^="pad-"])').first();
  await expect(first.locator('g.staff')).toHaveCount(2);

  // Sol el portesine dokun: imleç oraya geçer, yazılan nota alt portede çıkar.
  await tapStaff(page, 2, 1);
  await expect(page.getByTestId('edit-info')).toContainText('Sol el');
  await key(page, /^Do yaz/).click();
  await expect(first.locator('g.staff').nth(1).locator('g.note')).toHaveCount(1);
  await expect(first.locator('g.staff').nth(0).locator('g.note')).toHaveCount(0);

  // "Sağ el" düğmesiyle üst porteye geç.
  await key(page, 'Sağ el portesine yaz').click();
  await expect(page.getByTestId('edit-info')).toContainText('Sağ el');
  await key(page, /^Re yaz/).click();
  await expect(first.locator('g.staff').nth(0).locator('g.note')).toHaveCount(1);

  // AEU: koma satırı çıkar; az önce yazılan Re'ye bakiye diyez.
  await page.getByText('Eser ayarları').click();
  await page.getByLabel('Nota sistemi').selectOption('aeu');
  await page.getByText('Eser ayarları').click();
  await expect(pad(page).getByRole('group', { name: 'Koma işaretleri (AEU)' })).toBeVisible();
  await key(page, 'Bakiye diyez').click();
  await expect(first.locator('g.staff').nth(0).locator('g.accid')).toHaveCount(1);
  await expect(page.getByTestId('edit-info')).toContainText('Re♯⁴');

  await page.screenshot({ path: 'test-results/piyano-koma.png' });
});
