globalThis.publishAd = async () => {
  const PUBLISH_BUTTON = '[data-testid="submit-btn"]';
  const BUTTON_WAIT_MS = 60000;
  const LEAVE_WAIT_MS = 45000;
  const POLL_MS = 500;
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function poll(find, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const found = find();
      if (found) return found;
      await pause(POLL_MS);
    }
    return null;
  }

  const readyButton = () => {
    const button = document.querySelector(PUBLISH_BUTTON);
    return button && !button.disabled ? button : null;
  };
  const button = await poll(readyButton, BUTTON_WAIT_MS);
  if (!button) return { ok: false, text: 'the publish button is not active, check the form' };
  const formPath = location.pathname;
  if (!await chrome.runtime.sendMessage({ type: 'publish-started' })) {
    return { ok: false, text: 'this form was already sent once, publish it yourself' };
  }
  button.click();
  const left = await poll(() => location.pathname !== formPath || !document.querySelector(PUBLISH_BUTTON), LEAVE_WAIT_MS);
  if (!left) return { ok: false, text: 'OLX did not accept the form, check the red fields and publish it yourself' };
  await chrome.runtime.sendMessage({ type: 'ad-added' });
  return { ok: true, text: 'sent' };
};
