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

test('recognises parcel sizes, carriers and the delivery switch by label', () => {
  require('../olx-uploader/extension/delivery-rules.js');
  const { carrierOf, sizeOf, enablesDelivery } = globalThis.deliveryRules;
  assert.equal(sizeOf('M 19 x 38 x 64 cm, do 25 kg'), 'M');
  assert.equal(sizeOf('Średnia paczka'), 'M');
  assert.equal(sizeOf('Rozmiar: S, M, L'), null);
  assert.equal(sizeOf('Poczta Polska M'), null);
  assert.equal(carrierOf('Paczkomat® InPost'), 'InPost Paczkomat');
  assert.equal(carrierOf('Kurier InPost'), 'InPost Kurier');
  assert.equal(carrierOf('ORLEN Paczka'), 'ORLEN Paczka');
  assert.equal(enablesDelivery('Przesyłka OLX'), true);
  assert.equal(enablesDelivery('Darmowa dostawa: pokryj koszt przesyłki'), false);
  assert.equal(enablesDelivery('Bez przesyłki'), false);
  assert.equal(enablesDelivery('Akceptuję regulamin Przesyłki OLX'), false);
});

test('rejects an unknown parcel size', async () => {
  const { findProblems } = await rules;
  assert.deepEqual(findProblems({ ...ad, parcelSize: 'S' }, [photo]), []);
  assert.match(findProblems({ ...ad, parcelSize: 'medium' }, [photo])[0], /parcelSize/);
});

test('chooses only the plan that costs nothing now', () => {
  require('../olx-uploader/extension/plan-rules.js');
  const { isFreePlanButton, isPayIfSoldCard, mentionsAd } = globalThis.planRules;
  assert.equal(isFreePlanButton('Wybierz i dodaj ogłoszenie (0\u00a0zł)'), true);
  assert.equal(isFreePlanButton('Wybierz i dodaj ogłoszenie (11,21 zł)'), false);
  assert.equal(isFreePlanButton('Wybierz i dodaj ogłoszenie (10 zł)'), false);
  assert.equal(isFreePlanButton('Wybierz'), false);
  assert.equal(isPayIfSoldCard('Zapłać, jeśli sprzedasz 0 zł + 4% wartości przedmiotu'), true);
  assert.equal(isPayIfSoldCard('Standard 0,37 zł dziennie'), false);
  assert.equal(isPayIfSoldCard('Zapłać, jeśli sprzedasz 0 zł Standard 0,37 zł dziennie'), false);
  assert.equal(mentionsAd('Ogłoszenie „Obiektyw  Tamron" powstało', 'Obiektyw Tamron'), true);
  assert.equal(mentionsAd('Ogłoszenie „Obiektyw Sigma" powstało', 'Obiektyw Tamron'), false);
});

test('an ad choice for a negotiable price wins over the file and the default', async () => {
  const { isNegotiable } = await import('../olx-uploader/extension/settings.js');
  const { findProblems } = await rules;
  assert.equal(isNegotiable(ad, { negotiable: true }), true);
  assert.equal(isNegotiable({ ...ad, negotiable: false }, { negotiable: true }), false);
  assert.equal(isNegotiable({ ...ad, negotiable: false, negotiableChoice: true }, { negotiable: false }), true);
  assert.match(findProblems({ ...ad, negotiable: 'yes' }, [photo])[0], /negotiable/);
});

test('recognises only a free way to skip promotion', () => {
  require('../olx-uploader/extension/plan-rules.js');
  const { isNoPromotionButton } = globalThis.planRules;
  assert.equal(isNoPromotionButton(' Nie promuj '), true);
  assert.equal(isNoPromotionButton('Dodaj bez promowania'), true);
  assert.equal(isNoPromotionButton('Nie promuj (0 zł)'), true);
  assert.equal(isNoPromotionButton('Nie promuj (9 zł)'), false);
  assert.equal(isNoPromotionButton('Promuj'), false);
  assert.equal(globalThis.planRules.isConfirmNoPromotionButton('Tak, rezygnuję'), true);
  assert.equal(globalThis.planRules.isConfirmNoPromotionButton('Nie'), false);
  assert.equal(globalThis.planRules.reportsProblem('Coś poszło nie tak'), true);
  assert.equal(globalThis.planRules.reportsProblem('Gotowe'), false);
});

test('rejects an unknown condition', async () => {
  const { findProblems } = await rules;
  assert.deepEqual(findProblems({ ...ad, condition: 'damaged' }, [photo]), []);
  assert.match(findProblems({ ...ad, condition: 'broken' }, [photo])[0], /condition/);
});

test('only the automatic mode presses the publish button', () => {
  const extension = path.join(__dirname, '../olx-uploader/extension');
  const read = (file) => fs.readFileSync(path.join(extension, file), 'utf8');
  const withPublishButton = fs.readdirSync(extension).filter((file) => /submit/i.test(read(file)));
  assert.deepEqual(withPublishButton, ['publish-ad.js']);
  assert.match(read('fill-form.js'), /\} else if \(ad\.isAutomatic\) await runStep\(panel, 'Publish', globalThis\.publishAd\)/);
  assert.equal(read('fill-form.js').match(/publishAd/g).length, 1);
});
