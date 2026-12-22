/* Muharrir, D4: AI tahlil paneli (docs/design/hujjat-muharriri.md; egasi 2026-11-03 "D4 ni boshla").
   Hujjatning o'zi tahlil qilinadi (saytdagi tahlil, tahlil birligi: narx avval ko'rsatiladi, tasdiq bilan ishlaydi).
   Har bir xavf hujjatdagi so'zma-so'z joyiga bog'lanadi: topilsa — "Joyini ko'rsatish" va taklif; topilmasa — "joyi topilmadi".
   AI hech narsani o'zi o'zgartirmaydi: taklif avval eski / yangi ko'rinishda chiqadi, odam qabul qilsa kiritiladi
   (birinchi qabuldan oldin versiya saqlanadi, ↶ bilan ham qaytadi), rad etsa — yopiladi.
   Server: src/editor/analysis.js (POST .../analysis/quote, POST .../analysis, GET .../analysis).
   F2c (2026-12-12, docs/design/fokus-2-mahsulot.md §6): narx tugmasidan OLDIN nima yuborilmasligi ko'rinadi -
   yashiriladigan ma'lumotlar ro'yxati (tomonlar, shaxslar, raqamlar), odam o'z so'zini qo'sha oladi (hujjat bilan
   serverda saqlanadi - soavtor va boshqa qurilma ham shu ro'yxat bilan yuboradi; olib tashlash egasiniki), rekvizitlar bo'limi yuborilmaydi (odam xohlasa yuboradi) va "Maxfiy hujjat"
   (egasi yoqadi: DeepSeek'siz). Ro'yxatni server tuzadi (AI'siz); sahifa faqat odam qo'shgan so'zlarni yuboradi. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var S = {
    uz: { btn: 'AI tahlil', title: 'AI tahlil',
      running: 'Hujjat tekshirilmoqda… (1–2 daqiqa)', again: 'Qayta tekshirish',
      tooBig: 'Hujjat bitta tahlil uchun katta ({p} sahifa, eng ko‘pi {m}). Qisqartirilmaydi.', cannot: 'Tahlilni hujjat egasi, tahrirlovchi yoki izohlovchi ishga tushiradi.',
      compliance: 'Qonunga moslik',
      lv: { high: 'Yuqori', medium: 'O‘rta', low: 'Past' }, show: 'Joyini ko‘rsatish', notFound: 'Joyi hujjatda topilmadi', propose: 'Taklifni ko‘rish',
      insert: 'Kursor joyiga qo‘shish', accept: 'Qabul qilish', reject: 'Rad etish', was: 'Hozir', becomes: 'Taklif', applied: 'Kiritildi',
      moved: 'Bu so‘zlar hujjatda endi topilmadi — matn o‘zgargan.', verLabel: 'AI taklifidan oldin', noText: 'Taklif matni yo‘q — tavsiyani o‘zingiz qo‘llang.',
      by: '{w} · {d} · {u} birlik', you: 'Siz', disclaimer: 'AI tahlili — yordamchi. Muhim qarordan oldin manbani va matnni tekshiring.',
      readonly: 'Takliflarni hujjatga faqat tahrirlovchi kirita oladi.', stale: 'Tahlildan keyin hujjat o‘zgargan: joylar yangi matndan qidiriladi.',
      legal: 'Huquqiy tekshiruv', legalIntro: 'Xavfli bandlar va yetishmayotgan shartlar. Har bir topilma hujjatdagi joyiga bog‘lanadi; taklifni o‘zingiz qabul qilasiz.',
      priceW: 'Narxi', units: '{u} birlik', after: 'keyin {r} ta qoladi', resHead: 'Huquqiy · {r} ta xavf, {m} ta yetishmaydi', missOne: 'Yetishmaydi',
      tokenLeft: 'Taklifda yashirilgan nom belgisi ([TOMON_1] kabi) qolgan — u hujjatga kiritilmaydi. Bu joyni qo‘lda tuzating.',
      changedPrice: 'Hujjat hajmi o‘zgardi — narx yangilandi. Tasdiqlash uchun yana bosing.', clean: 'Xavfli band topilmadi.', empty: 'Hujjat bo‘sh — tekshiriladigan matn yo‘q.',
      more: 'Yana {n} ta topilma', flag: 'Noto‘g‘ri', flagged: 'Belgilandi', flagThanks: 'Rahmat — yurist ko‘rib chiqadi.',
      partial: 'Hujjat to‘liq o‘qilmadi: {p}. Birlik qaytarildi — qayta tekshirib ko‘ring.', partN: '{n}-qism',
      noMissing: 'Yetishmaydigan bandlar ro‘yxati tuzilmadi — qayta tekshirib ko‘ring.',
      aiView: 'Yetishmaydigan bandlar — AI fikri: faqat sarlavhalar bo‘yicha chiqarilgan, hujjatni o‘qib tekshiring.',
      unverified: 'Modda raqamini AI yozgan — tekshirilmagan. lex.uz’da solishtiring.', resHeadR: 'Huquqiy · {r} ta xavf',
      normWait: 'Norma lex.uz bo‘yicha tekshirilmoqda…', normNone: 'AI fikri — manba topilmadi. Matndagi modda raqami tasdiqlanmagan.',
      normArt: '{a}-modda', inForce: 'Amalda', lost: 'Kuchini yo‘qotgan', unchecked: 'Holati tekshirilmagan', checkedOn: 'lex.uz’da tekshirilgan: {d}',
      normChanged: '{a}-modda o‘zgargan: {d}', normLast: 'Hujjatning oxirgi o‘zgarishi: {d}',
      normStale: 'Bizdagi matn {d} holatida, lex.uz’da keyin o‘zgargan — havoladan tekshiring.',
      normDiffers: 'Matnda AI boshqa modda yozgan; tekshirilgan asos — shu.', normNote: 'Iqtibos shu hujjatda borligini bildiradi; qo‘llanishi to‘g‘riligini yurist baholaydi.',
      pvHead: 'Yuborishdan oldin yashiriladi: {n} ta ma’lumot', pvNone: 'Yashiriladigan nom yoki raqam topilmadi', pvShow: 'Ro‘yxat',
      pvKinds: { TOMON: 'Tomonlar', SHAXS: 'Shaxslar', MAXFIY: 'Siz qo‘shgan', PASPORT: 'Pasport', JSHSHIR: 'JShShIR', STIR: 'STIR', TELEFON: 'Telefon', KARTA: 'Karta', HISOB: 'Hisob raqam', EMAIL: 'E-pochta', AVTO: 'Avto raqam' },
      pvMore: 'va yana {n} ta', pvAddPh: 'Yana so‘z yoki nom…', pvAdd: 'Qo‘shish', pvDel: 'Olib tashlash', pvDelOwner: 'So‘zni faqat hujjat egasi olib tashlaydi.', pvFull: 'Eng ko‘pi {n} ta so‘z qo‘shiladi.',
      pvHow: 'AI bu so‘zlar o‘rnida [TOMON_1] kabi belgini ko‘radi; javobda asl so‘z joyiga qaytadi. Qoidalar tanimagan nom yashirilmaydi — ro‘yxatda bo‘lmasa, qo‘shing.',
      pvReq: 'Yuborilmaydi: «{h}» bo‘limi — {n} qator', pvReqNo: 'Yuborilmaydi: imzo satrlari — {n} qator', pvReqLast: 'oxirgi satri: «{l}»', pvReqSend: 'Bu bo‘limni ham tekshirish',
      pvReqSent: 'Rekvizitlar bo‘limi ham yuboriladi (undagi hisob va STIR raqamlari yashiriladi).',
      conf: 'Maxfiy hujjat — DeepSeek’ga yuborilmaydi', confOn: 'Tekshiruv, norma va imlo boshqa provayder orqali ishlaydi (OpenAI yoki Google, AQSh). Narx o‘sha.',
      confOwner: 'Buni faqat hujjat egasi o‘zgartiradi.', confSaved: 'Maxfiy hujjat: yoqildi', confOff: 'Maxfiy hujjat: o‘chirildi',
      pvDone: 'Yashirildi: {n} ta ma’lumot', pvDoneReq: 'rekvizitlar bo‘limi yuborilmadi ({n} qator)', pvDoneConf: 'DeepSeek’siz' },
    ru: { btn: 'ИИ-анализ', title: 'ИИ-анализ',
      running: 'Документ проверяется… (1–2 минуты)', again: 'Проверить ещё раз',
      tooBig: 'Документ слишком большой для одного анализа ({p} стр., максимум {m}). Он не обрезается.', cannot: 'Анализ запускает владелец, редактор или комментатор.',
      compliance: 'Соответствие закону',
      lv: { high: 'Высокий', medium: 'Средний', low: 'Низкий' }, show: 'Показать место', notFound: 'Место в документе не найдено', propose: 'Посмотреть предложение',
      insert: 'Вставить у курсора', accept: 'Принять', reject: 'Отклонить', was: 'Сейчас', becomes: 'Предложение', applied: 'Вставлено',
      moved: 'Этих слов в документе больше нет — текст изменился.', verLabel: 'До предложения ИИ', noText: 'Текста предложения нет — примените рекомендацию сами.',
      by: '{w} · {d} · {u} ед.', you: 'Вы', disclaimer: 'ИИ-анализ — помощник. Перед важным решением проверьте источник и текст.',
      readonly: 'Вносить предложения в документ может только редактор.', stale: 'После анализа документ менялся: места ищутся в новом тексте.',
      legal: 'Правовая проверка', legalIntro: 'Рискованные и недостающие пункты. Каждая находка привязана к месту в документе; предложение принимаете вы.',
      priceW: 'Цена', units: '{u} ед.', after: 'после останется {r}', resHead: 'Правовая · рисков: {r}, не хватает: {m}', missOne: 'Не хватает',
      tokenLeft: 'В предложении осталась метка скрытого имени (вроде [TOMON_1]) — в документ она не вставляется. Исправьте это место вручную.',
      changedPrice: 'Объём документа изменился — цена обновлена. Нажмите ещё раз, чтобы подтвердить.', clean: 'Рискованных пунктов не найдено.', empty: 'Документ пуст — проверять нечего.',
      more: 'Ещё находок: {n}', flag: 'Неверно', flagged: 'Отмечено', flagThanks: 'Спасибо — юрист посмотрит.',
      partial: 'Документ прочитан не полностью: {p}. Единица возвращена — проверьте ещё раз.', partN: 'часть {n}',
      noMissing: 'Список недостающих пунктов не составлен — проверьте ещё раз.',
      aiView: 'Недостающие пункты — мнение ИИ: выведено только по заголовкам, проверьте по тексту.',
      unverified: 'Номер статьи указан ИИ и не проверен — сверьте на lex.uz.', resHeadR: 'Правовая · рисков: {r}',
      normWait: 'Норма проверяется по lex.uz…', normNone: 'Мнение ИИ — источник не найден. Номер статьи в тексте не подтверждён.',
      normArt: 'ст. {a}', inForce: 'Действует', lost: 'Утратил силу', unchecked: 'Статус не проверен', checkedOn: 'проверено на lex.uz: {d}',
      normChanged: 'ст. {a} изменена: {d}', normLast: 'Последнее изменение акта: {d}',
      normStale: 'Наш текст от {d}, на lex.uz он изменён позже — проверьте по ссылке.',
      normDiffers: 'В тексте ИИ указал другую статью; проверенное основание — это.', normNote: 'Цитата показывает, что эти слова есть в акте; верно ли они применены, оценивает юрист.',
      pvHead: 'Перед отправкой будет скрыто: {n}', pvNone: 'Имён и номеров для скрытия не найдено', pvShow: 'Список',
      pvKinds: { TOMON: 'Стороны', SHAXS: 'Лица', MAXFIY: 'Добавлено вами', PASPORT: 'Паспорт', JSHSHIR: 'ПИНФЛ', STIR: 'ИНН', TELEFON: 'Телефон', KARTA: 'Карта', HISOB: 'Счёт', EMAIL: 'E-mail', AVTO: 'Номер авто' },
      pvMore: 'и ещё {n}', pvAddPh: 'Ещё слово или имя…', pvAdd: 'Добавить', pvDel: 'Убрать', pvDelOwner: 'Убрать слово может только владелец документа.', pvFull: 'Можно добавить не больше {n} слов.',
      pvHow: 'ИИ видит на месте этих слов метку вида [TOMON_1]; в ответе слово возвращается на место. Имя, которое правила не распознали, не скрывается — если его нет в списке, добавьте.',
      pvReq: 'Не отправляется: раздел «{h}» — строк: {n}', pvReqNo: 'Не отправляются: строки подписей — {n}', pvReqLast: 'последняя строка: «{l}»', pvReqSend: 'Проверить и этот раздел',
      pvReqSent: 'Раздел реквизитов тоже отправляется (номера счетов и ИНН в нём скрываются).',
      conf: 'Конфиденциальный документ — не отправляется в DeepSeek', confOn: 'Проверка, нормы и орфография идут через другого провайдера (OpenAI или Google, США). Цена та же.',
      confOwner: 'Это меняет только владелец документа.', confSaved: 'Конфиденциальный документ: включено', confOff: 'Конфиденциальный документ: выключено',
      pvDone: 'Скрыто: {n}', pvDoneReq: 'раздел реквизитов не отправлен (строк: {n})', pvDoneConf: 'без DeepSeek' },
  };
  /* a hidden-name label the AI changed so that it could not be put back (audit #22): never written into the document */
  var TOKEN = /\[\s*(?:PASPORT|JSHSHIR|STIR|TELEFON|KARTA|HISOB|EMAIL|AVTO|SHAXS|TOMON|MAXFIY|ТОМОН|ШАХС|МАХФИЙ|ПАСПОРТ|ТЕЛЕФОН|КАРТА|ҲИСОБ|ХИСОБ|СТИР|ЖШШИР|АВТО)\s*[_\s-]?\s*\d+\s*\]|(?:^|[^A-Za-z0-9_])(?:PASPORT|JSHSHIR|STIR|TELEFON|KARTA|HISOB|EMAIL|AVTO|SHAXS|TOMON|MAXFIY)_\d+/i;
  function hasToken(t) { return TOKEN.test(String(t || '')); }
  J.editorHasToken = hasToken;
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; if (typeof x === 'string' && v) Object.keys(v).forEach(function (n) { x = x.split('{' + n + '}').join(v[n]); }); return x; }

  /** The same folding as the server (src/editor/analysis.js fold), one character at a time. */
  function foldCh(c) {
    if (/[‘’ʻʼ`´]/.test(c)) return '\'';
    if (/[«»“”„"]/.test(c)) return '"';
    if (/[–—]/.test(c)) return '-';
    if (/\s/.test(c)) return ' ';
    return c.toLowerCase();
  }
  function foldStr(t) { var o = '', sp = false; for (var i = 0; i < t.length; i++) { var f = foldCh(t[i]); if (f === ' ') { if (sp || !o) continue; sp = true; } else sp = false; o += f; } return o.trim(); }

  /**
   * Where the excerpt stands in the editor's document now: { from, to } or null. Never a guess.
   * F2b: `occ` is how many times the same words stand in the document before the finding's line (the server
   * counts it); when the document has fewer of them now, the last one is taken.
   */
  function locate(ed, excerpt, occ) {
    var want = foldStr(String(excerpt || '').normalize('NFC'));
    if (want.length < 4 || /\.\.\.|…/.test(want)) return null;
    var text = '', map = [], lastSpace = true;
    ed.state.doc.descendants(function (node, pos) {
      if (node.isText) {
        var t = node.text.normalize('NFC');
        for (var i = 0; i < t.length; i++) {
          var f = foldCh(t[i]);
          if (f === ' ') { if (lastSpace) continue; lastSpace = true; } else lastSpace = false;
          text += f; map.push(pos + i);
        }
      } else if (node.isBlock && !lastSpace) { text += ' '; map.push(-1); lastSpace = true; }
    });
    var at = text.indexOf(want);
    if (at < 0) return null;
    for (var k = 0; k < (occ || 0); k++) { var nx = text.indexOf(want, at + 1); if (nx < 0) break; at = nx; }
    var a = map[at], b = map[at + want.length - 1];
    if (a < 0 || b < 0) return null;
    return { from: a, to: b + 1 };
  }

  J.editorAiLabel = function () { return s('btn'); };
  /** U5b: where these words stand in the document now ({ from, to } or null) - the same word-for-word rule */
  J.editorFindQuote = function (ed, words) { return locate(ed, words); };

  /**
   * The panel. o: { id, canWrite, canRun, flush(), changed(), revision(), onChange() }.
   * Returns { open, hide, el, count(), marks() }.
   *
   * F1b (docs/design/fokus-2-mahsulot.md): it is the legal half of the dock's "Tekshiruv" tab (editor.js), under
   * the free technical check: before a run a box with what it does, its price (read with no AI, shown before the
   * button - the price shown is the price charged) and the button; after it the findings by severity. No score
   * and no "strengths" are shown: neither has a basis the person could check. A located finding's words are
   * marked in the text (F1c), so its card does not repeat them.
   */
  J.editorAi = function (v, ed, o) {
    var side = J.h('<aside class="ed-side ed-ai" hidden></aside>');
    $('.ed-main', v).appendChild(side);
    var base = '/api/editor/docs/' + encodeURIComponent(o.id) + '/analysis';
var data = null, quote = null, quoteErr = null, busy = false, versioned = false, loaded = false, emptyTimer = null, showAll = false;
    var SHOWN = 12; // F2b: the most serious 12 first; the rest are one tap away, never dropped
    /* F2a: the norm behind a finding that names an article, and its status - asked for once after the findings are
       on the screen (no unit; the server keeps it with the result). 'wait' while it runs, 'failed' leaves F2b's note. */
    var normState = null, normFor = null;
    /* F2c: the person's own words to hide (this browser, this document) and whether the requisites block is sent
       after all; the list itself comes with the quote (the server reads it from the text it keeps, no AI) */
    var sendReq = false, pvOpen = false, conf = o.conf || { on: false, owner: false, subs: [], set: function () { return Promise.resolve(false); } };
    // audit item 8: the words are the document's, kept on the server (editor.js HIDE); a co-author adds, the owner also takes off
    var hide = o.hide || { list: [], owner: false, subs: [], change: function () { return Promise.resolve(false); } };
    function hideList() { return hide.list.slice(0, 20); }
    function pvBody() { return { hide: hideList(), sendRequisites: sendReq }; }
    /** What will not leave: the list, the withheld block, the "Maxfiy hujjat" switch. Drawn above the price. */
    function pvHtml(p) {
      var out = '';
      if (p && p.redaction) {
        var groups = {}, order = [];
        (p.items || []).forEach(function (it) { if (!groups[it.kind]) { groups[it.kind] = []; order.push(it.kind); } groups[it.kind].push(it.value); });
        var mine = {}; (p.extra || []).forEach(function (w) { mine[w] = 1; });
        var rows = order.map(function (k) {
          return '<div class="ed-pv-g"><span class="muted">' + esc((s('pvKinds') || {})[k] || k) + '</span>' + groups[k].map(function (val) {
            return '<span class="ed-pv-i" data-noalpha>' + esc(val) + (k === 'MAXFIY' && hide.owner ? '<button type="button" class="ed-pv-x" data-x="' + esc(val) + '" aria-label="' + esc(s('pvDel')) + '" title="' + esc(s('pvDel')) + '">×</button>' : '') + '</span>';
          }).join('') + '</div>';
        }).join('');
        // a word the person added that does not stand in the text is kept, so it can be taken off
        var idle = (p.extra || []).filter(function (w) { return !(groups.MAXFIY || []).some(function (val) { return val.toLowerCase() === w.toLowerCase(); }); });
        if (idle.length) rows += '<div class="ed-pv-g"><span class="muted">' + esc(s('pvKinds').MAXFIY) + '</span>' + idle.map(function (w) { return '<span class="ed-pv-i off" data-noalpha>' + esc(w) + (hide.owner ? '<button type="button" class="ed-pv-x" data-x="' + esc(w) + '" aria-label="' + esc(s('pvDel')) + '">×</button>' : '') + '</span>'; }).join('') + '</div>';
        out += '<button type="button" class="ed-pv-h" data-a="pv" aria-expanded="' + (pvOpen ? 'true' : 'false') + '">' + J.icon('lock') + '<span>' + esc(p.count ? s('pvHead', { n: p.count }) : s('pvNone')) + '</span><span class="ed-pv-c">' + esc(s('pvShow')) + '</span></button>' +
          '<div class="ed-pv-b"' + (pvOpen ? '' : ' hidden') + '>' + rows + (p.more ? '<p class="muted">' + esc(s('pvMore', { n: p.more })) + '</p>' : '') +
          '<form class="ed-pv-add"><input class="inp" maxlength="80" placeholder="' + esc(s('pvAddPh')) + '" aria-label="' + esc(s('pvAddPh')) + '"><button class="pill sm ghost" type="submit">' + esc(s('pvAdd')) + '</button></form>' +
          '<p class="muted ed-pv-how">' + esc(s('pvHow')) + (hide.owner ? '' : ' ' + esc(s('pvDelOwner'))) + '</p></div>';
      }
      var rq = p && p.requisites;
      if (rq) {
        out += '<div class="ed-pv-r"><p>' + esc(rq.sent ? s('pvReqSent') : (rq.heading ? s('pvReq', { h: rq.heading, n: rq.lines }) : s('pvReqNo', { n: rq.lines }))) +
          (!rq.sent && rq.last ? ' <span class="muted" data-noalpha>(' + esc(s('pvReqLast', { l: rq.last })) + ')</span>' : '') + '</p>' +
          '<label class="ed-pv-l"><input type="checkbox" data-a="req"' + (sendReq ? ' checked' : '') + '><span>' + esc(s('pvReqSend')) + '</span></label></div>';
      }
      out += '<div class="ed-pv-r"><label class="ed-pv-l"' + (conf.owner ? '' : ' title="' + esc(s('confOwner')) + '"') + '><input type="checkbox" data-a="conf"' + (conf.on ? ' checked' : '') + (conf.owner ? '' : ' disabled') + '><span>' + esc(s('conf')) + '</span></label>' +
        (conf.on ? '<p class="muted">' + esc(s('confOn')) + '</p>' : '') + '</div>';
      return '<div class="ed-pv">' + out + '</div>';
    }
    function bindPv(q) {
      var h = $('[data-a=pv]', q);
      if (h) h.onclick = function () { pvOpen = !pvOpen; h.setAttribute('aria-expanded', pvOpen ? 'true' : 'false'); $('.ed-pv-b', q).hidden = !pvOpen; };
      var form = $('.ed-pv-add', q);
      if (form) form.onsubmit = async function (e) {
        e.preventDefault();
        var w = ($('input', form).value || '').replace(/\s+/g, ' ').trim(), list = hideList();
        if (w.length < 2) { $('input', form).focus(); return; }
        if (list.length >= ((quote && quote.privacy && quote.privacy.extraMax) || 20)) { J.toast(s('pvFull', { n: (quote && quote.privacy && quote.privacy.extraMax) || 20 })); return; }
        $('button', form).disabled = true;
        if (!list.some(function (x) { return x.toLowerCase() === w.toLowerCase(); }) && !(await hide.change({ add: w }))) { $('button', form).disabled = false; return; }
        pvOpen = true; getQuote();
      };
      $$('.ed-pv-x', q).forEach(function (b) { b.onclick = async function () { b.disabled = true; if (await hide.change({ remove: b.getAttribute('data-x') })) { pvOpen = true; getQuote(); } else b.disabled = false; }; });
      var rq = $('[data-a=req]', q); if (rq) rq.onchange = function () { sendReq = rq.checked; getQuote(); };
      var cf = $('[data-a=conf]', q);
      if (cf) cf.onchange = async function () { cf.disabled = true; var want = cf.checked; var ok = await conf.set(want); if (ok) J.toast(s(want ? 'confSaved' : 'confOff')); else { cf.checked = !want; cf.disabled = false; } };
    }
    // the switch changed (here, in another tab of the session, or by the owner): the box is drawn again
    conf.subs.push(function () { if (!data && !busy && document.body.contains(side)) drawQuote(); else if (data && !busy && document.body.contains(side) && !$('.ed-again', side).hidden) drawQuote(); });
    function dmy(d) { return d ? String(d).slice(8, 10) + '.' + String(d).slice(5, 7) + '.' + String(d).slice(0, 4) : ''; }
    function lexUrl(u) { return /^https:\/\/(?:www\.)?lex\.uz\//i.test(String(u || '')) ? String(u) : ''; }
    function actName(t) { return String(t || '').replace(/^O['‘’ʻ]zbekiston Respublikasi(?:ning)?\s+/i, '').replace(/^(?:Республики Узбекистан|Ўзбекистон Республикаси(?:нинг)?)\s+/i, ''); }
    /** The line under a card: the verified norm with its status, "no source", "being checked", or F2b's note. */
    function normHtml(x) {
      var n = x.norm;
      if (!n) return x.cites ? '<p class="muted ed-ai-unv">' + esc(normState === 'wait' ? s('normWait') : s('unverified')) + '</p>' : '';
      if (n.state !== 'verified') return '<p class="muted ed-ai-unv">' + esc(s('normNone')) + '</p>';
      var url = lexUrl(n.url), name = actName(n.act) + (n.article ? ', ' + s('normArt', { a: n.article }) : '');
      var tip = n.checkedAt ? ' title="' + esc(s('checkedOn', { d: dmy(n.checkedAt) })) + '"' : '';
      var st = n.status === 'not_in_force' ? '<span class="ed-norm-st w"' + tip + '>⚠ ' + esc(n.statusLabel || s('lost')) + '</span>'
        : n.status === 'in_force' ? '<span class="ed-norm-st ok"' + tip + '>' + esc(s('inForce')) + '</span>' : '<span class="ed-norm-st">' + esc(s('unchecked')) + '</span>';
      var more = [];
      if (n.changed) more.push(esc(s('normChanged', { a: n.article, d: dmy(n.changed) })) + (n.changedBy ? ' (' + esc(n.changedBy) + ')' : ''));
      else if (n.lastChange) more.push(esc(s('normLast', { d: dmy(n.lastChange) })));
      return '<div class="ed-norm" data-noalpha><div class="ed-norm-h">' +
        (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(name) + ' · lex.uz ↗</a>' : '<b>' + esc(name) + '</b>') + st + '</div>' +
        '<p class="ed-norm-q">«' + esc(n.quote) + '»</p>' +
        (more.length ? '<p class="muted ed-norm-m">' + more.join(' · ') + '</p>' : '') +
        (n.stale ? '<p class="ed-norm-w">⚠ ' + esc(s('normStale', { d: dmy(n.copyDate) })) + '</p>' : '') +
        (n.differs ? '<p class="muted ed-norm-m">' + esc(s('normDiffers')) + '</p>' : '') + '</div>';
    }
    /** Asks the server for the norms of this result once; the cards are drawn again when they come. */
    async function askNorms() {
      var a = data;
      if (!a || !a.id || !(a.version >= 2) || a.norms || !o.canRun || normFor === a.id) return;
      if (!(a.risks || []).length && !(a.missing || []).some(function (x) { return x.cites; })) return;
      normFor = a.id; normState = 'wait'; draw();
      var r = await J.api(base + '/' + encodeURIComponent(a.id) + '/norms', { method: 'POST', body: {} });
      if (data !== a) return; // another result is on the screen now
      if (!r.ok || !r.data.norms) { normState = 'failed'; draw(); return; }
      var by = {};
      (r.data.risks || []).concat(r.data.missing || []).forEach(function (x) { by[x.id] = x.norm; });
      (a.risks || []).concat(a.missing || []).forEach(function (x) { if (by[x.id]) x.norm = by[x.id]; });
      a.norms = r.data.norms; normState = 'done'; draw();
    }
    /** Under a result: what that run hid and withheld (the stored counts - never the values). */
    function pvDone(p) {
      if (!p) return '';
      var bits = [];
      if (p.redaction && p.count) bits.push(s('pvDone', { n: p.count }));
      if (p.requisites && !p.requisites.sent) bits.push(s('pvDoneReq', { n: p.requisites.lines }));
      if (p.confidential) bits.push(s('pvDoneConf'));
      return bits.length ? '<p class="muted ed-ai-by ed-pv-done">' + J.icon('lock') + '<span>' + esc(bits.join(' · ')) + '</span></p>' : '';
    }
    var key = function () { return 'jai-ed-ai-' + (data && data.id); };
    // where the person's cursor last stood in the text (a click on the panel takes the focus away)
    var lastPos = null;
    ed.on('selectionUpdate', function () { if (ed.isFocused) lastPos = ed.state.selection.to; });
    function marks() { try { return JSON.parse(localStorage.getItem(key()) || '{}'); } catch (e) { return {}; } }
    function mark(itemId, what) { try { var m = marks(); m[itemId] = what; localStorage.setItem(key(), JSON.stringify(m)); } catch (e) { /* this browser only */ } }
    function changed() { side.classList.toggle('has-data', !!data); if (o.onChange) o.onChange(); }

    function head() { return '<div class="ed-sh"><b>' + esc(s('title')) + '</b><button type="button" class="ed-x" data-a="close" aria-label="×">×</button></div>'; }
    function bindClose() { $('[data-a=close]', side).onclick = function () { side.hidden = true; }; }
    function legalHead() { return '<div class="ed-ai-h">' + esc(s('legal')) + '</div>'; }

    function intro() {
      side.innerHTML = head() + legalHead() + '<div class="ed-lbox"><p>' + esc(s('legalIntro')) + '</p><div class="ed-ai-q"></div></div>';
      bindClose();
      if (!o.canRun) { $('.ed-ai-q', side).innerHTML = '<p class="muted">' + esc(s('cannot')) + '</p>'; changed(); return; }
      drawQuote();
      // the price is asked for only while the panel is in sight (a phone opens the editor with the dock closed)
      if (!quote && !quoteErr && !side.hidden) getQuote();
      changed();
    }
    /** The price and the button; `note` says why the price changed. Nothing is charged here. */
    function drawQuote(note) {
      var q = $('.ed-ai-q', side); if (!q) return;
      if (quoteErr) { q.innerHTML = '<p class="' + (quoteErr.empty ? 'muted' : 'err') + '"></p>'; $('p', q).textContent = quoteErr.empty ? s('empty') : quoteErr.message; return; }
      if (!quote) { q.innerHTML = '<span class="spin"></span>'; return; }
      if (quote.fits === false) { q.innerHTML = '<div class="note warn"></div>'; $('.note', q).textContent = s('tooBig', { p: quote.size && quote.size.pages, m: quote.maxPages }); return; }
      q.innerHTML = pvHtml(quote.privacy) + '<div class="ed-price"><span class="muted">' + esc(s('priceW')) + '</span><b>' + esc(s('units', { u: quote.units || 1 })) + '</b>' +
        (quote.unlimited || quote.remainingAfter == null ? '' : '<span class="muted">· ' + esc(s('after', { r: quote.remainingAfter })) + '</span>') + '</div>' +
        (note ? '<p class="muted ed-ai-by"></p>' : '') + '<button class="pill sm ed-wide" type="button" data-a="run">' + esc(s('legal')) + '</button>';
      if (note) $('.ed-ai-by', q).textContent = note;
      bindPv(q);
      $('[data-a=run]', q).onclick = confirmRun;
    }
    async function fetchQuote() {
      await o.flush(); // the server sizes and analyses the text it keeps
      var r = await J.api(base + '/quote', { method: 'POST', body: pvBody() });
      if (r.ok) { quote = r.data; quoteErr = null; if (typeof r.data.confidential === 'boolean' && r.data.confidential !== conf.on && conf.apply) conf.apply(r.data.confidential, true); }
      else { quote = null; quoteErr = { empty: !!(r.data && r.data.error === 'EMPTY_DOCUMENT'), message: J.errMsg(r.data) }; }
      return r.ok;
    }
    async function getQuote() { quote = null; quoteErr = null; drawQuote(); await fetchQuote(); drawQuote(); }
    /** The button: the document is sized again first - if it grew past the price shown, the new price is shown and asked again. */
    async function confirmRun() {
      if (busy) return;
      var shown = quote && quote.units, btn = $('[data-a=run]', side); if (btn) btn.disabled = true;
      var ok = await fetchQuote();
      if (!ok || quote.fits === false || quote.units !== shown) { drawQuote(ok && quote.fits !== false ? s('changedPrice') : ''); return false; }
      run();
      return true; // started (the draft card says "started" only then, audit #21)
    }
    async function run() {
      if (busy) return; busy = true;
      side.innerHTML = head() + legalHead() + '<div class="card ed-ai-run"><span class="spin"></span><span>' + esc(s('running')) + '</span></div>'; bindClose();
      await o.flush();
      var body = pvBody(); body.confirmed = true; body.langHint = J.lang;
      var r = await J.api(base, { method: 'POST', body: body });
      busy = false; quote = null;
      J.refreshTariff && J.refreshTariff();
      if (!r.ok) { if (!(J.handleLimit && J.handleLimit(r.data))) J.toast(J.errMsg(r.data), 6000); if (data) draw(); else intro(); return; }
      // S3: a new result, a new "before" version on its first accepted proposal (not once per opened page)
      data = r.data; showAll = false; versioned = false; draw(); askNorms();
    }
    // an empty document that gets its first words: the price appears without reopening the panel
    ed.on('update', function () {
      if (data || busy || !quoteErr || !quoteErr.empty || side.hidden) return;
      clearTimeout(emptyTimer); emptyTimer = setTimeout(function () { if (!data && !busy && document.body.contains(side) && !side.hidden) getQuote(); }, 1500);
    });

    function lvTag(l) { var c = l === 'high' ? 'bad' : l === 'medium' ? 'warn' : 'ok'; return '<span class="tag"><span class="dot ' + c + '"></span>' + esc(s('lv')[l] || l) + '</span>'; }
    // U5a: the place in light blue (editor.js J.editorSpot); in the dock a phone's panel stays as a bottom sheet
    function show(at) { J.editorSpot(ed, at, side); }
    async function keepVersion() {
      if (versioned) return; versioned = true;
      await o.flush();
      await J.api('/api/editor/docs/' + encodeURIComponent(o.id) + '/versions', { method: 'POST', body: { label: s('verLabel') } });
    }
    function paragraphs(text) {
      return String(text).split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean)
        .map(function (l) { return { type: 'paragraph', content: [{ type: 'text', text: l }] }; });
    }
    /** Is this risk settled (accepted, rejected, or its proposal's words already stand in the text)? */
    function riskDone(r, m) {
      if (m[r.id]) return m[r.id];
      return !locate(ed, r.excerpt, r.occ) && r.replacement && locate(ed, r.replacement) ? 'applied' : null;
    }
    function missDone(x, m) {
      if (m[x.id]) return m[x.id];
      return x.text && locate(ed, String(x.text).split(/\n+/)[0]) ? 'applied' : null;
    }
    var askBtn = function () { return J.editorAskAt && J.editorAskLabel ? '<button type="button" class="link" data-a="askat">' + esc(J.editorAskLabel()) + '</button>' : ''; };
    /* F2b: "Noto'g'ri" - one tap tells a lawyer this finding is wrong. The server reads the finding from the result
       it keeps (by its id), so nothing the page could change is sent; the tap is remembered in this browser. */
    var flagBtn = function (itemId, m) {
      if (!data || !data.id) return '';
      return m['flag:' + itemId] ? '<span class="muted ed-flagged">' + esc(s('flagged')) + '</span>' : '<button type="button" class="link ed-flag" data-a="flag">' + esc(s('flag')) + '</button>';
    };
    function bindFlag(card, itemId) {
      var fb = $('[data-a=flag]', card); if (!fb) return;
      fb.onclick = async function () {
        fb.disabled = true;
        var r = await J.api(base + '/' + encodeURIComponent(data.id) + '/flag', { method: 'POST', body: { item: itemId } });
        if (!r.ok) { fb.disabled = false; J.toast(J.errMsg(r.data)); return; }
        mark('flag:' + itemId, 1);
        var done = J.h('<span class="muted ed-flagged"></span>'); done.textContent = s('flagged'); fb.replaceWith(done);
        J.toast(s('flagThanks'));
      };
    }

    function draw() {
      var a = data || {}, m = marks(), risks = a.risks || [], missing = a.missing || [];
      var cov = a.coverage || {}, unread = cov.unread || [];
      var shown = showAll ? risks : risks.slice(0, SHOWN), hidden = risks.length - shown.length;
      var who = a.byMe ? s('you') : (a.by || '—');
      var html = head() +
        // a list of missing clauses that was not made is not "0 missing"
        '<div class="ed-ai-h">' + esc(cov.missing === 'unread' ? s('resHeadR', { r: risks.length }) : s('resHead', { r: risks.length, m: missing.length })) + '</div>' +
        '<p class="muted ed-ai-by ed-ai-when">' + esc(s('by', { w: who, d: J.fmtDate(a.createdAt), u: a.units == null ? '—' : a.units })) +
        (o.canRun ? ' · <button type="button" class="link" data-a="q">' + esc(s('again')) + '</button>' : '') + '</p>' +
        (o.revision && a.revision != null && o.revision() > a.revision ? '<p class="muted ed-ai-by">' + esc(s('stale')) + '</p>' : '') +
        // F2c: what this run did not send
        pvDone(a.privacy) +
        '<div class="ed-lbox ed-again" hidden><div class="ed-ai-q"></div></div>' +
        // F2b: a part that could not be read is named - the findings below are of the parts that were
        (normState === 'wait' && normFor === a.id ? '<p class="muted ed-ai-by ed-norm-wait"><span class="spin"></span> ' + esc(s('normWait')) + '</p>' : '') +
        (unread.length ? '<div class="note warn ed-ai-part"></div>' : '') +
        '<div class="ed-ai-list" data-l="r"></div>' +
        (hidden > 0 ? '<button type="button" class="link ed-more" data-a="more">' + esc(s('more', { n: hidden })) + '</button>' : '') +
        (cov.missing === 'unread' ? '<p class="muted ed-ai-by ed-ai-nom">' + esc(s('noMissing')) + '</p>' : '') +
        (missing.length && a.version >= 2 ? '<p class="muted ed-ai-by ed-ai-view">' + esc(s('aiView')) + '</p>' : '') +
        '<div class="ed-ai-list" data-l="m"></div>' +
        ((a.compliance || []).length ? '<div class="ed-ai-h">' + esc(s('compliance')) + '</div><div class="ed-ai-list" data-l="c"></div>' : '') +
        (o.canWrite ? '' : '<p class="muted ed-ai-p">' + esc(s('readonly')) + '</p>') +
        (a.norms && a.norms.verified ? '<p class="muted ed-ai-disc ed-norm-n">' + esc(s('normNote')) + '</p>' : '') +
        '<p class="muted ed-ai-disc">' + esc(s('disclaimer')) + '</p>';
      side.innerHTML = html; bindClose();
      var qb = $('[data-a=q]', side); if (qb) qb.onclick = function () { $('.ed-again', side).hidden = false; getQuote(); };
      var pn = $('.ed-ai-part', side);
      if (pn) pn.textContent = s('partial', { p: unread.map(function (u) { return s('partN', { n: u.part }) + (u.label ? ' («' + u.label + '»)' : ''); }).join(', ') });
      var mb = $('[data-a=more]', side); if (mb) mb.onclick = function () { showAll = true; draw(); };
      var rl = $('[data-l=r]', side);
      shown.forEach(function (r) {
        var at = locate(ed, r.excerpt, r.occ), done = riskDone(r, m), canProp = at && r.replacement && o.canWrite && !done;
        var card = J.h('<div class="ed-card ed-ai-c' + (done ? ' ed-ai-done' : '') + (at ? ' ed-go' : '') + '"' + (at ? ' tabindex="0" title="' + esc(s('show')) + '"' : '') + '>' +
          '<div class="ed-ai-ch">' + lvTag(r.level) + '<b class="ed-ai-cl"></b>' + (done ? '<span class="ed-ai-st">' + esc(s(done)) + '</span>' : '') + '</div>' +
          '<p class="ed-ai-i"></p>' +
          // F2a: the norm the finding names, verified against the act's own words, with its status - else said to be the AI's view
          normHtml(r) +
          // the words are marked in the text; the card repeats them only when they are no longer there
          (r.excerpt && !at ? '<p class="ed-q"></p><p class="ed-gone">' + esc(s('notFound')) + '</p>' : '') +
          (r.suggestion && !canProp ? '<p class="ed-ai-sg"></p>' : '') +
          '<div class="ed-ai-prop" hidden></div>' +
          '<div class="ed-ca">' + (canProp ? '<button type="button" class="link" data-a="prop">' + esc(s('propose')) + '</button>' : '') + '<span class="ed-sp"></span>' +
          flagBtn(r.id, m) +
          // U5b: ask about this place in the side chat (editor-ask.js)
          (r.excerpt ? askBtn() : '') + '</div></div>');
        bindFlag(card, r.id);
        $('.ed-ai-cl', card).textContent = r.clause || '';
        var qe = $('.ed-q', card); if (qe) qe.textContent = '«' + r.excerpt + '»';
        $('.ed-ai-i', card).textContent = r.issue || '';
        var sg = $('.ed-ai-sg', card); if (sg) sg.textContent = r.suggestion;
        // U5a: a click on the card (not on its buttons) marks the place - no separate "show" button
        if (at) {
          var go = function () { var x = locate(ed, r.excerpt, r.occ); if (x) show(x); else J.toast(s('moved')); };
          card.addEventListener('click', function (e) { if (e.target.closest('button, a, textarea, input')) return; go(); });
          card.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); go(); } });
        }
        var ab = $('[data-a=askat]', card); if (ab) ab.onclick = function () { if (J.editorAskAt) J.editorAskAt(r.excerpt); };
        var pb = $('[data-a=prop]', card);
        if (pb) pb.onclick = function () {
          var x = locate(ed, r.excerpt, r.occ); if (!x) { J.toast(s('moved')); return; }
          show(x); card.classList.add('on');
          proposal(card, r.excerpt, r.replacement, async function () {
            if (hasToken(r.replacement)) { J.toast(s('tokenLeft'), 8000); return false; }
            var y = locate(ed, r.excerpt, r.occ); if (!y) { J.toast(s('moved')); return false; }
            await keepVersion();
            ed.chain().focus().insertContentAt(y, { type: 'text', text: r.replacement }).run();
            o.changed(); mark(r.id, 'applied'); return true;
          }, function () { mark(r.id, 'dismissed'); });
        };
        rl.appendChild(card);
      });
      if (!risks.length) rl.innerHTML = '<p class="muted ed-empty">' + esc(s('clean')) + '</p>';
      var ml = $('[data-l=m]', side);
      missing.forEach(function (x) {
        var done = missDone(x, m);
        var card = J.h('<div class="ed-card ed-ai-c' + (done ? ' ed-ai-done' : '') + '"><div class="ed-ai-ch ed-ai-mh"><span class="ed-plus" aria-hidden="true">+</span><b class="ed-ai-cl"></b>' + (done ? '<span class="ed-ai-st">' + esc(s(done)) + '</span>' : '') + '</div>' +
          '<p class="ed-ai-i"></p>' + normHtml(x) + (x.text ? '' : '<p class="muted ed-ai-sg">' + esc(s('noText')) + '</p>') + '<div class="ed-ai-prop" hidden></div>' +
          '<div class="ed-ca">' + (x.text && o.canWrite && !done ? '<button type="button" class="link" data-a="ins">' + esc(s('insert')) + '</button>' : '') + '<span class="ed-sp"></span>' + flagBtn(x.id, m) + '</div></div>');
        bindFlag(card, x.id);
        $('.ed-ai-cl', card).textContent = s('missOne') + ': ' + (x.clause || '');
        $('.ed-ai-i', card).textContent = x.description || '';
        var ib = $('[data-a=ins]', card);
        if (ib) ib.onclick = function () {
          // where the cursor is now (the end of the document when it is nowhere)
          var pos = lastPos != null ? lastPos : ed.state.doc.content.size;
          card.classList.add('on');
          proposal(card, '', x.text, async function () {
            if (hasToken(x.text)) { J.toast(s('tokenLeft'), 8000); return false; }
            await keepVersion();
            var $pos = ed.state.doc.resolve(Math.min(pos, ed.state.doc.content.size));
            var after = $pos.depth ? $pos.after(1) : ed.state.doc.content.size;
            ed.chain().focus().insertContentAt(after, paragraphs(x.text)).run();
            o.changed(); mark(x.id, 'applied'); return true;
          }, function () { mark(x.id, 'dismissed'); });
        };
        ml.appendChild(card);
      });
      var cl = $('[data-l=c]', side);
      if (cl) (a.compliance || []).forEach(function (c) {
        var card = J.h('<div class="ed-card ed-ai-c"><div class="ed-ai-ch"><b class="ed-ai-cl"></b></div><p class="ed-ai-i"></p><p class="ed-ai-sg"></p></div>');
        $('.ed-ai-cl', card).textContent = c.article || ''; $('.ed-ai-i', card).textContent = c.issue || ''; $('.ed-ai-sg', card).textContent = c.suggestion || '';
        cl.appendChild(card);
      });
      changed();
    }

    /** Old and new side by side; nothing changes until "Qabul qilish". */
    function proposal(card, was, becomes, onAccept, onReject) {
      var box = $('.ed-ai-prop', card);
      box.hidden = false;
      box.innerHTML = (was ? '<div class="kicker">' + esc(s('was')) + '</div><p class="ed-ai-was"></p>' : '') + '<div class="kicker">' + esc(s('becomes')) + '</div><p class="ed-ai-new"></p>' +
        '<div class="ed-ca"><button type="button" class="pill sm" data-a="acc">' + esc(s('accept')) + '</button><button type="button" class="pill sm ghost" data-a="rej">' + esc(s('reject')) + '</button></div>';
      if (was) $('.ed-ai-was', box).textContent = was;
      $('.ed-ai-new', box).textContent = becomes;
      var pb = $('[data-a=prop], [data-a=ins]', card); if (pb) pb.hidden = true;
      $('[data-a=acc]', box).onclick = async function () { this.disabled = true; var ok = await onAccept(); if (ok) { J.toast(s('applied')); draw(); } else this.disabled = false; };
      $('[data-a=rej]', box).onclick = function () { onReject(); draw(); };
    }

    async function loadLast() {
      loaded = true;
      var r = await J.api(base);
      if (!r.ok || r.data.none) { intro(); return; }
      data = r.data; showAll = false; draw(); askNorms();
    }
    // the last result is read at once, shown or not: the dock's count and the top bar's button include its findings
    loadLast();
    return {
      el: side,
      open: function () { side.hidden = false; if (data || busy) return; if (!loaded) loadLast(); else if (!quote) { quoteErr = null; getQuote(); } },
      hide: function () { side.hidden = true; },
      /** M1 (editor-draft.js): the legal check's price (free to ask), then the run the person pressed for;
          the run sizes the document again and shows the new price instead if it grew (confirmRun) */
      // a check already on this document: the draft card names it as done, not as "price unavailable" (audit #21)
      legal: o.canRun ? { quote: async function () { if (data) return { done: true }; side.hidden = false; await getQuote(); return quoteErr ? null : quote; }, run: function () { side.hidden = false; return confirmRun(); } } : null,
      /** F1b: findings still open (not accepted, rejected or already in the text) */
      count: function () {
        if (!data) return 0;
        var m = marks();
        return (data.risks || []).filter(function (r) { return !riskDone(r, m); }).length + (data.missing || []).filter(function (x) { return !missDone(x, m); }).length;
      },
      /** F1c: where each open risk's words stand in the text now (a risk whose words are gone has no mark) */
      marks: function () {
        if (!data) return [];
        var m = marks();
        // F2b: the cards in sight (the first 12, or all once "Yana N ta" was opened) - a mark always has its card
        return (showAll ? (data.risks || []) : (data.risks || []).slice(0, SHOWN)).filter(function (r) { return !m[r.id]; }).map(function (r) { return locate(ed, r.excerpt, r.occ); }).filter(Boolean);
      },
    };
  };
})(window);
