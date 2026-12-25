const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkFolder } = require('../olx-uploader/check-ads.js');

const rules = import('../olx-uploader/extension/ad-rules.js');
const photo = { name: 'L1-1.jpg', size: 1000 };
const ad = {
  id: 'L1',
  title: 'Obiektyw Tamron 70-210mm f/3.8-4 Adaptall-2',
  description: 'Manualny teleobiektyw Tamron 70-210 mm f/3.8-4. Stan dobry. Odbiór osobisty w Gliwicach lub wysyłka.',
  price: 129,
  category: 'Obiektywy',
};

test('accepts a complete ad', async () => {
  const { findProblems } = await rules;
  assert.deepEqual(findProblems(ad, [photo]), []);
});

test('matches photos by exact ad id in numeric order', async () => {
  const { photosForAd } = await rules;
  const names = ['L1-10.jpg', 'L1-2.JPG', 'L11-1.jpg', 'l1-1.png', 'ads.json', 'L1.jpg'];
  assert.deepEqual(photosForAd('L1', names), ['l1-1.png', 'L1-2.JPG', 'L1-10.jpg']);
});

test('blocks unfinished or forbidden text', async () => {
  const { findProblems } = await rules;
  const blocked = [
    ['[UZUPEŁNIJ: mocowanie]', 'still has'],
    ['kontakt jan@example.com', 'e-mail'],
    ['www.example.com', 'link'],
    ['telefon 600 700 800', 'phone'],
    ['Super stan!!!', 'punctuation'],
  ];
  for (const [text, expected] of blocked) {
    const problems = findProblems({ ...ad, description: `${ad.description} ${text}` }, [photo]);
    assert.equal(problems.length, 1, text);
    assert.match(problems[0], new RegExp(expected));
  }
});

test('enforces title, price, category and photo limits', async () => {
  const { findProblems } = await rules;
  assert.match(findProblems({ ...ad, title: 'Obiektyw' }, [photo])[0], /minimum 16/);
  assert.match(findProblems({ ...ad, title: `Obiektyw ${'a'.repeat(70)}` }, [photo])[0], /maximum 70/);
  assert.match(findProblems({ ...ad, price: '129' }, [photo])[0], /price/);
  assert.match(findProblems({ ...ad, category: '' }, [photo])[0], /category/);
  assert.deepEqual(findProblems(ad, []), ['no photos']);
  assert.match(findProblems(ad, Array(9).fill(photo))[0], /maximum 8/);
  assert.match(findProblems(ad, [{ name: 'L1-1.jpg', size: 6000000 }])[0], /5 MB/);
});

test('rejects duplicate ad ids', async () => {
  const { parseAds } = await rules;
  assert.throws(() => parseAds(JSON.stringify([ad, ad])), /used twice/);
});

test('checks a folder with photos in a subfolder', async (context) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'olx-ads-'));
  context.after(() => fs.rmSync(folder, { recursive: true }));
  fs.mkdirSync(path.join(folder, 'photos'));
  fs.writeFileSync(path.join(folder, 'ads.json'), JSON.stringify([ad]));
  fs.writeFileSync(path.join(folder, 'photos', 'L1-1.jpg'), 'photo');
  assert.deepEqual((await checkFolder(folder))[0].problems, []);
});

test('the extension never submits the OLX form', () => {
  const source = fs.readFileSync(path.join(__dirname, '../olx-uploader/extension/fill-form.js'), 'utf8');
  assert.doesNotMatch(source, /submit/i);
});
