globalThis.adDetails = (() => {
  const CONDITION_LABELS = { used: 'Używane', damaged: 'Uszkodzone', new: 'Nowe' };
  const CONDITION_FIELD = /^Stan\s*\*?$/i;
  const CONDITION_FIELD_NODE = '[data-cy="parameters.state"], [data-testid="field-parameters.state"]';
  const OPENERS = '[role="combobox"], input, button, [tabindex="0"]';
  const OPTIONS = '[role="option"]';
  const OPEN_WAIT_MS = 1500;
  const DESCRIPTION_MAX = 1500;
  const LOCATION_INPUT = '[data-cy="location-search-input"], [data-testid="autosuggest-location-search-input"]';
  const LOCATION_OPTION = '[id^="location-option-"], [id*="-option-"], [data-testid="location-list"] li';
  const PERSON_INPUT = 'input[name="person"]';
  const WAIT_MS = 10000;
  const POLL_MS = 250;

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();

  async function poll(find, timeoutMs = WAIT_MS) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > deadline) return null;
      await pause(POLL_MS);
    }
  }

  function press(node) {
    node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    node.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    node.click();
  }

  function conditionField() {
    const marked = document.querySelector(CONDITION_FIELD_NODE);
    if (marked) return marked;
    let field = [...document.querySelectorAll('label, legend, p, span, h3, h4')]
      .find((node) => CONDITION_FIELD.test(textOf(node)));
    while (field && field !== document.body && !field.querySelector(OPENERS)) field = field.parentElement;
    return field && field !== document.body ? field : null;
  }

  const conditionButton = (condition) => document.querySelector(
    `[data-testid="parameters.state_${condition}_active"], [data-testid="parameters.state_${condition}_unactive"]`);
  const isActiveButton = (node) => Boolean(node?.dataset.testid.endsWith('_active'));

  const visibleOptions = () => [...document.querySelectorAll(OPTIONS)];
  const optionFor = (label) => visibleOptions().find((node) => textOf(node).startsWith(label)) ?? null;

  function showsChoice(label) {
    const field = conditionField();
    if (!field) return false;
    if ([...field.querySelectorAll('input')].some((input) => input.value === label)) return true;
    return !field.querySelector(OPTIONS) && textOf(field).includes(label);
  }

  function openWithKeyboard(node) {
    node.focus();
    node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
  }

  async function openConditionList(field) {
    const openers = [...field.querySelectorAll(OPENERS)];
    const attempts = [
      ...openers.map((opener) => () => opener.click()),
      ...openers.map((opener) => () => press(opener)),
      ...openers.map((opener) => () => openWithKeyboard(opener)),
    ];
    for (const attempt of attempts) {
      if (visibleOptions().length > 0) return true;
      attempt();
      if (await poll(() => visibleOptions().length > 0, OPEN_WAIT_MS)) return true;
    }
    return false;
  }

  async function chooseConditionButton(condition, label) {
    const node = conditionButton(condition);
    if (!isActiveButton(node)) (node.querySelector('button') ?? node).click();
    const chosen = await poll(() => isActiveButton(conditionButton(condition)));
    return { ok: Boolean(chosen), text: chosen ? label : `${label} was not accepted, choose it` };
  }

  async function setCondition(condition) {
    const label = CONDITION_LABELS[condition];
    if (!await poll(() => conditionButton(condition) || conditionField())) {
      return { ok: false, text: `field not found, choose ${label}` };
    }
    if (conditionButton(condition)) return chooseConditionButton(condition, label);
    if (showsChoice(label)) return { ok: true, text: label };
    if (!await openConditionList(conditionField())) return { ok: false, text: `the list did not open, choose ${label}` };
    const option = await poll(() => optionFor(label));
    if (!option) {
      const available = visibleOptions().map(textOf).join(', ');
      return { ok: false, text: `${label} is not in the list (${available}), choose the condition` };
    }
    option.click();
    const chosen = await poll(() => showsChoice(label));
    return { ok: Boolean(chosen), text: chosen ? label : `${label} was not accepted, choose it` };
  }

  function describeCondition() {
    return `condition field: ${conditionField()?.outerHTML.slice(0, DESCRIPTION_MAX) ?? 'not found'}`;
  }

  async function setLocation(location) {
    const input = await poll(() => document.querySelector(LOCATION_INPUT));
    if (!input) return { ok: false, text: 'field not found, check it' };
    await pause(POLL_MS * 2);
    if (input.value.trim()) return { ok: true, text: `${input.value.trim()} (from OLX)` };
    if (!location) return { ok: false, text: 'empty, choose it or add it in the settings' };
    input.focus();
    input.value = location;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const option = await poll(() => [...document.querySelectorAll(LOCATION_OPTION)]
      .find((node) => textOf(node).toLowerCase().includes(location.toLowerCase())));
    if (!option) return { ok: false, text: `${location} is not in the list, choose it` };
    press(option);
    const chosen = await poll(() => !document.contains(option) && document.querySelector(LOCATION_INPUT)?.value.trim());
    return chosen ? { ok: true, text: chosen } : { ok: false, text: 'was not accepted, choose it' };
  }

  function checkContact() {
    const person = document.querySelector(PERSON_INPUT);
    if (person && !person.value.trim()) return { ok: false, text: 'the name is empty, fill it' };
    return { ok: true, text: 'filled by OLX' };
  }

  return { setCondition, setLocation, checkContact, describeCondition };
})();
