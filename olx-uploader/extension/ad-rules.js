export const LIMITS = {
  titleMin: 16,
  titleMax: 70,
  descriptionMin: 80,
  descriptionMax: 9000,
  photosMax: 8,
  photoBytesMax: 5 * 1000 * 1000,
};

export const PARCEL_SIZES = ['S', 'M', 'L'];
export const CONDITIONS = ['used', 'damaged', 'new'];

const PHOTO_NAME = /^(.+)-(\d+)\.(jpe?g|png|webp|heic|heif)$/i;
const PLACEHOLDER = /\[[^\]]*\]/;
const EMAIL = /\S+@\S+\.\S+/;
const LINK = /https?:\/\/|www\./i;
const PHONE = /(?<!\d)(?:\d{3}[ -]?){2}\d{3}(?!\d)/;
const REPEATED_PUNCTUATION = /([!?.,\-=+#%&@*_><:()|])\1\1/;

export function photosForAd(adId, fileNames) {
  return fileNames
    .map((name) => ({ name, match: PHOTO_NAME.exec(name) }))
    .filter(({ match }) => match && match[1].toLowerCase() === adId.toLowerCase())
    .sort((left, right) => Number(left.match[2]) - Number(right.match[2]))
    .map(({ name }) => name);
}

function isMostlyCapitals(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  const capitals = text.match(/\p{Lu}/gu) ?? [];
  return letters.length > 0 && capitals.length > letters.length / 2;
}

function textProblems(label, text, min, max) {
  const length = text.trim().length;
  const checks = [
    [length < min, `${label} has ${length} characters, minimum ${min}`],
    [length > max, `${label} has ${length} characters, maximum ${max}`],
    [PLACEHOLDER.test(text), `${label} still has ${text.match(PLACEHOLDER)?.[0]}`],
    [EMAIL.test(text), `${label} contains an e-mail address`],
    [LINK.test(text), `${label} contains a link`],
    [PHONE.test(text), `${label} contains a phone number`],
    [REPEATED_PUNCTUATION.test(text), `${label} repeats punctuation three times`],
    [isMostlyCapitals(text), `${label} is more than 50% capital letters`],
  ];
  return checks.filter(([failed]) => failed).map(([, message]) => message);
}

function photoProblems(photos) {
  if (photos.length === 0) return ['no photos'];
  const tooMany = photos.length > LIMITS.photosMax
    ? [`${photos.length} photos, maximum ${LIMITS.photosMax}`]
    : [];
  const tooLarge = photos
    .filter(({ size }) => size > LIMITS.photoBytesMax)
    .map(({ name }) => `${name} is larger than 5 MB`);
  return [...tooMany, ...tooLarge];
}

export function findProblems(ad, photos) {
  const validPrice = Number.isInteger(ad.price) && ad.price > 0;
  return [
    ...textProblems('title', ad.title ?? '', LIMITS.titleMin, LIMITS.titleMax),
    ...textProblems('description', ad.description ?? '', LIMITS.descriptionMin, LIMITS.descriptionMax),
    ...(validPrice ? [] : ['price must be a whole number above 0']),
    ...(ad.category ? [] : ['category is missing']),
    ...(ad.parcelSize === undefined || PARCEL_SIZES.includes(ad.parcelSize) ? [] : ['parcelSize must be S, M or L']),
    ...(ad.condition === undefined || CONDITIONS.includes(ad.condition) ? [] : ['condition must be used, damaged or new']),
    ...(ad.negotiable === undefined || typeof ad.negotiable === 'boolean' ? [] : ['negotiable must be true or false']),
    ...photoProblems(photos),
  ];
}

export function parseAds(jsonText) {
  const ads = JSON.parse(jsonText);
  if (!Array.isArray(ads)) throw new Error('ads.json must contain a list of ads');
  const ids = ads.map(({ id }) => id);
  if (!ids.every((id) => typeof id === 'string' && id)) throw new Error('every ad needs an id');
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index);
  if (duplicate) throw new Error(`ad id ${duplicate} is used twice`);
  return ads;
}
