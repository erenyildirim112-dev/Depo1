// public/icon.svg'den PNG simgeleri üretir (iOS ana ekran simgesi SVG kabul etmez).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['apple-touch-icon.png', 180, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:#b3261e}</style><div style="width:${size}px;height:${size}px;padding:${pad}px">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `).replace('rx="96"', 'rx="0"')}</div>`);
  await page.screenshot({ path: new URL(`../public/${name}`, import.meta.url).pathname, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
