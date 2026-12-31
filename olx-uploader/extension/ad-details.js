globalThis.adDetails = (() => {
  const CONDITION_LABELS = { used: 'Używane', damaged: 'Uszkodzone', new: 'Nowe' };
  const CONDITION_FIELD = /^Stan\s*\*?$/i;
  const CHOICES = 'button, [role="button"], [role="radio"], [role="option"], label';
  const OPENERS = '[role="combobox"], button, input, [tabindex="0"]';
  const LOCATION_INPUT = '[data-cy="location-search-input"], [data-testid="autosuggest-location-search-input"]';
  const LOCATION_OPTION = '[id^="location-option-"], [id*="-option-"], [data-testid="location-list"] li';
  const PERSON_INPUT = 'input[name="person"]';
  const WAIT_MS = 10000;
  const POLL_MS = 250;

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();

  async function poll(find) {
    const deadline = Date.now() + WAIT_MS;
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
    let field = [...document.querySelectorAll('label, legend, p, span, h3, h4')]
      .find((node) => CONDITION_FIELD.test(textOf(node)));
    while (field && field !== document.body && !field.querySelector(OPENERS)) field = field.parentElement;
    return field && field !== document.body ? field : null;
  }

  function choiceIn(scope, label) {
    return [...scope.querySelectorAll(CHOICES)].find((node) => textOf(node) === label) ?? null;
  }

  function showsChoice(field, label) {
    const opener = field.querySelector(OPENERS);
    return textOf(opener) === label || opener.value === label;
  }

  function isChosen(choice) {
    const input = choice.control ?? choice.querySelector('input');
    return globalThis.deliveryForm.isOn(input ?? choice) !== false;
  }

  async function setCondition(condition) {
    const label = CONDITION_LABELS[condition];
    const field = await poll(conditionField);
    if (!field) return { ok: false, text: `field not found, choose ${label}` };
    const visibleChoice = choiceIn(field, label);
    if (visibleChoice && field.querySelectorAll(OPENERS).length > 1) {
      press(visibleChoice);
      await pause(POLL_MS);
      const chosen = isChosen(choiceIn(conditionField(), label));
      return { ok: chosen, text: chosen ? label : `${label} was not accepted, choose it` };
    }
    if (showsChoice(field, label)) return { ok: true, text: label };
    press(field.querySelector(OPENERS));
    const option = await poll(() => [...document.querySelectorAll('[role="option"]')]
      .find((node) => textOf(node) === label));
    if (!option) return { ok: false, text: `${label} is not in the list, choose the condition` };
    press(option);
    const chosen = Boolean(await poll(() => showsChoice(conditionField(), label)));
    return { ok: chosen, text: chosen ? label : `${label} was not accepted, choose it` };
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

  return { setCondition, setLocation, checkContact };
})();
