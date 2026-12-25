#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

function listFiles(folder) {
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => ({
      name: entry.name,
      size: fs.statSync(path.join(entry.parentPath, entry.name)).size,
    }));
}

async function checkFolder(folder) {
  const { findProblems, parseAds, photosForAd } = await import('./extension/ad-rules.js');
  const ads = parseAds(fs.readFileSync(path.join(folder, 'ads.json'), 'utf8'));
  const files = listFiles(folder);
  const fileByName = new Map(files.map((file) => [file.name, file]));
  return ads.map((ad) => {
    const photos = photosForAd(ad.id, [...fileByName.keys()]).map((name) => fileByName.get(name));
    return { id: ad.id, title: ad.title, problems: findProblems(ad, photos) };
  });
}

async function main() {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node olx-uploader/check-ads.js <ads folder>');
    process.exitCode = 2;
    return;
  }
  const results = await checkFolder(folder);
  for (const { id, title, problems } of results) {
    console.log(`${problems.length ? 'FIX  ' : 'READY'} ${id} ${title}${problems.length ? `: ${problems.join('; ')}` : ''}`);
  }
  const ready = results.filter(({ problems }) => problems.length === 0).length;
  console.log(`${ready} of ${results.length} ads ready`);
  process.exitCode = ready === results.length ? 0 : 1;
}

if (require.main === module) main();

module.exports = { checkFolder };
