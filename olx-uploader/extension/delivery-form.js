globalThis.deliveryForm = (() => {
  const { DELIVERY, carrierOf, sizeOf, enablesDelivery } = globalThis.deliveryRules;
  const SECTION_WAIT_MS = 15000;
  const OPTIONS_WAIT_MS = 5000;
  const POLL_MS = 250;
  const LABEL_MAX = 160;
  const TOGGLES = 'input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], [role="radio"]';
  const CONTROLS = `${TOGGLES}, button`;
  const OTHER_FIELDS = [
    'textarea', 'input[type="file"]', '[data-testid="posting-title"]', '[data-testid="price-input"]',
    '[data-testid="category-field-container"]', '[data-testid="posting-select-category"]',
    '[data-testid="location-widget"]', '[data-cy="location-search-input"]', '[data-testid="posting-preview"]',
    'input[name="person"]', 'input[name="phone"]',
  ].join(', ');

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function poll(find, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > deadline) return null;
      await pause(POLL_MS);
    }
  }

  function sectionAround(node) {
    let section = node;
    while (section.parentElement && section.parentElement !== document.body
      && !section.parentElement.querySelector(OTHER_FIELDS)) section = section.parentElement;
    return section;
  }

  function findSection() {
    return [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, span, div, label, legend, strong')]
      .filter((node) => node.childElementCount === 0 && DELIVERY.test(node.textContent)
        && !node.closest('header, footer, nav'))
      .map(sectionAround)
      .find((section) => section.querySelector(TOGGLES)) ?? null;
  }

  function scopes() {
    return [findSection(), ...document.querySelectorAll('[role="dialog"]')].filter(Boolean);
  }

  function spacedText(node) {
    if (!node) return '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) parts.push(walker.currentNode.textContent);
    return parts.join(' ');
  }

  function labelOf(control) {
    const labelledBy = (control.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)
      .map((id) => spacedText(document.getElementById(id))).join(' ');
    const direct = [spacedText(control.labels?.[0]), control.getAttribute('aria-label'), labelledBy, spacedText(control)]
      .find((text) => text?.trim());
    let label = direct ?? '';
    let parent = control.parentElement;
    while (!label.trim() && parent && parent.querySelectorAll(CONTROLS).length === 1) {
      label = spacedText(parent);
      parent = parent.parentElement;
    }
    return label.replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
  }

  function isOn(control) {
    if (control.matches('input')) return control.checked;
    const state = ['aria-checked', 'aria-pressed', 'aria-selected']
      .map((name) => control.getAttribute(name)).find((value) => value !== null);
    return state === undefined ? null : state === 'true';
  }

  function options(selector) {
    const controls = scopes().flatMap((scope) => [...scope.querySelectorAll(selector)]);
    return [...new Set(controls)].map((control) => ({ control, label: labelOf(control), on: isOn(control) }));
  }

  function findToggle(pattern) {
    return [...document.querySelectorAll(TOGGLES)].find((control) => pattern.test(labelOf(control))) ?? null;
  }

  async function press({ control }) {
    control.click();
    await pause(POLL_MS);
  }

  async function enable() {
    const find = () => options(TOGGLES).find(({ label }) => enablesDelivery(label));
    const toggle = find();
    if (!toggle) return 'switch not found';
    if (toggle.on === false) await press(toggle);
    return find()?.on === false ? 'switch did not turn on' : 'on';
  }

  async function chooseSize(size) {
    const find = () => options(CONTROLS).find(({ label }) => sizeOf(label) === size);
    const option = await poll(find, OPTIONS_WAIT_MS);
    if (!option) return `size ${size} not found`;
    if (!option.on) await press(option);
    return find()?.on ? `size ${size}` : `size ${size} clicked, check it`;
  }

  const carrierOptions = () => options(TOGGLES)
    .map((option) => ({ ...option, carrier: carrierOf(option.label) }))
    .filter(({ carrier }) => carrier);

  async function setCarriers(wanted) {
    const isWanted = ({ carrier }) => wanted.includes(carrier);
    const available = await poll(() => (carrierOptions().some(isWanted) ? carrierOptions() : null), OPTIONS_WAIT_MS);
    if (!available) return `${wanted.join(', ')} not found, carriers not changed`;
    const isWrong = (option) => option.on !== null && option.on !== isWanted(option);
    const nextWrong = () => carrierOptions().find((option) => isWanted(option) && isWrong(option))
      ?? carrierOptions().find((option) => option.control.getAttribute('type') !== 'radio' && isWrong(option));
    for (let attempt = 0; attempt < available.length && nextWrong(); attempt += 1) await press(nextWrong());
    if (nextWrong()) return `could not change ${nextWrong().carrier}, check the carriers`;
    const chosen = carrierOptions().filter(({ on }) => on).map(({ carrier }) => carrier);
    return chosen.length > 0 ? `only ${[...new Set(chosen)].join(', ')}` : 'check the carriers';
  }

  async function fill({ enabled, parcelSize, carriers }) {
    if (!enabled) return { ok: true, text: 'not changed, off in the settings' };
    if (!await poll(findSection, SECTION_WAIT_MS)) return { ok: false, text: 'section not found, set it by hand' };
    const results = [await enable(), await chooseSize(parcelSize), await setCarriers(carriers)];
    const ok = results[0] === 'on' && results[1] === `size ${parcelSize}` && results[2].startsWith('only ');
    return { ok, text: results.join('; ') };
  }

  function describe() {
    const found = findSection();
    const controls = found ? options(`${CONTROLS}, select`) : [...document.querySelectorAll(TOGGLES)]
      .map((control) => ({ control, label: labelOf(control), on: isOn(control) }));
    const lines = controls.map(({ control, label, on }) => [
      control.tagName.toLowerCase(), control.getAttribute('type'), control.getAttribute('role'),
      control.dataset.testid ?? control.dataset.cy, `on=${on}`, `"${label}"`,
    ].filter(Boolean).join(' '));
    return [`delivery section ${found ? 'found' : 'not found'}`, ...lines].join('\n');
  }

  return { fill, describe, isOn, findToggle };
})();
