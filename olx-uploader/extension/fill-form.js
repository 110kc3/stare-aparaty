const FIELD_WAIT_MS = 15000;
const CATEGORY_WAIT_MS = 5 * 60 * 1000;
const FORM_WAIT_MS = 30000;
const OPTIONAL_FIELD_WAIT_MS = 2000;
const NEGOTIABLE_LABEL = /negocjac/i;
const NEXT_LABEL = 'Dalej';
const SELECTORS = {
  title: '[data-testid="posting-title"]',
  description: '[data-testid="posting-description-text-area"], [data-testid="description-field-wrapper"], '
    + '[data-cy="description-field-wrapper"], [data-cy="posting-description-text"], #posting-description-text',
  price: '[data-testid="price-input"]',
  photoInput: '[data-testid="attach-photos-input"]',
  uploadedPhoto: '[data-cy="photo-icon"][data-testid^="PhotoItem"] img',
  category: '[data-testid="posting-select-category"], [data-testid="category-field-container"]',
  autoExtend: 'input#auto-extension, button#auto-extension, [role="switch"]#auto-extension',
  negotiable: 'input#nexus-input, button#nexus-input, input[id$="-arranged"], button[id$="-arranged"]',
  suggestedCategory: '[data-testid="posting-suggested-categories-item"]',
};

function editableIn(selector) {
  const node = document.querySelector(selector);
  if (!node) return null;
  return node.matches('input, textarea') ? node : node.querySelector('input, textarea');
}

function waitFor(find, timeoutMs) {
  return new Promise((resolve) => {
    const found = find();
    if (found) {
      resolve(found);
      return;
    }
    const finish = (result) => {
      observer.disconnect();
      clearTimeout(timer);
      resolve(result);
    };
    const observer = new MutationObserver(() => {
      const appeared = find();
      if (appeared) finish(appeared);
    });
    const timer = setTimeout(() => finish(null), timeoutMs);
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  });
}

function typeInto(field, value) {
  field.focus();
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  field.blur();
}

async function fillText(selector, value, timeoutMs = FIELD_WAIT_MS) {
  const field = await waitFor(() => editableIn(selector), timeoutMs);
  if (!field) return 'not found, fill it by hand';
  typeInto(field, value);
  return 'filled';
}

function findNextButton() {
  if (document.querySelector(SELECTORS.photoInput) || editableIn(SELECTORS.description)) return null;
  return [...document.querySelectorAll('button')]
    .find((button) => button.textContent.trim() === NEXT_LABEL && !button.disabled);
}

async function openFullForm() {
  const isFullForm = () => document.querySelector(SELECTORS.photoInput) || editableIn(SELECTORS.description);
  const ready = await waitFor(() => isFullForm() || findNextButton(), FIELD_WAIT_MS);
  if (!ready) return `click ${NEXT_LABEL} yourself`;
  findNextButton()?.click();
  return await waitFor(isFullForm, FORM_WAIT_MS) ? 'open' : `click ${NEXT_LABEL} yourself, then fill again`;
}

function isCategoryChosen(category) {
  return [...document.querySelectorAll(SELECTORS.category)].some((node) =>
    !node.querySelector(SELECTORS.suggestedCategory) && node.textContent.includes(category));
}

function findSuggestedCategory(category) {
  return [...document.querySelectorAll(SELECTORS.suggestedCategory)]
    .find((node) => node.textContent.includes(category));
}

async function pickCategory(category) {
  const found = await waitFor(() => isCategoryChosen(category) || findSuggestedCategory(category), FIELD_WAIT_MS);
  if (isCategoryChosen(category)) return `${category} already chosen, check it`;
  const suggestion = findSuggestedCategory(category);
  if (!found || !suggestion) return `choose Elektronika > Fotografia > ${category}`;
  suggestion.click();
  return `${category} chosen, check it`;
}

async function fetchPhoto(index) {
  const photo = await chrome.runtime.sendMessage({ type: 'get-photo', index });
  if (!photo) throw new Error('the ad list lost this photo');
  const bytes = Uint8Array.from(atob(photo.base64), (character) => character.charCodeAt(0));
  return new File([bytes], photo.name, { type: photo.type });
}

async function attachPhotos(photoCount) {
  if (document.querySelector(SELECTORS.uploadedPhoto)) return 'skipped, the form already has photos';
  const input = await waitFor(() => document.querySelector(SELECTORS.photoInput), FIELD_WAIT_MS);
  if (!input) return 'not found, add them by hand';
  const transfer = new DataTransfer();
  for (let index = 0; index < photoCount; index += 1) transfer.items.add(await fetchPhoto(index));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return `${photoCount} sent, wait for the upload`;
}

const findAutoExtend = () => document.querySelector(SELECTORS.autoExtend);

const findNegotiable = () => document.querySelector(SELECTORS.negotiable)
  ?? globalThis.deliveryForm.findToggle(NEGOTIABLE_LABEL);

async function setSwitch(find, wanted) {
  const toggle = await waitFor(find, wanted ? FIELD_WAIT_MS : OPTIONAL_FIELD_WAIT_MS);
  if (!toggle) return wanted ? 'switch not found, set it by hand' : 'switch not found, check that it is off';
  const isSet = () => globalThis.deliveryForm.isOn(find() ?? toggle) === wanted;
  if (globalThis.deliveryForm.isOn(toggle) === null) return 'state not readable, set it by hand';
  if (!isSet()) toggle.click();
  return await waitFor(isSet, FIELD_WAIT_MS) ? (wanted ? 'on' : 'off') : 'did not change, set it by hand';
}

function createPanel(ad) {
  const host = document.createElement('div');
  host.id = 'stare-aparaty-panel';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      section { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 320px; padding: 16px;
        font: 14px/1.5 system-ui, sans-serif; color: #1d2326; background: #fff; border: 1px solid #7f8c91; border-radius: 6px; }
      h2 { font-size: 15px; margin: 0 0 8px; }
      ul { margin: 8px 0; padding-left: 18px; }
      button { font: inherit; padding: 6px 12px; cursor: pointer; }
    </style>
    <section>
      <h2></h2>
      <p>If OLX asks about an unfinished ad, start a new one first.</p>
      <button type="button" id="fill">Fill this form</button>
      <button type="button" id="details">Copy delivery details</button>
      <ul></ul>
    </section>`;
  root.querySelector('h2').textContent = `${ad.id} — ${ad.title}`;
  document.body.append(host);
  return {
    button: root.querySelector('#fill'),
    detailsButton: root.querySelector('#details'),
    clear: () => root.querySelector('ul').replaceChildren(),
    report: (text) => {
      const line = document.createElement('li');
      line.textContent = text;
      root.querySelector('ul').append(line);
      return line;
    },
  };
}

async function runStep(panel, label, step) {
  const line = panel.report(`${label}: working…`);
  try {
    line.textContent = `${label}: ${await step()}`;
  } catch (error) {
    line.textContent = `${label}: failed (${error.message}), do it by hand`;
  }
}

async function fillForm(ad, panel) {
  panel.clear();
  await runStep(panel, 'Title', () => fillText(SELECTORS.title, ad.title));
  await runStep(panel, 'Form', openFullForm);
  await runStep(panel, 'Category', () => pickCategory(ad.category));
  await runStep(panel, 'Photos', () => attachPhotos(ad.photoCount));
  await runStep(panel, 'Description', () => fillText(SELECTORS.description, ad.description));
  await runStep(panel, 'Price', () => fillText(SELECTORS.price, String(ad.price), CATEGORY_WAIT_MS));
  await runStep(panel, 'Negotiable price', () => setSwitch(findNegotiable, ad.negotiable));
  await runStep(panel, 'Auto-extend', () => setSwitch(findAutoExtend, ad.autoExtend));
  await runStep(panel, 'Delivery', () => globalThis.deliveryForm.fill(ad.delivery));
  panel.report('You: set the condition and location, and check the delivery');
  panel.report('You: check any fee, then publish');
}

async function start() {
  const ad = await chrome.runtime.sendMessage({ type: 'get-ad' });
  if (!ad) return;
  const panel = createPanel(ad);
  panel.button.addEventListener('click', async () => {
    panel.button.disabled = true;
    await fillForm(ad, panel);
    panel.button.disabled = false;
  });
  panel.detailsButton.addEventListener('click', () => runStep(panel, 'Delivery details', async () => {
    await navigator.clipboard.writeText(globalThis.deliveryForm.describe());
    return 'copied, paste them to Claude';
  }));
}

start();
