import { expect, test } from '@playwright/test';

const n = (pitch: string | null, dur: string, extra: Record<string, unknown> = {}) => ({
  rest: pitch === null, pitches: pitch ? [pitch] : [], dur, dots: 0, tie: false, triplet: false, chord: null, lyric: null, ...extra,
});

const SCORE = {
  title: 'Fotoğraftaki Ezgi',
  composer: 'Anonim',
  key: { fifths: 1, mode: 'major' },
  meter: { count: 3, unit: 4 },
  tempo: 100,
  clef: 'G',
  measures: [
    { left: 'normal', right: 'single', notes: [n('G4', 'q', { chord: 'G' }), n('B4', 'q'), n('D5', 'q')] },
    { left: 'normal', right: 'single', notes: [n('F#5', 'h', { chord: 'D7' }), n('E5', 'e'), n('D5', 'e')] },
    { left: 'normal', right: 'end', notes: [n('G5', 'h')] },
  ],
  uncertain: [{ measure: 2, note: 'Sekizliklerin kirişi silik' }],
};

test('fotoğraftan nota: sayfa hazırlanır, sunucuya gider, sonuç Fotoğraftan Nota klasörüne açılır; süresi tutmayan ölçü listelenir', async ({ page }) => {
  let sent: { images: { media_type: string; data: string; label: string }[] } | null = null;
  await page.route('**/api/fotograftan-nota', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sonuc: SCORE }) });
  });
  await page.goto('./');
  const score = page.getByTestId('score');
  await expect(score.locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  // "Fotoğraf": uygulamanın kendi notasının ekran görüntüsü (iki sistem).
  const shot = await score.screenshot();

  await page.getByRole('button', { name: 'Fotoğraftan nota' }).click();
  const dlg = page.getByRole('dialog', { name: 'Fotoğraftan nota' });
  await dlg.getByTestId('photo-files').setInputFiles({ name: 'sayfa1.png', mimeType: 'image/png', buffer: shot });
  await expect(dlg.getByRole('img', { name: 'Sayfa 1' })).toBeVisible();
  await dlg.getByRole('button', { name: /Notaya çevir/ }).click();

  await expect(page.locator('.notice')).toContainText('Fotoğraftan nota hazır', { timeout: 20_000 });
  expect(sent).not.toBeNull();
  const labels = sent!.images.map((i) => i.label);
  expect(labels[0]).toBe('Sayfa 1 — tam görüntü');
  expect(labels.filter((l) => l.includes('şerit')).length).toBe(2);
  expect(sent!.images.every((i) => i.media_type === 'image/jpeg' && /^[A-Za-z0-9+/]+=*$/.test(i.data))).toBe(true);

  await expect(page.getByLabel('Eser adı')).toHaveValue('Fotoğraftaki Ezgi');
  await expect(page.locator('.meta-line')).toContainText('Sol majör');
  await expect(score.locator('svg g.note')).toHaveCount(7);
  const report = page.getByRole('region', { name: 'Gözden geçirilecek yerler' });
  await expect(report).toContainText('3. ölçü');
  await expect(report).toContainText('Sekizliklerin kirişi silik');

  await page.getByRole('button', { name: 'Eserler ve klasörler' }).click();
  const sheet = page.getByRole('dialog', { name: 'Eserler' });
  await sheet.getByRole('navigation', { name: 'Klasörler' }).getByRole('button', { name: /Fotoğraftan Nota/ }).click();
  await expect(sheet.getByRole('list', { name: 'Eser listesi' })).toContainText('Fotoğraftaki Ezgi');
});

test('fotoğraftan nota: sunucu hatası Türkçe gösterilir', async ({ page }) => {
  await page.route('**/api/fotograftan-nota', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ hata: 'Çok sık istek: birkaç dakika sonra yeniden deneyin' }) }),
  );
  await page.goto('./');
  const score = page.getByTestId('score');
  await expect(score.locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
  const shot = await score.screenshot();
  await page.getByRole('button', { name: 'Fotoğraftan nota' }).click();
  const dlg = page.getByRole('dialog', { name: 'Fotoğraftan nota' });
  await dlg.getByTestId('photo-files').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: shot });
  await dlg.getByRole('button', { name: /Notaya çevir/ }).click();
  await expect(dlg.getByRole('alert')).toContainText('Çok sık istek');
});
