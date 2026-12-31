globalThis.deliveryForm = (() => {
  const { DELIVERY, carrierOf, sizeOf, enablesDelivery } = globalThis.deliveryRules;
  const SECTION_WAIT_MS = 15000;
  const OPTIONS_WAIT_MS = 5000;
  const CHANGE_WAIT_MS = 4000;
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

  function carrierGroups() {
    const groups = new Map();
    for (const option of options(TOGGLES)) {
      const carrier = carrierOf(option.label);
      if (carrier) groups.set(carrier, [...(groups.get(carrier) ?? []), option]);
    }
    return groups;
  }

  const isCarrierOn = (carrier) => (carrierGroups().get(carrier) ?? []).some(({ on }) => on);
  const isDisabled = ({ control }) => control.disabled || control.getAttribute('aria-disabled') === 'true';

  async function switchCarrier(carrier, wanted) {
    const hasChanged = () => isCarrierOn(carrier) === wanted;
    const candidates = () => (carrierGroups().get(carrier) ?? []).filter((option) => wanted || option.on);
    await poll(() => hasChanged() || candidates().some((option) => !isDisabled(option)), OPTIONS_WAIT_MS);
    const targets = (option) => [option.control, option.control.labels?.[0], option.control.parentElement].filter(Boolean);
    const attempts = Math.max(0, ...candidates().map((option) => targets(option).length)) * candidates().length;
    for (let attempt = 0; attempt < attempts && !hasChanged(); attempt += 1) {
      const nodes = candidates().flatMap(targets);
      nodes[attempt % nodes.length]?.click();
      await poll(hasChanged, CHANGE_WAIT_MS);
    }
    return hasChanged();
  }

  async function setCarriers(wanted) {
    const isWantedAvailable = () => [...carrierGroups().keys()].some((carrier) => wanted.includes(carrier));
    if (!await poll(isWantedAvailable, OPTIONS_WAIT_MS)) return `${wanted.join(', ')} not found, carriers not changed`;
    const available = [...carrierGroups().keys()];
    const wantedFirst = [...available.filter((carrier) => wanted.includes(carrier)),
      ...available.filter((carrier) => !wanted.includes(carrier))];
    for (const carrier of wantedFirst) {
      if (!await switchCarrier(carrier, wanted.includes(carrier))) return `could not change ${carrier}, check the carriers`;
    }
    const wrong = available.find((carrier) => isCarrierOn(carrier) !== wanted.includes(carrier));
    return wrong ? `could not change ${wrong}, check the carriers` : `only ${available.filter(isCarrierOn).join(', ')}`;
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
