/* U2 (docs/design/ux-audit-2026-11.md): birinchi kirish - bitta savol, qolgani keyin.
   - Tarif oynasi birinchi kirishda chiqmaydi: Sinov birinchi savolda serverning o'zida boshlanadi (tariff-ledger
     resolveEntitlement: muddati yo'q, bir martalik). Oyna faqat Sinov ishlatib bo'lingan / mavjud bo'lmaganda majburiy.
   - Hali hech narsasi yo'q odamning bosh sahifasi: F1 dan beri hamma uchun bir xil ikki eshik ("Savol", "Hujjat",
     views.js) - unga faqat misol savol qo'yiladi; soha tanlash, Telegram banneri va bo'sh ro'yxat birinchi ishdan
     keyin chiqadi. ("Nimadan boshlaysiz?" uch tugmasi olib tashlandi: eshiklar o'sha ishni qiladi.)
   - Alifbo paneli birinchi ishdan keyin chiqadi va ilovada kontent ustida suzmaydi (sarlavha ostida, oddiy qator). */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var S = {
    uz: { trial: 'Sinov', trialN: '{n} ta bepul savol · karta kerak emas', plans: 'Tariflar',
      askPh: 'Masalan: ish beruvchi oxirgi oylikni bermayapti, nima qilay?' },
    ru: { trial: 'Пробный', trialN: '{n} бесплатных вопросов · без карты', plans: 'Тарифы',
      askPh: 'Например: работодатель не выплатил последнюю зарплату, что делать?' },
    en: { trial: 'Trial', trialN: '{n} free questions · no card needed', plans: 'Plans',
      askPh: 'For example: my employer has not paid my last salary, what can I do?' }
  };
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; if (v) Object.keys(v).forEach(function (n) { x = x.replace('{' + n + '}', v[n]); }); return x; }
  J.startText = s;

  /** No plan yet but the one-time Sinov is still there: nothing to choose - it starts with the first question. */
  J.trialWaiting = function () { var b = J.balance(); return !J.isStaff() && b.kind === 'none' && b.trialAvailable !== false; };

  /** The usage box for that person: what they get, not "no plan chosen". */
  J.trialUsageHtml = function () {
    var b = J.balance(), n = (b.trialQuotas && b.trialQuotas.chat) || 5;
    return '<div class="usage-h"><b>' + esc(s('trial')) + '</b><span class="num muted">0 / ' + n + '</span></div><div class="meter"><i style="width:0%"></i></div>' +
      '<small>' + esc(s('trialN', { n: n })) + '</small><button class="link usage-plans" type="button" data-a="plans">' + esc(s('plans')) + '</button>';
  };

  /* ---------- alifbo paneli: birinchi ishdan keyin, kontent ustida emas ---------- */
  J.didWork = false;
  function alphaGate() {
    var A = G.JAIAlphabet; if (!A) return;
    A.offerGate = function () { return J.didWork === true; };
    // in the app the bar is a plain row under the top bar - it never covers the composer or a button
    A.offerHost = function () { var main = $('.main'), top = $('.main > .top'); return main && top ? { parent: main, after: top } : null; };
  }
  alphaGate();
  J.markWorked = function () {
    if (J.didWork) return;
    J.didWork = true;
    try { localStorage.setItem('jai-worked', '1'); } catch (e) {}
    if (G.JAIAlphabet && G.JAIAlphabet.offer) G.JAIAlphabet.offer();
  };
  // a person with any chat has worked before
  J.on('sessions', function () { if ((J.S.sessions || []).length) J.markWorked(); });
})(window);
