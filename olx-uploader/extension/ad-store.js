const DATABASE = 'olx-ads';
const STORE = 'ads';

function asPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
  return asPromise(request);
}

async function adStore(mode) {
  const database = await openDatabase();
  return database.transaction(STORE, mode).objectStore(STORE);
}

export async function listAds() {
  return asPromise((await adStore('readonly')).getAll());
}

export async function getAd(id) {
  return asPromise((await adStore('readonly')).get(id));
}

export async function saveAd(ad) {
  return asPromise((await adStore('readwrite')).put(ad));
}

export async function replaceAds(ads) {
  const previousById = new Map((await listAds()).map((ad) => [ad.id, ad]));
  const store = await adStore('readwrite');
  store.clear();
  ads.forEach((ad, position) => {
    const { publishedAt = null, negotiableChoice } = previousById.get(ad.id) ?? {};
    store.put({ ...ad, position, publishedAt, negotiableChoice });
  });
  return new Promise((resolve, reject) => {
    store.transaction.oncomplete = () => resolve();
    store.transaction.onerror = () => reject(store.transaction.error);
  });
}
