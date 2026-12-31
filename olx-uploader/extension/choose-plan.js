(() => {
  const {
    isFreePlanButton, isNoPromotionButton, isConfirmNoPromotionButton, asksAboutPromotion,
    namesPayIfSold, isPayIfSoldCard, mentionsAd, reportsProblem,
  } = globalThis.planRules;
  const PLAN_READY_MS = 2000;
  const PROMOTION_READY_MS = 800;
  const CLOSE_CHECK_MS = 1500;
  const CHECKS_BEFORE_CLOSE = 3;
  const PURCHASE_PATH = '/purchase/';
  const FORM_PATH = /^\/(adding|nowe-ogloszenie)\//;
  const BUTTONS = 'button, a, [role="button"], [role="radio"], label';
  const NOTICE_STYLE = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:320px;padding:16px;'
    + 'font:14px/1.5 system-ui,sans-serif;color:#1d2326;background:#fff;border:1px solid #7f8c91;border-radius:6px';

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const send = (type, details = {}) => chrome.runtime.sendMessage({ type, ...details });

  function findButton(matches) {
    return [...document.querySelectorAll(BUTTONS)]
      .find((button) => matches(button.textContent) && !button.disabled) ?? null;
  }

  const waitForButton = (matches) => waitForPage(() => findButton(matches));

  function waitForPage(isReady) {
    return new Promise((resolve) => {
      const observer = new MutationObserver(check);
      function check() {
        if (!isReady()) return;
        observer.disconnect();
        resolve();
      }
      observer.observe(document.documentElement, {
        childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled'],
      });
      check();
    });
  }

  function cardAround(button) {
    let card = button.parentElement;
    while (card && !namesPayIfSold(card.textContent)) card = card.parentElement;
    return card;
  }

  function notify(text) {
    const notice = document.querySelector('#stare-aparaty-plan') ?? document.createElement('div');
    notice.id = 'stare-aparaty-plan';
    notice.setAttribute('role', 'status');
    notice.style.cssText = NOTICE_STYLE;
    notice.textContent = text;
    document.body.append(notice);
  }

  function offerDetails() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy details for Claude';
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(globalThis.planQuantity.describe());
      button.textContent = 'Copied';
    });
    document.querySelector('#stare-aparaty-plan').append(document.createElement('br'), button);
  }

  async function chooseSingleAd(title) {
    const { isShown, chooseSingleAd: choose } = globalThis.planQuantity;
    const hasFreePlan = () => Boolean(findButton(isFreePlanButton));
    await waitForPage(() => hasFreePlan() || isShown());
    await pause(PLAN_READY_MS);
    if (hasFreePlan() || !mentionsAd(document.body.innerText, title)) return;
    notify('Choosing 1 ad…');
    if (await choose(hasFreePlan)) return;
    notify('Could not choose 1 ad. Copy the details first, then click 1 yourself. The rest continues automatically.');
    offerDetails();
  }

  async function pressOnce(step, button, text) {
    await send('ad-added');
    if (!await send('claim-step', { step, path: location.pathname })) return;
    notify(`${text} If this page stays open, finish it yourself.`);
    button.click();
  }

  async function choosePayIfSold(title) {
    await waitForButton(isFreePlanButton);
    await pause(PLAN_READY_MS);
    const button = findButton(isFreePlanButton);
    if (!button) return;
    if (!mentionsAd(document.body.innerText, title)) {
      notify('This page is for an ad with a different title. Choose the ad type yourself.');
      return;
    }
    if (!isPayIfSoldCard(cardAround(button)?.textContent ?? '')) {
      notify('The page looks different than expected. Choose the ad type yourself.');
      return;
    }
    await pressOnce('plan', button, 'Chose „Zapłać, jeśli sprzedasz” (0 zł now).');
  }

  async function declinePromotion() {
    await waitForButton(isNoPromotionButton);
    await pause(PROMOTION_READY_MS);
    const button = findButton(isNoPromotionButton);
    if (button) await pressOnce('promotion', button, 'Chose „Nie promuj”.');
  }

  async function confirmNoPromotion() {
    await waitForButton(isConfirmNoPromotionButton);
    await pause(PROMOTION_READY_MS);
    const button = findButton(isConfirmNoPromotionButton);
    if (button && asksAboutPromotion(document.body.textContent)) {
      await pressOnce('promotion-confirmation', button, 'Confirmed „Tak, rezygnuję”.');
    }
  }

  async function closeWhenPublished() {
    let checks = 0;
    let lastPath = location.pathname;
    while (checks < CHECKS_BEFORE_CLOSE) {
      await pause(CLOSE_CHECK_MS);
      const isFinished = lastPath === location.pathname
        && document.readyState === 'complete'
        && !reportsProblem(document.body.innerText)
        && await send('is-finished', { path: location.pathname });
      checks = isFinished ? checks + 1 : 0;
      lastPath = location.pathname;
    }
    await send('close-tab');
  }

  async function start() {
    const request = await send('get-plan-request');
    if (!request) return;
    const isPastForm = request.isSent && !FORM_PATH.test(location.pathname);
    if (isPastForm || location.pathname.startsWith(PURCHASE_PATH)) await send('ad-added');
    if (request.payIfSold) {
      chooseSingleAd(request.title);
      choosePayIfSold(request.title);
    }
    if (request.noPromotion) declinePromotion();
    if (request.confirmNoPromotion) confirmNoPromotion();
    if (request.closeTab) closeWhenPublished();
  }

  start();
})();
