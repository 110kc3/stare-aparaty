import { PARCEL_SIZES, findProblems, parseAds, photosForAd } from './ad-rules.js';
import { listAds, replaceAds, saveAd } from './ad-store.js';
import { CARRIERS, isNegotiable, loadSettings, saveSettings } from './settings.js';

const FORM_URL = 'https://www.olx.pl/adding/';
const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
};

const summary = document.querySelector('#summary');
const list = document.querySelector('#ads');
const deliveryForm = document.querySelector('#delivery');

function withMimeType(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  return new File([file], file.name, { type: file.type || MIME_BY_EXTENSION[extension] });
}

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

const openTabKey = (ad) => `open-${ad.id}`;

async function hasOpenForm(ad) {
  const tabId = (await chrome.storage.session.get(openTabKey(ad)))[openTabKey(ad)];
  if (!tabId) return false;
  return chrome.tabs.get(tabId).then(() => true, () => false);
}

async function openForm(ad, isAutomatic) {
  if (await hasOpenForm(ad)) return;
  const tab = await chrome.tabs.create({ url: 'about:blank' });
  await chrome.storage.session.set({ [`tab-${tab.id}`]: ad.id, [`auto-${tab.id}`]: isAutomatic, [openTabKey(ad)]: tab.id });
  await chrome.tabs.update(tab.id, { url: FORM_URL });
}

async function togglePublished(ad) {
  await saveAd({ ...ad, publishedAt: ad.publishedAt ? null : new Date().toISOString() });
  await render();
}

async function chooseNegotiable(ad, negotiableChoice) {
  await saveAd({ ...ad, negotiableChoice });
  await render();
}

function thumbnail(ad) {
  const image = element('img', { alt: '' });
  if (ad.photos[0]) image.src = URL.createObjectURL(ad.photos[0]);
  return image;
}

function adRow(ad, settings, isOpen) {
  const problems = findProblems(ad, ad.photos);
  const disabled = problems.length > 0 || Boolean(ad.publishedAt) || isOpen;
  const text = element('div', {},
    element('strong', { textContent: `${ad.id} — ${ad.title}` }),
    element('p', { className: 'details', textContent: `${ad.price} zł · ${ad.category} · ${ad.photos.length} photos${ad.parcelSize ? ` · parcel ${ad.parcelSize}` : ''}` }),
    element('label', {}, element('input', {
      type: 'checkbox',
      checked: isNegotiable(ad, settings),
      onchange: (event) => chooseNegotiable(ad, event.target.checked),
    }), ' Do negocjacji'),
    element('p', { className: 'problems', textContent: problems.join('; ') }),
    element('p', { className: 'details', textContent: isOpen && !ad.publishedAt ? 'The form is open in a tab. Close that tab to start again.' : '' }));
  const actions = element('div', { className: 'actions' },
    element('button', { className: 'main', textContent: 'List on OLX', disabled, onclick: () => openForm(ad, true) }),
    element('button', { textContent: 'Open form', disabled, onclick: () => openForm(ad, false) }),
    element('button', {
      textContent: ad.publishedAt ? 'Undo published' : 'Mark published',
      onclick: () => togglePublished(ad),
    }));
  return element('li', { className: ad.publishedAt ? 'published' : '' }, thumbnail(ad), text, actions);
}

async function render() {
  const settings = await loadSettings();
  const ads = (await listAds()).sort((left, right) => left.position - right.position);
  const published = ads.filter((ad) => ad.publishedAt).length;
  const ready = ads.filter((ad) => !ad.publishedAt && findProblems(ad, ad.photos).length === 0).length;
  summary.textContent = `${ads.length} ads: ${ready} ready, ${published} published`;
  const openForms = await Promise.all(ads.map(hasOpenForm));
  list.replaceChildren(...ads.map((ad, index) => adRow(ad, settings, openForms[index])));
}

async function loadFolder(files) {
  const adsFile = files.find((file) => file.name === 'ads.json');
  if (!adsFile) throw new Error('ads.json is not in this folder');
  const ads = parseAds(await adsFile.text());
  const fileByName = new Map(files.map((file) => [file.name, file]));
  await replaceAds(ads.map((ad) => ({
    ...ad,
    photos: photosForAd(ad.id, [...fileByName.keys()]).map((name) => withMimeType(fileByName.get(name))),
  })));
}

async function renderSettings() {
  const { negotiable, payIfSold, noPromotion, location, autoExtend, enabled, parcelSize, carriers } = await loadSettings();
  deliveryForm.negotiable.checked = negotiable;
  deliveryForm.payIfSold.checked = payIfSold;
  deliveryForm.noPromotion.checked = noPromotion;
  deliveryForm.elements.location.value = location;
  deliveryForm.autoExtend.checked = autoExtend;
  deliveryForm.enabled.checked = enabled;
  deliveryForm.parcelSize.append(...PARCEL_SIZES.map((size) => element('option', { value: size, textContent: size })));
  deliveryForm.parcelSize.value = parcelSize;
  document.querySelector('#carriers').append(...CARRIERS.map((carrier) => element('label', {},
    element('input', { type: 'checkbox', name: 'carrier', value: carrier, checked: carriers.includes(carrier) }),
    ` ${carrier}`)));
}

deliveryForm.addEventListener('change', async () => {
  const values = new FormData(deliveryForm);
  await saveSettings({
    negotiable: values.has('negotiable'),
    payIfSold: values.has('payIfSold'),
    noPromotion: values.has('noPromotion'),
    location: values.get('location').trim(),
    autoExtend: values.has('autoExtend'),
    enabled: values.has('enabled'),
    parcelSize: values.get('parcelSize'),
    carriers: values.getAll('carrier'),
  });
  await render();
});

document.querySelector('#folder').addEventListener('change', async (event) => {
  try {
    await loadFolder([...event.target.files]);
    await render();
  } catch (error) {
    summary.textContent = `Could not load the folder: ${error.message}`;
  }
});

chrome.tabs.onRemoved.addListener(render);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

render();
renderSettings();
