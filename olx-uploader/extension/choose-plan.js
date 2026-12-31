(() => {
  const {
    isFreePlanButton, isNoPromotionButton, isConfirmNoPromotionButton, asksAboutPromotion,
    namesPayIfSold, isPayIfSoldCard, mentionsAd,
  } = globalThis.planRules;
  const PLAN_READY_MS = 2000;
  const PROMOTION_READY_MS = 800;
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

  function waitForButton(matches) {
    return new Promise((resolve) => {
      const observer = new MutationObserver(check);
      function check() {
        if (!findButton(matches)) return;
        observer.disconnect();
        resolve();
      }
      observer.observe(document.documentElement, { childList: true, subtree: true });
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

  async function pressOnce(step, button, text) {
    await send('ad-added');
    if (!await send('claim-step', { step })) return;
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

  async function start() {
    const request = await send('get-plan-request');
    if (!request) return;
    const isPastForm = request.isSent && !FORM_PATH.test(location.pathname);
    if (isPastForm || location.pathname.startsWith(PURCHASE_PATH)) await send('ad-added');
    if (request.payIfSold) choosePayIfSold(request.title);
    if (request.noPromotion) declinePromotion();
    if (request.confirmNoPromotion) confirmNoPromotion();
  }

  start();
})();
