import { getAd } from './ad-store.js';
import { deliveryFor, isNegotiable, loadSettings } from './settings.js';

const BASE64_CHUNK = 0x8000;

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK));
  }
  return btoa(binary);
}

async function adForTab(tabId) {
  const key = `tab-${tabId}`;
  const adId = (await chrome.storage.session.get(key))[key];
  return adId ? getAd(adId) : undefined;
}

const planKey = (tabId) => `plan-${tabId}`;

async function isPlanChosen(tabId) {
  const key = planKey(tabId);
  return Boolean((await chrome.storage.session.get(key))[key]);
}

async function answer(message, tabId) {
  const ad = await adForTab(tabId);
  if (!ad) return null;
  if (message.type === 'get-ad') {
    const { id, title, description, price, category } = ad;
    const settings = await loadSettings();
    const delivery = deliveryFor(ad, settings);
    const { autoExtend } = settings;
    const negotiable = isNegotiable(ad, settings);
    return { id, title, description, price, category, delivery, autoExtend, negotiable, photoCount: ad.photos.length };
  }
  if (message.type === 'get-plan-request') {
    const { payIfSold } = await loadSettings();
    return payIfSold && !await isPlanChosen(tabId) ? { title: ad.title } : null;
  }
  if (message.type === 'plan-chosen') {
    await chrome.storage.session.set({ [planKey(tabId)]: true });
    return true;
  }
  if (message.type === 'get-photo') {
    const photo = ad.photos[message.index];
    return { name: photo.name, type: photo.type, base64: toBase64(await photo.arrayBuffer()) };
  }
  return null;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  answer(message, sender.tab?.id).then(sendResponse, () => sendResponse(null));
  return true;
});

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('ad-list.html') });
});
