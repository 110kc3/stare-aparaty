globalThis.planRules = (() => {
  const FREE_PLAN_BUTTON = /^Wybierz i dodaj ogłoszenie\s*\(\s*0(?:[.,]00)?\s*zł\s*\)$/i;
  const NO_PROMOTION_BUTTON = /^(?:Nie promuj|(?:Dodaj )?bez promowania)(?:\s*\(\s*0(?:[.,]00)?\s*zł\s*\))?$/i;
  const CONFIRM_NO_PROMOTION_BUTTON = /^Tak, rezygnuję$/i;
  const ASKS_ABOUT_PROMOTION = /Rezygnujesz z promowania/i;
  const PROBLEM = /nie udało się|coś poszło nie tak|wystąpił błąd|spróbuj ponownie|płatność odrzucona/i;
  const PAY_IF_SOLD = /Zapłać,? jeśli sprzedasz/i;
  const PAID_PER_DAY = /dziennie/i;

  const normalize = (text) => text.replace(/\s+/g, ' ').trim();
  const isFreePlanButton = (text) => FREE_PLAN_BUTTON.test(normalize(text));
  const isNoPromotionButton = (text) => NO_PROMOTION_BUTTON.test(normalize(text));
  const isConfirmNoPromotionButton = (text) => CONFIRM_NO_PROMOTION_BUTTON.test(normalize(text));
  const asksAboutPromotion = (text) => ASKS_ABOUT_PROMOTION.test(normalize(text));
  const namesPayIfSold = (text) => PAY_IF_SOLD.test(normalize(text));
  const isPayIfSoldCard = (text) => namesPayIfSold(text) && !PAID_PER_DAY.test(text);
  const reportsProblem = (text) => PROBLEM.test(normalize(text));
  const mentionsAd = (pageText, title) => normalize(pageText).includes(normalize(title));

  return {
    isFreePlanButton, isNoPromotionButton, isConfirmNoPromotionButton, asksAboutPromotion,
    namesPayIfSold, isPayIfSoldCard, mentionsAd, reportsProblem,
  };
})();
