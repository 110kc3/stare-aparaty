globalThis.planQuantity = (() => {
  const HEADING = /^Liczba ogłoszeń$/i;
  const SECTION_END = /^(?:Dostępne pakiety|Wybierz.*|Porównaj nasze pakiety)$/i;
  const SINGLE_AD = /^1(?: ogłoszenie)?$/i;
  const SINGLE_AD_INPUT = 'input[data-testid="select-1"]';
  const SLIDER = '[role="slider"]';
  const RESULT_WAIT_MS = 2500;
  const POLL_MS = 200;
  const DETAILS_MAX = 5000;

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();
  const isAfter = (node, reference) =>
    Boolean(reference.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);

  const findHeading = () => [...document.querySelectorAll('body *')]
    .findLast((node) => HEADING.test(textOf(node))) ?? null;

  function sectionNodes() {
    const heading = findHeading();
    if (!heading) return [];
    const following = [...document.querySelectorAll('body *')].filter((node) => isAfter(node, heading));
    const end = following.findIndex((node) => SECTION_END.test(textOf(node)));
    return end < 0 ? [] : following.slice(0, end);
  }

  function namesSingleAd(node) {
    const names = [node.getAttribute('aria-label') ?? '', node.matches('input:not([type="range"])') ? node.value : '', textOf(node)];
    return names.some((name) => SINGLE_AD.test(name.trim()));
  }

  function pressWithMouse(node) {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
    node.click();
  }

  function moveRangeToSingleAd(range) {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setValue.call(range, range.min || '1');
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function moveSliderToStart(slider) {
    slider.focus();
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', code: 'Home', bubbles: true, cancelable: true }));
  }

  function listAttempts() {
    const nodes = sectionNodes();
    const known = document.querySelector(SINGLE_AD_INPUT);
    const singles = [known, ...nodes.filter(namesSingleAd).reverse()].filter(Boolean);
    return [
      ...singles.map((node) => () => node.click()),
      ...singles.map((node) => () => pressWithMouse(node)),
      ...nodes.filter((node) => node.matches('input[type="range"]')).map((node) => () => moveRangeToSingleAd(node)),
      ...nodes.filter((node) => node.matches(SLIDER)).map((node) => () => moveSliderToStart(node)),
    ];
  }

  async function waitUntil(isDone) {
    const deadline = Date.now() + RESULT_WAIT_MS;
    while (Date.now() < deadline) {
      if (isDone()) return true;
      await pause(POLL_MS);
    }
    return isDone();
  }

  async function chooseSingleAd(isDone) {
    for (const attempt of listAttempts()) {
      attempt();
      if (await waitUntil(isDone)) return true;
    }
    return isDone();
  }

  function describe() {
    const nodes = sectionNodes();
    const outermost = nodes.filter((node) => !nodes.some((other) => other !== node && other.contains(node)));
    return `quantity section: ${outermost.map((node) => node.outerHTML).join('\n').slice(0, DETAILS_MAX) || 'not found'}`;
  }

  return { isShown: () => Boolean(document.querySelector(SINGLE_AD_INPUT)) || sectionNodes().length > 0, chooseSingleAd, describe };
})();
