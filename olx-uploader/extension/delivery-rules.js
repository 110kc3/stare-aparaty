globalThis.deliveryRules = (() => {
  const CARRIERS = [
    ['InPost Paczkomat', /paczkomat/i],
    ['InPost Kurier', /inpost.*kurier|kurier.*inpost/i],
    ['InPost Paczkomat', /inpost/i],
    ['ORLEN Paczka', /orlen/i],
    ['Poczta Polska', /poczt/i],
    ['DPD', /\bdpd\b/i],
    ['DHL', /\bdhl\b/i],
    ['GLS', /\bgls\b/i],
  ];
  const SIZE_LETTER = /(?<![\p{L}\d])(XXL|XL|XS|S|M|L)(?![\p{L}\d])/gu;
  const SIZE_WORDS = [['S', /(?<!\p{L})mał[aey]/iu], ['M', /(?<!\p{L})średni/iu], ['L', /(?<!\p{L})duż[aey]/iu]];
  const DELIVERY = /przesyłk|dostaw/i;
  const COSTS_SELLER = /darmow|pokry|koszt|płac|płat/i;
  const DECLINES = /(?<!\p{L})(bez|nie)(?!\p{L})/iu;
  const CONSENT = /regulamin|akcept|zgod/i;

  function carrierOf(label) {
    return CARRIERS.find(([, pattern]) => pattern.test(label))?.[0] ?? null;
  }

  function sizeOf(label) {
    if (carrierOf(label)) return null;
    const letters = new Set(label.match(SIZE_LETTER) ?? []);
    if (letters.size > 0) return letters.size === 1 ? [...letters][0] : null;
    const words = SIZE_WORDS.filter(([, pattern]) => pattern.test(label));
    return words.length === 1 ? words[0][0] : null;
  }

  function enablesDelivery(label) {
    return DELIVERY.test(label) && !carrierOf(label)
      && ![COSTS_SELLER, DECLINES, CONSENT].some((pattern) => pattern.test(label));
  }

  return { DELIVERY, carrierOf, sizeOf, enablesDelivery };
})();
