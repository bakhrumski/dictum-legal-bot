/* Muharrir, M1 (egasi 2026-12-12: "asosiy yo'l"): bo'sh hujjatda AI'ga talabni yozing yoki ayting — loyiha shu
   hujjatning o'ziga yoziladi, keyin "Tekshiruv" ochiladi.
   - So'rov: POST /api/draft/ai-generate (Hujjat tayyorlash sahifasidagi bilan bir xil, 1 ta hujjat yaratish birligi);
     narx tugmadan oldin ko'rsatiladi. Maydonga 🎙 dictate.js o'zi qo'shadi: talabni ovoz bilan aytish mumkin.
   - Loyiha hujjatga oddiy tahrir bo'lib kiradi: saqlanadi, birgalikdagi tahrirda hammaga ko'rinadi, ↶ bilan qaytadi.
   - Keyin: bepul texnik tekshiruv o'zi ishlaydi; AI imlo va lex.uz bo'yicha qonunchilik tekshiruvining narxi so'raladi
     (bepul) va bitta tugmada ikkalasi boshlanadi. Pullik ish tasdiqsiz boshlanmaydi, matn o'z-o'zidan o'zgarmaydi
     (docs/design/fokus-2-mahsulot.md): takliflarni o'zingiz qabul qilasiz. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, esc = J.esc;
  var S = {
    uz: { title: 'Hujjatni AI yozib bersinmi?', lead: 'Qanday hujjat kerakligini yozing yoki 🎙 bilan ayting: turi, tomonlar, summa, muddat. Loyiha shu yerga yoziladi, keyin uni o‘zingiz tahrirlaysiz.',
      ph: 'Masalan: Toshkentdagi kvartira uchun 1 yillik ijara shartnomasi. Ijaraga beruvchi — Karimov A., ijarachi — Saidova D. Oyiga 5 mln so‘m, har oyning 10-sanasigacha.',
      go: 'Yozish', price: 'Narxi: 1 ta hujjat yaratish', left: 'qoladi: {n}', busy: 'Loyiha yozilmoqda…', empty: 'Avval qanday hujjat kerakligini yozing.',
      hide: 'Yopish', ready: 'Loyiha tayyor. Endi uni tekshiring — matnga hech narsa o‘z-o‘zidan kiritilmaydi, takliflarni o‘zingiz qabul qilasiz.',
      spell: 'Imlo va grammatika', legal: 'Qonunchilikka muvofiqlik (lex.uz)', units: '{u} birlik', unitsChat: '{u} chat birligi', after: 'qoladi: {r}',
      tooBig: 'hujjat bir martaga juda katta', noQuote: 'narxini olib bo‘lmadi', done: 'allaqachon tekshirilgan — natija o‘ngdagi «Tekshiruv»da',
      moved: 'Hujjat hajmi o‘zgardi — yangi narx o‘ngdagi «Tekshiruv»da. Tekshiruv boshlanmadi, tasdiqlash uchun u yerda bosing.',
      startedSome: 'Bir tekshiruv boshlandi. Ikkinchisining narxi o‘zgardi — yangi narx o‘ngdagi «Tekshiruv»da, u yerda tasdiqlang.', checkBoth: 'Ikkalasini tekshirish', checkOne: 'Tekshirish', started: 'Tekshiruv boshlandi — natijalar o‘ngdagi «Tekshiruv»da.',
      free: 'Texnik xatolar (bepul) allaqachon tekshirilmoqda.', hidden: 'Yuborishdan oldin {n} ta nom va raqam yashiriladi — ro‘yxat o‘ngdagi «Tekshiruv»da.',
      inserted: 'Loyiha hujjatga yozildi. Tekshiruvni o‘ngdagi «Tekshiruv»dan boshlashingiz mumkin.',
      rescued: 'Loyiha tayyor, lekin hujjat yopilgan edi. Bo‘sh hujjat oching — loyihani o‘sha yerga qo‘yish taklif qilinadi.',
      rescue: 'Oldin yozilgan loyiha bor: «{t}».', put: 'Qo‘yish',
      pv: 'Ismlar, pasport, telefon va hisob raqamlari AI’ga yuborilmaydi — loyihada o‘z joyiga qaytadi.',
      conf: 'Maxfiy hujjat — DeepSeek’ga yuborilmaydi', confOn: 'Loyiha boshqa provayder orqali yoziladi (OpenAI yoki Google, AQSh). Narx o‘sha.',
      confOwner: 'Buni faqat hujjat egasi o‘zgartiradi.' },
    ru: { title: 'Пусть ИИ напишет документ?', lead: 'Напишите или скажите в 🎙, какой документ нужен: вид, стороны, сумма, срок. Проект появится здесь, дальше вы правите его сами.',
      ph: 'Например: договор аренды квартиры в Ташкенте на 1 год. Арендодатель — Каримов А., арендатор — Саидова Д. 5 млн сумов в месяц, до 10-го числа.',
      go: 'Написать', price: 'Цена: 1 создание документа', left: 'останется: {n}', busy: 'Проект пишется…', empty: 'Сначала опишите, какой документ нужен.',
      hide: 'Закрыть', ready: 'Проект готов. Теперь проверьте его — в текст ничего не вносится само, предложения вы принимаете сами.',
      spell: 'Орфография и грамматика', legal: 'Соответствие законодательству (lex.uz)', units: '{u} ед.', unitsChat: '{u} ед. чата', after: 'останется: {r}',
      tooBig: 'документ слишком большой за раз', noQuote: 'не удалось узнать цену', done: 'уже проверен — результат справа, во вкладке «Проверка»',
      moved: 'Объём документа изменился — новая цена справа, во вкладке «Проверка». Проверка не запущена, подтвердите там.',
      startedSome: 'Одна проверка запущена. Цена второй изменилась — новая цена справа, во вкладке «Проверка», подтвердите там.', checkBoth: 'Проверить оба', checkOne: 'Проверить', started: 'Проверка запущена — результаты справа, во вкладке «Проверка».',
      free: 'Технические ошибки (бесплатно) уже проверяются.', hidden: 'Перед отправкой будет скрыто имён и номеров: {n} — список справа, во вкладке «Проверка».',
      inserted: 'Проект вписан в документ. Проверку можно запустить справа, во вкладке «Проверка».',
      rescued: 'Проект готов, но документ уже закрыт. Откройте пустой документ — там будет предложено вставить проект.',
      rescue: 'Есть ранее написанный проект: «{t}».', put: 'Вставить',
      pv: 'Имена, паспорт, телефон и номера счетов не уходят в ИИ — в проекте они возвращаются на свои места.',
      conf: 'Конфиденциальный документ — не отправляется в DeepSeek', confOn: 'Проект пишется через другого провайдера (OpenAI или Google, США). Цена та же.',
      confOwner: 'Это меняет только владелец документа.' },
  };
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; if (typeof x === 'string' && v) Object.keys(v).forEach(function (n) { x = x.split('{' + n + '}').join(v[n]); }); return x; }

  /** The request -> the draft endpoint's two fields: the first sentence names the document (its kind), the whole text is the details.
      A stop after an initial ("A. Valiyev") or a short abbreviation ("sh.", "ul.") does not end the sentence (2026-12-14 audit, item 14). */
  // place and name abbreviations never end the sentence; a sum's unit ends it when a capital follows ("5 mln. Muddat")
  var ABBR = /^(sh|sh\.|y|yil|g|ul|ko'ch|ko‘ch|kўch|mfy|t|d|va|h|k|r|n|№|ст|ул|д|г|т|п|кв|им|см|пр|просп|обл|р-н)$/i;
  var UNIT = /^(mln|mlrd|so'm|so‘m|ming|ming\.|руб|сум|тыс|млн|млрд|долл|ам)$/i;
  function firstSentence(t) {
    var re = /[.!?](?=\s|$)/g, m;
    while ((m = re.exec(t))) {
      if (m.index < 3) continue;
      var before = t.slice(0, m.index), word = (before.match(/(\S+)$/) || ['', ''])[1].replace(/^[("«]+/, '');
      if (t[m.index] === '.') {
        if (/^\p{L}$/u.test(word) || ABBR.test(word)) continue;
        if (UNIT.test(word) && !/^\s*\p{Lu}/u.test(t.slice(m.index + 1))) continue;
      }
      return before;
    }
    return t;
  }
  function split(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    var first = firstSentence(t).trim();
    if (first.length > 120) first = first.slice(0, 120).replace(/\s+\S*$/, '');
    return { docType: first || t.slice(0, 120), details: t.slice(0, 6000) };
  }
  /** The new document's title: the draft's own heading ("IJARA SHARTNOMASI") when it has one, else the kind from the
      request up to its first comma - never the people, sums and dates the request goes on with. */
  function titleFor(html, docType) {
    var h = String(html || '').match(/<(h[1-4]|p)\b[^>]*>([\s\S]*?)<\/\1>/i), head = '';
    if (h) head = h[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    var isHeading = h && (/^h/i.test(h[1]) || (head === head.toUpperCase() && /[A-ZА-ЯЁЎҚҒҲ]{3}/u.test(head)));
    if (isHeading && head.length >= 3 && head.length <= 90) return head;
    return String(docType || '').split(/[,;:(]|\s[–—-]\s/)[0].trim().slice(0, 90);
  }
  J.editorDraftTitle = titleFor;
  J.editorDraftSplit = split;

  /* A paid draft is never thrown away (2026-12-14 audit, item 4): if the card is closed while the draft is written,
     the draft still goes into the document; if the document itself was closed, it waits in this tab for the next
     empty document. */
  var RKEY = 'jai.editorDraftRescue', RTTL = 24 * 3600 * 1000;
  function rescueGet() {
    try { var x = JSON.parse(G.sessionStorage.getItem(RKEY) || 'null'); return x && x.html && Date.now() - x.at < RTTL ? x : null; } catch (e) { return null; }
  }
  function rescueSet(x) { try { if (x) G.sessionStorage.setItem(RKEY, JSON.stringify(x)); else G.sessionStorage.removeItem(RKEY); } catch (e) { /* private mode */ } }
  J.editorDraftRescue = { get: rescueGet, set: rescueSet };

  /**
   * The card above an empty document. o: { canWrite, docId, flush, title(), setTitle(t), untitled, check: { spell, legal }, showCheck() }
   * check.spell / check.legal: { quote() -> Promise<quote|null>, run() } from editor-check.js / editor-ai.js.
   */
  J.editorDraft = function (v, ed, o) {
    if (!o.canWrite || !J.hasService || !J.hasService('draft')) return null;
    var scroller = $('.ed-scroll', v), paper = $('.ed-paper', v);
    if (!scroller || !paper) return null;
    var card = J.h('<div class="ed-draft card" data-print="no"></div>'), busy = false, phase = 'ask', closed = false, dismissed = false;
    scroller.insertBefore(card, paper);

    function priceLine() {
      var sv = J.svc ? J.svc('draft') : null, rem = sv && sv.remaining != null && !(J.isStaff && J.isStaff()) ? sv.remaining : null;
      return s('price') + (rem == null ? '' : ' · ' + s('left', { n: Math.max(0, rem - 1) }));
    }
    function drawAsk() {
      card.innerHTML = '<div class="ed-draft-h"><b></b><button type="button" class="ed-x" data-a="x" aria-label="' + esc(s('hide')) + '">×</button></div><p class="muted ed-draft-l"></p>' +
        '<textarea class="inp ed-draft-in" rows="4" maxlength="6000"></textarea><div class="ed-draft-pv muted"></div>' +
        '<div class="ed-draft-f"><span class="muted ed-draft-p"></span><button class="pill sm" type="button" data-a="go">' + esc(s('go')) + ' →</button></div>';
      $('b', card).textContent = s('title'); $('.ed-draft-l', card).textContent = s('lead');
      var ta = $('textarea', card); ta.placeholder = s('ph'); ta.setAttribute('aria-label', s('title'));
      $('.ed-draft-p', card).textContent = priceLine();
      $('[data-a=go]', card).onclick = go;
      $('[data-a=x]', card).onclick = close;
      drawPv();
      ta.onkeydown = function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } };
      var rs = rescueGet();
      if (rs) {
        var row = J.h('<div class="ed-draft-f"><span class="muted"></span><button class="pill sm" type="button" data-a="put"></button></div>');
        $('span', row).textContent = s('rescue', { t: rs.docType || '' }); $('button', row).textContent = s('put');
        $('button', row).onclick = function () { if (busy) return; rescueSet(null); put(rs.html, rs.docType, true); };
        card.insertBefore(row, $('textarea', card));
      }
    }
    /* what stays here (2026-12-14 audit, item 9): the names go to AI as tags and come back in place; "Maxfiy hujjat"
       is the document's own switch (the owner turns it, here too - an empty document has no check panel yet) */
    function drawPv() {
      var box = $('.ed-draft-pv', card), c = o.conf;
      if (!box) return;
      box.innerHTML = '<p>' + (J.icon ? J.icon('lock') : '') + '<span></span></p>' + (c ? '<label class="ed-pv-l"' + (c.owner ? '' : ' title="' + esc(s('confOwner')) + '"') +
        '><input type="checkbox" data-a="conf"' + (c.on ? ' checked' : '') + (c.owner && !busy ? '' : ' disabled') + '><span>' + esc(s('conf')) + '</span></label>' +
        (c.on ? '<p>' + esc(s('confOn')) + '</p>' : '') : '');
      $('p span', box).textContent = s('pv');
      var cf = $('[data-a=conf]', box);
      if (cf && c) cf.onchange = async function () { cf.disabled = true; var want = cf.checked; var ok = await c.set(want); if (!ok) cf.checked = !want; drawPv(); };
    }
    // the switch changed (here, in the check panel, or by the owner in another tab): the line follows
    if (o.conf && o.conf.subs) o.conf.subs.push(function () { if (phase === 'ask' && document.body.contains(card)) drawPv(); });
    // closed while the draft is written: the card goes, the paid draft still comes into the document
    function close() { closed = true; if (busy) dismissed = true; card.remove(); }

    /** The draft into the document as an ordinary edit (saved, shared live, undone with ↶); then the check offer. */
    function put(raw, docType, offer) {
      var html = J.cleanHtml ? J.cleanHtml(raw) : raw;
      phase = 'check'; // before the edit: the edit's own update must not close the card
      // Text typed meanwhile stays; the draft goes after it.
      if (ed.isEmpty) ed.chain().focus('start').setContent(html, { emitUpdate: true }).run();
      else ed.chain().focus('end').insertContentAt(ed.state.doc.content.size, html).run();
      var cur = (o.title() || '').trim();
      var title = titleFor(html, docType);
      if (title && (!cur || cur === o.untitled)) o.setTitle(title);
      if (!offer) return;
      if (o.showCheck) o.showCheck();
      offerCheck();
    }

    async function go() {
      if (busy) return;
      var ta = $('textarea', card), text = ta ? ta.value.trim() : '';
      if (text.length < 8) { J.toast(s('empty')); if (ta) ta.focus(); return; }
      var req = split(text), btn = $('[data-a=go]', card);
      busy = true; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + esc(s('busy')); ta.readOnly = true;
      var cf = $('[data-a=conf]', card); if (cf) cf.disabled = true;
      var body = { docType: req.docType, details: req.details, hide: o.hide ? o.hide() : [] };
      if (o.docId) body.docId = o.docId; // one draft per document: a co-author's second press is refused unpaid
      if (o.conf && o.conf.on) body.confidential = true;
      var r = await J.api('/api/draft/ai-generate', { method: 'POST', body: body });
      busy = false;
      J.refreshTariff && J.refreshTariff();
      var shown = document.body.contains(card), alive = !ed.isDestroyed;
      if (!r.ok || !r.data || !r.data.html) {
        if (shown) { btn.disabled = false; btn.textContent = s('go') + ' →'; ta.readOnly = false; drawPv(); }
        if (!(J.handleLimit && J.handleLimit(r.data))) J.toast(J.errMsg(r.data), 6000);
        return;
      }
      // the document was closed meanwhile: keep the paid draft for the next empty document in this tab
      if (!alive || (!shown && !dismissed)) { rescueSet({ html: r.data.html, docType: req.docType, at: Date.now() }); J.toast(s('rescued'), 8000); return; }
      if (!shown || dismissed) { put(r.data.html, req.docType, false); J.toast(s('inserted'), 6000); return; }
      put(r.data.html, req.docType, true);
    }

    /* the paid checks: both prices first (nothing is charged for a price), then one press starts both */
    async function offerCheck() {
      card.innerHTML = '<div class="ed-draft-h"><b></b><button type="button" class="ed-x" data-a="x" aria-label="' + esc(s('hide')) + '">×</button></div><p class="ed-draft-l"></p>' +
        '<div class="ed-draft-q"><span class="spin"></span></div>';
      $('b', card).textContent = s('ready'); $('[data-a=x]', card).onclick = close;
      $('.ed-draft-l', card).textContent = s('free');
      await o.flush();
      // the check panel opens beside the card: what is hidden before sending (F2c) is shown there, above its own price
      if (o.showCheck) o.showCheck();
      var C = o.check || {}, rows = [], runs = [];
      var parts = [['spell', C.spell, 'unitsChat'], ['legal', C.legal, 'units']];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!p[1]) continue;
        var q = null;
        try { q = await p[1].quote(); } catch (e) { q = null; }
        if (closed) return;
        var line = esc(s(p[0])) + ' — ';
        if (q && q.done) line += '<span class="muted">' + esc(s('done')) + '</span>';
        else if (!q) line += '<span class="muted">' + esc(s('noQuote')) + '</span>';
        else if (q.fits === false) line += '<span class="muted">' + esc(s('tooBig')) + '</span>';
        else {
          line += '<b>' + esc(s(p[2], { u: q.units || 1 })) + '</b>' + (q.unlimited || q.remainingAfter == null ? '' : ' <span class="muted">· ' + esc(s('after', { r: q.remainingAfter })) + '</span>');
          if (q.privacy && q.privacy.count) line += '<br><span class="muted">' + esc(s('hidden', { n: q.privacy.count })) + '</span>';
          runs.push(p[1]);
        }
        rows.push('<li>' + line + '</li>');
      }
      var box = $('.ed-draft-q', card); if (!box) return;
      box.innerHTML = '<ul class="ed-draft-c">' + rows.join('') + '</ul>' + (runs.length ? '<button class="pill sm" type="button" data-a="chk">' + esc(s(runs.length > 1 ? 'checkBoth' : 'checkOne')) + ' →</button>' : '');
      var b = $('[data-a=chk]', box);
      if (b) b.onclick = async function () {
        b.disabled = true;
        if (o.showCheck) o.showCheck();
        // each run says whether it started: the legal check sizes the document again first and, if the price moved,
        // shows the new one in the panel and starts nothing (audit #21: the card said "started" all the same)
        var got = await Promise.all(runs.map(function (x) { try { return Promise.resolve(x.run()).catch(function () { return false; }); } catch (e) { return false; } }));
        var started = got.filter(function (g) { return g !== false; }).length;
        J.toast(started === runs.length ? s('started') : (started ? s('startedSome') : s('moved')), 7000);
        close();
      };
    }

    // the card is for an empty document: once it has text of its own (typed, pasted, a co-editor's), the card goes
    function sync() { if (!busy && phase === 'ask' && !ed.isEmpty) close(); }
    ed.on('update', function () { if (!closed) sync(); });
    if (!ed.isEmpty) { card.remove(); return null; }
    drawAsk();
    return { el: card, close: close };
  };
})(window);
