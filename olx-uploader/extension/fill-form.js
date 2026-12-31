const FIELD_WAIT_MS = 15000;
const CATEGORY_WAIT_MS = 5 * 60 * 1000;
const FORM_WAIT_MS = 30000;
const UPLOAD_WAIT_MS = 3 * 60 * 1000;
const DRAFT_WAIT_MS = 5 * 60 * 1000;
const DRAFT_CHECK_MS = 2000;
const DRAFT_ANSWER = /^Nie\b/i;
const OPTIONAL_FIELD_WAIT_MS = 2000;
const NEGOTIABLE_LABEL = /negocjac/i;
const NEXT_LABEL = 'Dalej';
const SELECTORS = {
  title: '[data-testid="posting-title"]',
  description: '[data-testid="posting-description-text-area"], [data-testid="description-field-wrapper"], '
    + '[data-cy="description-field-wrapper"], [data-cy="posting-description-text"], #posting-description-text',
  price: '[data-testid="price-input"]',
  photoInput: '[data-testid="attach-photos-input"]',
  failedPhoto: '[data-testid="photo-icon-error"]',
  uploadedPhoto: '[data-cy="photo-icon"][data-testid^="PhotoItem"] img',
  category: '[data-testid="posting-select-category"], [data-testid="category-field-container"]',
  autoExtend: 'input#auto-extension, button#auto-extension, [role="switch"]#auto-extension',
  negotiable: 'input#nexus-input, button#nexus-input, input[id$="-arranged"], button[id$="-arranged"]',
  suggestedCategory: '[data-testid="posting-suggested-categories-item"]',
};

const done = (text) => ({ ok: true, text });
const byHand = (text) => ({ ok: false, text });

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
  if (!field) return byHand('not found, fill it by hand');
  typeInto(field, value);
  return editableIn(selector)?.value === value ? done('filled') : byHand('the form changed the text, check it');
}

function findNextButton() {
  if (document.querySelector(SELECTORS.photoInput) || editableIn(SELECTORS.description)) return null;
  return [...document.querySelectorAll('button')]
    .find((button) => button.textContent.trim() === NEXT_LABEL && !button.disabled);
}

async function openFullForm() {
  const isFullForm = () => document.querySelector(SELECTORS.photoInput) || editableIn(SELECTORS.description);
  const ready = await waitFor(() => isFullForm() || findNextButton(), FIELD_WAIT_MS);
  if (!ready) return byHand(`click ${NEXT_LABEL} yourself`);
  findNextButton()?.click();
  return await waitFor(isFullForm, FORM_WAIT_MS) ? done('open') : byHand(`click ${NEXT_LABEL} yourself, then fill again`);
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
  if (isCategoryChosen(category)) return done(`${category} already chosen`);
  const suggestion = findSuggestedCategory(category);
  if (!found || !suggestion) return byHand(`choose Elektronika > Fotografia > ${category}`);
  suggestion.click();
  const chosen = await waitFor(() => isCategoryChosen(category), FIELD_WAIT_MS);
  return chosen ? done(`${category} chosen`) : byHand(`check that ${category} is chosen`);
}

async function fetchPhoto(index) {
  const photo = await chrome.runtime.sendMessage({ type: 'get-photo', index });
  if (!photo) throw new Error('the ad list lost this photo');
  const bytes = Uint8Array.from(atob(photo.base64), (character) => character.charCodeAt(0));
  return new File([bytes], photo.name, { type: photo.type });
}

async function attachPhotos(photoCount) {
  if (document.querySelector(SELECTORS.uploadedPhoto)) return byHand('skipped, the form already has photos, check them');
  const input = await waitFor(() => document.querySelector(SELECTORS.photoInput), FIELD_WAIT_MS);
  if (!input) return byHand('not found, add them by hand');
  const transfer = new DataTransfer();
  for (let index = 0; index < photoCount; index += 1) transfer.items.add(await fetchPhoto(index));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  const uploaded = await waitFor(() => document.querySelector(SELECTORS.failedPhoto)
    || document.querySelectorAll(SELECTORS.uploadedPhoto).length === photoCount, UPLOAD_WAIT_MS);
  if (!uploaded || document.querySelector(SELECTORS.failedPhoto)) return byHand('some photos did not upload, check them');
  return done(`${photoCount} uploaded`);
}

function findDraftQuestion() {
  return [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].find((dialog) =>
    /ogłoszeni/i.test(dialog.textContent)
    && [...dialog.querySelectorAll('button')].some((button) => DRAFT_ANSWER.test(button.textContent.trim())));
}

async function waitForDraftAnswer() {
  if (!await waitFor(findDraftQuestion, DRAFT_CHECK_MS)) return done('no unfinished ad');
  return await waitFor(() => !findDraftQuestion(), DRAFT_WAIT_MS)
    ? done('answered')
    : byHand('OLX asks about an unfinished ad, answer it and fill again');
}

const findAutoExtend = () => document.querySelector(SELECTORS.autoExtend);

const findNegotiable = () => document.querySelector(SELECTORS.negotiable)
  ?? globalThis.deliveryForm.findToggle(NEGOTIABLE_LABEL);

async function setSwitch(find, wanted) {
  const toggle = await waitFor(find, wanted ? FIELD_WAIT_MS : OPTIONAL_FIELD_WAIT_MS);
  if (!toggle) return wanted ? byHand('switch not found, set it by hand') : done('switch not found, left as it is');
  const isSet = () => globalThis.deliveryForm.isOn(find() ?? toggle) === wanted;
  if (globalThis.deliveryForm.isOn(toggle) === null) return byHand('state not readable, set it by hand');
  if (!isSet()) toggle.click();
  return await waitFor(isSet, FIELD_WAIT_MS) ? done(wanted ? 'on' : 'off') : byHand('did not change, set it by hand');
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
      <p>If OLX asks about an unfinished ad, answer it. Choose “Nie” to start a new ad.</p>
      <button type="button" id="fill">Fill this form</button>
      <button type="button" id="details">Copy details for Claude</button>
      <ul></ul>
    </section>`;
  root.querySelector('h2').textContent = `${ad.id} — ${ad.title}`;
  document.body.append(host);
  return {
    button: root.querySelector('#fill'),
    detailsButton: root.querySelector('#details'),
    clear: () => root.querySelector('ul').replaceChildren(),
    lines: () => [...root.querySelectorAll('li')].map((line) => line.textContent),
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
    const { ok, text } = await step();
    line.textContent = `${ok ? '✓' : '✗'} ${label}: ${text}`;
    return ok;
  } catch (error) {
    line.textContent = `✗ ${label}: failed (${error.message}), do it by hand`;
    return false;
  }
}

function fillSteps(ad) {
  const { adDetails, deliveryForm } = globalThis;
  return [
    ['Unfinished ad', waitForDraftAnswer],
    ['Title', () => fillText(SELECTORS.title, ad.title)],
    ['Form', openFullForm],
    ['Category', () => pickCategory(ad.category)],
    ['Photos', () => attachPhotos(ad.photoCount)],
    ['Description', () => fillText(SELECTORS.description, ad.description)],
    ['Price', () => fillText(SELECTORS.price, String(ad.price), CATEGORY_WAIT_MS)],
    ['Negotiable price', () => setSwitch(findNegotiable, ad.negotiable)],
    ['Condition', () => adDetails.setCondition(ad.condition)],
    ['Auto-extend', () => setSwitch(findAutoExtend, ad.autoExtend)],
    ['Location', () => adDetails.setLocation(ad.location)],
    ['Contact', async () => adDetails.checkContact()],
    ['Delivery', () => deliveryForm.fill(ad.delivery)],
  ];
}

function isTextUnchanged(ad) {
  return editableIn(SELECTORS.title)?.value === ad.title
    && editableIn(SELECTORS.description)?.value === ad.description
    && editableIn(SELECTORS.price)?.value.replace(/\s/g, '') === String(ad.price);
}

async function fillForm(ad, panel) {
  panel.clear();
  const failed = [];
  for (const [label, step] of fillSteps(ad)) {
    if (!await runStep(panel, label, step)) failed.push(label);
  }
  if (!isTextUnchanged(ad)) failed.push('Title, description or price changed');
  return failed;
}

async function fillAndReport(ad, panel) {
  const failed = await fillForm(ad, panel);
  if (failed.length > 0) {
    panel.report(`Not published. Check: ${failed.join(', ')}. Then publish it yourself.`);
    panel.report('To get this fixed, click Copy details for Claude before you change the form, and paste the text.');
  } else if (ad.isAutomatic) await runStep(panel, 'Publish', globalThis.publishAd);
  else panel.report('Ready. Check the form, then publish it yourself.');
}

async function start() {
  const ad = await chrome.runtime.sendMessage({ type: 'get-ad' });
  if (!ad) return;
  const panel = createPanel(ad);
  const fillOnce = async (request) => {
    panel.button.disabled = true;
    await fillAndReport(request, panel);
    panel.button.disabled = false;
  };
  panel.button.addEventListener('click', () => fillOnce({ ...ad, isAutomatic: false }));
  panel.detailsButton.addEventListener('click', () => runStep(panel, 'Details', async () => {
    await navigator.clipboard.writeText([
      ...panel.lines(), globalThis.adDetails.describeCondition(), globalThis.deliveryForm.describe(),
    ].join('\n'));
    return done('copied, paste them to Claude');
  }));
  if (ad.isAutomatic) await fillOnce(ad);
}

start();
