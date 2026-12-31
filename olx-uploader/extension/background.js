import { getAd, saveAd } from './ad-store.js';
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

const ONE_TIME_STEPS = ['plan', 'promotion', 'promotion-confirmation'];
const FINAL_PATH = /^\/purchase\/(?:confirmation|activate\/status)\//;
const tabKey = (name, tabId) => `${name}-${tabId}`;

async function isMarked(name, tabId) {
  const key = tabKey(name, tabId);
  return Boolean((await chrome.storage.session.get(key))[key]);
}

async function claimOnce(name, tabId, value = true) {
  if (await isMarked(name, tabId)) return false;
  await chrome.storage.session.set({ [tabKey(name, tabId)]: value });
  return true;
}

async function describeAd(ad, tabId) {
  const { id, title, description, price, category, condition = 'used' } = ad;
  const settings = await loadSettings();
  return {
    id, title, description, price, category, condition,
    delivery: deliveryFor(ad, settings),
    autoExtend: settings.autoExtend,
    location: settings.location,
    negotiable: isNegotiable(ad, settings),
    photoCount: ad.photos.length,
    isAutomatic: await isMarked('auto', tabId) && !await isMarked('sent', tabId),
  };
}

async function isFinished(path, tabId) {
  if (!await isMarked('sent', tabId)) return false;
  if (FINAL_PATH.test(path)) return true;
  const key = tabKey('promotion-confirmation', tabId);
  const confirmedOn = (await chrome.storage.session.get(key))[key];
  return Boolean(confirmedOn) && confirmedOn !== path;
}

async function describePlan(ad, tabId) {
  const settings = await loadSettings();
  return {
    title: ad.title,
    isSent: await isMarked('sent', tabId),
    closeTab: await isMarked('auto', tabId),
    payIfSold: settings.payIfSold && !await isMarked('plan', tabId),
    noPromotion: settings.noPromotion && !await isMarked('promotion', tabId),
    confirmNoPromotion: settings.noPromotion && !await isMarked('promotion-confirmation', tabId),
  };
}

async function answer(message, tabId) {
  const ad = await adForTab(tabId);
  if (!ad) return null;
  if (message.type === 'get-ad') return describeAd(ad, tabId);
  if (message.type === 'get-plan-request') return describePlan(ad, tabId);
  if (message.type === 'publish-started') return claimOnce('sent', tabId);
  if (message.type === 'claim-step' && ONE_TIME_STEPS.includes(message.step)) return claimOnce(message.step, tabId, message.path);
  if (message.type === 'is-finished') return isFinished(message.path, tabId);
  if (message.type === 'close-tab') return chrome.tabs.remove(tabId);
  if (message.type === 'ad-added') {
    if (!ad.publishedAt) await saveAd({ ...ad, publishedAt: new Date().toISOString() });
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
