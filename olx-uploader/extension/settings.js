export const CARRIERS = ['InPost Paczkomat', 'InPost Kurier', 'ORLEN Paczka', 'Poczta Polska', 'DPD', 'DHL', 'GLS'];

export const DEFAULT_SETTINGS = {
  negotiable: false,
  autoExtend: true,
  payIfSold: true,
  noPromotion: true,
  location: '',
  enabled: true,
  parcelSize: 'M',
  carriers: ['InPost Paczkomat'],
};

export async function loadSettings() {
  const { delivery } = await chrome.storage.local.get('delivery');
  return { ...DEFAULT_SETTINGS, ...delivery };
}

export async function saveSettings(delivery) {
  await chrome.storage.local.set({ delivery });
}

export function deliveryFor(ad, settings) {
  return { ...settings, parcelSize: ad.parcelSize ?? settings.parcelSize };
}

export function isNegotiable(ad, settings) {
  return ad.negotiableChoice ?? ad.negotiable ?? settings.negotiable;
}
