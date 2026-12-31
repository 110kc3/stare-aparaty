(() => {
  const { isFreePlanButton, namesPayIfSold, isPayIfSoldCard, mentionsAd } = globalThis.planRules;
  const PAGE_READY_MS = 1500;
  const NOTICE_STYLE = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:320px;padding:16px;'
    + 'font:14px/1.5 system-ui,sans-serif;color:#1d2326;background:#fff;border:1px solid #7f8c91;border-radius:6px';

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function findFreePlanButton() {
    return [...document.querySelectorAll('button, a, [role="button"]')]
      .find((button) => isFreePlanButton(button.textContent) && !button.disabled);
  }

  function cardAround(button) {
    let card = button.parentElement;
    while (card && !namesPayIfSold(card.textContent)) card = card.parentElement;
    return card;
  }

  function waitForFreePlanButton() {
    return new Promise((resolve) => {
      const observer = new MutationObserver(check);
      function check() {
        if (!findFreePlanButton()) return;
        observer.disconnect();
        resolve();
      }
      observer.observe(document.documentElement, { childList: true, subtree: true });
      check();
    });
  }

  function notify(text) {
    const notice = document.createElement('div');
    notice.id = 'stare-aparaty-plan';
    notice.setAttribute('role', 'status');
    notice.style.cssText = NOTICE_STYLE;
    notice.textContent = text;
    document.body.append(notice);
  }

  async function start() {
    const request = await chrome.runtime.sendMessage({ type: 'get-plan-request' });
    if (!request) return;
    await waitForFreePlanButton();
    await pause(PAGE_READY_MS);
    const button = findFreePlanButton();
    if (!button) return;
    if (!mentionsAd(document.body.innerText, request.title)) {
      notify('This page is for an ad with a different title. Choose the ad type yourself.');
      return;
    }
    if (!isPayIfSoldCard(cardAround(button)?.textContent ?? '')) {
      notify('The page looks different than expected. Choose the ad type yourself.');
      return;
    }
    await chrome.runtime.sendMessage({ type: 'plan-chosen' });
    notify('Chose „Zapłać, jeśli sprzedasz” (0 zł now). If this page stays open, click the button yourself.');
    button.click();
  }

  start();
})();
