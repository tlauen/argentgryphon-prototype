'use strict';
// Development-only: pack the selected, unchanged PNGs into one lossless atlas.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const manifestPath = path.join(root, 'data/tibia-art.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const files = Object.keys(manifest.originalFilesSha256).sort();
  const inline = files.map(filename => {
    const bytes = fs.readFileSync(path.join(root, 'assets/tibia', filename));
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (actual !== manifest.originalFilesSha256[filename]) throw new Error('Original sprite has changed: ' + filename);
    return bytes.toString('base64');
  });
  const columns = 10;
  const rows = Math.ceil(files.length / columns);
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}),
    headless: true
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`<canvas id="atlas" width="${columns * 32}" height="${rows * 32}"></canvas>
      <script>
      const images = ${JSON.stringify(inline)};
      const context = document.getElementById('atlas').getContext('2d');
      context.imageSmoothingEnabled = false;
      Promise.all(images.map(async (data, index) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        if (image.width !== 32 || image.height !== 32) throw Error('Unexpected source sprite size');
        context.drawImage(image, (index % ${columns}) * 32, Math.floor(index / ${columns}) * 32);
      })).then(() => window.atlasReady = true);
      </script>`);
    await page.waitForFunction(() => window.atlasReady);
    const encoded = await page.evaluate(() => document.getElementById('atlas').toDataURL('image/png'));
    fs.writeFileSync(path.join(root, 'assets/tibia/atlas.png'), Buffer.from(encoded.split(',')[1], 'base64'));
    manifest.atlas = { file: 'assets/tibia/atlas.png', columns, tileSize: 32, ids: files.map(f => Number(f.slice(0, -4))) };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    console.log('Packed ' + files.length + ' original sprites; all source-file hashes match.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error.message); process.exit(1); });
