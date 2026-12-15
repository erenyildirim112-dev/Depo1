import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HUMAN, MELODIES, synthesize } from '../unit/ses/synth';

function wav(samples: Float32Array, sr: number): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(samples[i] * 20000))), 44 + i * 2);
  return b;
}

// 44.1 kHz'te sentezle (gerçek dosyalar gibi; uygulama 16 kHz'e indirir).
const { samples } = synthesize(MELODIES[0], HUMAN, 3, 44_100);
const dir = mkdtempSync(join(tmpdir(), 'nota-ses-'));
const wavPath = join(dir, 'Türkü denemesi.wav');
writeFileSync(wavPath, wav(samples, 44_100));

test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}`] },
  permissions: ['microphone'],
});

async function ready(page: Page) {
  await page.goto('./');
  await expect(page.getByTestId('score').locator('svg g.note').first()).toBeVisible({ timeout: 30_000 });
}

test('ses dosyasından nota: Sesten Nota klasörüne yeni eser; tempo ×2 ve ölçü başı ayarı', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Sesten nota' }).click();
  const dlg = page.getByRole('dialog', { name: 'Sesten nota' });
  await dlg.getByTestId('audio-file').setInputFiles(wavPath);
  await expect(page.locator('.notice')).toContainText('Sesten nota hazır', { timeout: 30_000 });
  await expect(page.getByLabel('Eser adı')).toHaveValue('Türkü denemesi');
  const notes = page.getByTestId('score').locator('svg g.note');
  await expect(notes.first()).toBeVisible();
  const n = await notes.count();
  expect(n).toBeGreaterThanOrEqual(25);
  await expect(page.locator('.meta-line')).toContainText('La minör');
  const tempo = async () => Number((await page.locator('.tune .tune-label').first().textContent())!.match(/♩=(\d+)/)![1]);
  const t1 = await tempo();
  expect(t1).toBeGreaterThanOrEqual(88);
  expect(t1).toBeLessThanOrEqual(97);

  const measures = page.getByTestId('score').locator('svg g.measure:not([id^="pad-"])');
  const before = await measures.count();
  await page.getByRole('button', { name: 'Tempo iki katı' }).click();
  await expect.poll(tempo).toBeGreaterThanOrEqual(t1 * 2 - 1);
  await expect.poll(() => measures.count()).toBeGreaterThan(before);
  await page.getByRole('button', { name: 'Geri al', exact: true }).click();
  await expect.poll(tempo).toBe(t1);
  await page.getByRole('button', { name: 'Ölçü başı bir vuruş ileri' }).click();
  await expect(page.getByTestId('score').locator('svg g.rest').first()).toBeVisible();

  // Sesten Nota klasöründe.
  await page.getByRole('button', { name: 'Eserler ve klasörler' }).click();
  const sheet = page.getByRole('dialog', { name: 'Eserler' });
  await sheet.getByRole('navigation', { name: 'Klasörler' }).getByRole('button', { name: /Sesten Nota/ }).click();
  await expect(sheet.getByRole('list', { name: 'Eser listesi' })).toContainText('Türkü denemesi');
});

test('mikrofondan kayıt (sahte mikrofon) nota yazar', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Sesten nota' }).click();
  const dlg = page.getByRole('dialog', { name: 'Sesten nota' });
  await dlg.getByRole('button', { name: '● Kaydı başlat' }).click();
  await expect(dlg.locator('.rec-time')).toContainText('0:0', { timeout: 10_000 });
  await page.waitForTimeout(6000);
  await dlg.getByRole('button', { name: /Bitir/ }).click();
  await expect(page.locator('.notice')).toContainText('Sesten nota hazır', { timeout: 30_000 });
  await expect(page.getByLabel('Eser adı')).toHaveValue(/^Ses kaydı/);
  expect(await page.getByTestId('score').locator('svg g.note').count()).toBeGreaterThanOrEqual(5);
});
