/* Muharrir, D5: Tekshiruv paneli (docs/design/hujjat-muharriri.md §6; egasi 2026-10-30).
   A — AI'siz qoidalar (public/js/doc-check.js): bepul, darhol, matn o'zgarganda o'zi qayta tekshiradi; har bir topilgan joy
   ko'rsatiladi, aniq tuzatish bo'lsa — "Tuzatish" bir bosishda (formatlash saqlanadi, ↶ bilan qaytadi).
   B — AI imlo (src/editor/spell.js): chat birligi, narx avval ko'rsatiladi; takliflar o'zgargan so'zlar bilan chiqadi,
   faqat "Qabul qilish"dan keyin kiritiladi (birinchisidan oldin versiya saqlanadi). Raqam, sana, ism, qo'shtirnoq ichi
   o'zgartirilgan taklifni server o'zi tashlaydi. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var S = {
    uz: { btn: 'Tekshiruv', title: 'Tekshiruv', rules: 'Texnik xatolar', free: 'bepul', clean: 'Texnik xato topilmadi.', show: 'Ko‘rsatish', fix: 'Tuzatish', fixAll: 'Hammasini tuzatish ({n})',
      fixed: 'Tuzatildi', changed: 'Matn o‘zgargan — qayta tekshirildi.', noFix: 'Buni avtomatik tuzatib bo‘lmaydi — qo‘lda tekshiring.', weak: 'Tekshirib ko‘ring:', rv: 'AI bilan qayta ko‘rish', rvNote: 'Bepul. AI’ga faqat topilmalar va ularning bandlari yuboriladi.', rvConf: 'Maxfiy hujjat: topilmalar AI’ga yuborilmaydi.', rvRun: 'AI topilmalarni ko‘rib chiqmoqda…', rvDone: 'AI {n} ta topilmani xato emas deb topdi.', rvNone: 'AI barcha topilmalarni tasdiqladi.', aiReal: 'AI tasdiqladi.', aiFalse: 'AI: xato emas.', aiUnsure: 'AI ham aniq ayta olmadi.', readonly: 'Tuzatishni faqat tahrirlovchi kirita oladi.',
      k: { mixed_script: 'So‘z ichida lotin va kirill harf', alphabet_mix: 'Eski va yangi alifbo aralash', numbering: 'Raqamlash uzilgan', amount_words: 'Summa raqamda va so‘zda farq qiladi',
        term_case: 'Ta’riflangan atama boshqacha yozilgan', date_format: 'Sana har xil yozilgan', unpaired: 'Qo‘shtirnoq yoki qavs juftsiz', repeat_word: 'So‘z takrorlangan',
        double_space: 'Ortiqcha bo‘sh joy', space_punct: 'Tinish belgisidan oldin bo‘sh joy' },
      m: { mixed_script: '«{w}» ichida ikki yozuv harfi bor (tashqi ko‘rinishi bir xil, lekin qidiruvda topilmaydi).', alphabet_mix: 'Hujjatning ko‘pi {to} yozuvda: «{w}» shunga moslanadi.',
        numbering: '{prev} dan keyin {n} keldi ({want} bo‘lishi kerak). Tuzatish keyingi bandlarni ham ketma-ket qiladi.', amount_words: 'Raqamda {d}, so‘zda {s}.',
        term_case: 'Atama «{t}» deb ta’riflangan.', date_format: 'Hujjatdagi sanalarning ko‘pi {f} ko‘rinishida.', unpaired: '«{c}» belgisining jufti yo‘q.', repeat_word: '«{w}» ikki marta ketma-ket.',
        double_space: 'Ikki yoki undan ortiq bo‘sh joy.', space_punct: '«{p}» oldidagi bo‘sh joy ortiqcha.' },
      old: 'eski lotin', neu: 'yangi lotin', fmt: { dot: 'kk.oo.yyyy', iso: 'yyyy-oo-kk', long: '«2026 yil 30 sentyabr»' },
      ai: 'AI imlo tekshiruvi', aiIntro: 'Imlo, grammatika va tinish belgilari. Raqam, sana, ism va qo‘shtirnoq ichi hech qachon o‘zgartirilmaydi. Takliflarni o‘zingiz qabul qilasiz.',
      price: 'Narxini ko‘rish', cost: '{c} belgi — {u} chat birligi. Qoladi: {r}.', costUnl: '{c} belgi — {u} chat birligi.', run: 'Tekshirish', running: 'Imlo tekshirilmoqda…',
      changedPrice: 'Hujjat hajmi o‘zgardi — narx yangilandi, birlik yechilmadi. Yangi narxni ko‘rib, yana bosing.',
      tooBig: 'Bir martada {m} belgigacha tekshiriladi.', none: 'Imlo xatosi topilmadi.', accept: 'Qabul qilish', reject: 'Rad etish', acceptAll: 'Hammasini qabul qilish ({n})',
      gone: 'Bu xatoboshi o‘zgargan — taklif endi mos emas.', dropped: '{n} ta taklif tashlandi: raqam, sana, ism yoki qo‘shtirnoq ichini o‘zgartirgan.', failed: '{n} ta xatboshi tekshirilmadi (AI javob bermadi).', failedRefund: '{n} ta xatboshi tekshirilmadi (AI javob bermadi) — birlik qaytarildi.',
      verLabel: 'Imlo tuzatishidan oldin', verRules: 'Tekshiruv tuzatishidan oldin', done: 'Qabul qilindi',
      pv: 'Rekvizitlar bo‘limi yuborilmaydi; tomonlar nomi va siz qo‘shgan so‘zlar yashirib yuboriladi.', pvConf: 'Maxfiy hujjat: DeepSeek’ga yuborilmaydi.', pvHeld: 'Rekvizitlar bo‘limi tekshirilmadi: {n} ta xatboshi yuborilmadi.', tooLong: '{n} ta xatboshi 5 000 belgidan uzun — tekshirilmadi (bo‘lib yozsangiz, tekshiriladi).' },
    ru: { btn: 'Проверка', title: 'Проверка', rules: 'Технические ошибки', free: 'бесплатно', clean: 'Технических ошибок нет.', show: 'Показать', fix: 'Исправить', fixAll: 'Исправить все ({n})',
      fixed: 'Исправлено', changed: 'Текст изменился — проверено заново.', noFix: 'Автоматически не исправить — проверьте вручную.', weak: 'Проверьте:', rv: 'Перепроверить с ИИ', rvNote: 'Бесплатно. В ИИ уходят только находки и их абзацы.', rvConf: 'Конфиденциальный документ: находки в ИИ не отправляются.', rvRun: 'ИИ проверяет находки…', rvDone: 'ИИ счёл ошибочными {n} находок.', rvNone: 'ИИ подтвердил все находки.', aiReal: 'ИИ подтвердил.', aiFalse: 'ИИ: не ошибка.', aiUnsure: 'ИИ тоже не уверен.', readonly: 'Исправлять может только редактор.',
      k: { mixed_script: 'Латиница и кириллица в одном слове', alphabet_mix: 'Старый и новый алфавит вперемешку', numbering: 'Нумерация нарушена', amount_words: 'Сумма цифрами и прописью не совпадает',
        term_case: 'Определённый термин написан иначе', date_format: 'Даты в разном формате', unpaired: 'Непарная кавычка или скобка', repeat_word: 'Повтор слова',
        double_space: 'Лишний пробел', space_punct: 'Пробел перед знаком препинания' },
      m: { mixed_script: 'В «{w}» буквы двух алфавитов (выглядят одинаково, но поиск их не найдёт).', alphabet_mix: 'Большая часть документа — {to}: «{w}» приводится к нему.',
        numbering: 'После {prev} идёт {n} (должно быть {want}). Исправление перенумерует и следующие пункты.', amount_words: 'Цифрами {d}, прописью {s}.',
        term_case: 'Термин определён как «{t}».', date_format: 'Большинство дат в формате {f}.', unpaired: 'У «{c}» нет пары.', repeat_word: '«{w}» дважды подряд.',
        double_space: 'Два и более пробела.', space_punct: 'Пробел перед «{p}» лишний.' },
      old: 'старая латиница', neu: 'новая латиница', fmt: { dot: 'дд.мм.гггг', iso: 'гггг-мм-дд', long: '«2026 yil 30 sentyabr»' },
      ai: 'ИИ-проверка орфографии', aiIntro: 'Орфография, грамматика и пунктуация. Числа, даты, имена и текст в кавычках не меняются никогда. Предложения принимаете вы.',
      price: 'Узнать стоимость', cost: '{c} знаков — {u} ед. чата. Останется: {r}.', costUnl: '{c} знаков — {u} ед. чата.', run: 'Проверить', running: 'Идёт проверка…',
      changedPrice: 'Объём документа изменился — цена обновлена, единицы не списаны. Посмотрите новую цену и нажмите ещё раз.',
      tooBig: 'За раз проверяется до {m} знаков.', none: 'Ошибок не найдено.', accept: 'Принять', reject: 'Отклонить', acceptAll: 'Принять все ({n})',
      gone: 'Абзац изменился — предложение больше не подходит.', dropped: 'Отброшено предложений: {n} (меняли числа, даты, имена или текст в кавычках).', failed: 'Не проверено абзацев: {n} (ИИ не ответил).', failedRefund: 'Не проверено абзацев: {n} (ИИ не ответил) — единица возвращена.',
      verLabel: 'До исправления орфографии', verRules: 'До исправлений проверки', done: 'Принято',
      pv: 'Раздел реквизитов не отправляется; названия сторон и добавленные вами слова отправляются скрытыми.', pvConf: 'Конфиденциальный документ: не отправляется в DeepSeek.', pvHeld: 'Раздел реквизитов не проверялся: не отправлено абзацев — {n}.', tooLong: 'Абзацев длиннее 5 000 знаков: {n} — не проверены (разбейте абзац, и он будет проверен).' },
  };
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; if (typeof x === 'string' && v) Object.keys(v).forEach(function (n) { x = x.split('{' + n + '}').join(v[n]); }); return x; }
  J.editorCheckLabel = function () { return s('btn'); };
  var SAFE_ALL = { double_space: 1, space_punct: 1, mixed_script: 1, alphabet_mix: 1, repeat_word: 1, date_format: 1, term_case: 1 };

  /** The document's text blocks with a char -> position map (a hard break counts as one '\n'). */
  function blocksOf(ed) {
    var out = [];
    ed.state.doc.descendants(function (node, pos) {
      if (!node.isTextblock) return true;
      var text = '', map = [], cell = null;
      // a paragraph in a table cell: its table and column, so a list is counted per column (doc-check.js numbering)
      try {
        var $p = ed.state.doc.resolve(pos);
        for (var d = $p.depth; d > 1; d--) {
          var nm = $p.node(d).type.name;
          if (nm === 'tableCell' || nm === 'tableHeader') { cell = { table: $p.before(d - 2), col: $p.index(d - 1) }; break; }
        }
      } catch (e) { cell = null; }
      node.forEach(function (child, off) {
        var at = pos + 1 + off;
        if (child.isText) { for (var i = 0; i < child.text.length; i++) { text += child.text[i]; map.push(at + i); } }
        else { text += '\n'; map.push(at); }
      });
      map.push(pos + 1 + node.content.size);
      out.push({ text: text.replace(/ /g, ' '), raw: text, map: map, pos: pos, cell: cell });
      return false;
    });
    return out;
  }
  function posOf(b, off) { return b.map[Math.min(off, b.map.length - 1)]; }

  J.editorCheck = function (v, ed, o) {
    var side = J.h('<aside class="ed-side ed-chk" hidden></aside>');
    $('.ed-main', v).appendChild(side);
    var issues = [], blocks = [], spell = null, quote = null, busy = false, versioned = false, timer = null, doneSpell = {};
    /* the AI second look (src/editor/check-review.js): a verdict per finding, kept while the finding stays the same */
    var aiv = {}, rvBusy = false, RV = { mixed_script: 1, alphabet_mix: 1, numbering: 1, amount_words: 1, term_case: 1, date_format: 1, unpaired: 1, repeat_word: 1 };
    function keyOf(x) { return x.kind + '|' + x.found + '|' + (blocks[x.block] ? blocks[x.block].text : ''); }
    function live() { return issues.filter(function (x) { return !(x.ai && x.ai.v === 'false'); }); }

    function head() { return '<div class="ed-sh"><b>' + esc(s('title')) + '</b><button type="button" class="ed-x" data-a="close" aria-label="×">×</button></div>'; }
    function msg(x) {
      var p = x.params || {}, M = s('m');
      return (M[x.kind] || '').replace('{w}', x.found).replace('{to}', p.to === 'old' ? s('old') : s('neu')).replace('{prev}', p.prev).replace('{n}', p.n).replace('{want}', p.want)
        .replace('{d}', (J.fmtNum ? J.fmtNum(p.digits) : p.digits) + (p.cents != null ? ',' + p.cents : '')).replace('{s}', (J.fmtNum ? J.fmtNum(p.words) : p.words) + (p.wcents != null ? ',' + (p.wcents < 10 ? '0' : '') + p.wcents : (p.cents != null ? ',' + p.cents : ''))).replace('{t}', p.term).replace('{f}', (s('fmt') || {})[p.main] || p.main)
        .replace('{c}', p.c).replace('{p}', p.p);
    }
    function snippet(x) {
      var t = blocks[x.block] ? blocks[x.block].text : '', a = Math.max(0, x.from - 28), b = Math.min(t.length, x.to + 28);
      var vis = function (z) { return esc(z).replace(/ {2,}/g, function (m) { return m.split('').map(function () { return '·'; }).join(''); }); };
      return (a > 0 ? '…' : '') + vis(t.slice(a, x.from)) + '<mark class="ed-chk-hit">' + (vis(t.slice(x.from, x.to)) || '·') + '</mark>' + vis(t.slice(x.to, b)) + (b < t.length ? '…' : '');
    }
    // U5a: the place in light blue (editor.js J.editorSpot); the panel steps aside on a phone
    function show(x) {
      var b = blocks[x.block]; if (!b) return;
      J.editorSpot(ed, { from: posOf(b, x.from), to: posOf(b, Math.max(x.to, x.from + 1)) }, side);
    }
    /** Apply edits made on `snap` (block texts at check time); refused when a block changed since. */
    function apply(edits, snap) {
      var now = blocksOf(ed);
      if (edits.some(function (e) { return !now[e.block] || now[e.block].text !== snap[e.block]; })) { J.toast(s('changed')); run(); return false; }
      var list = edits.slice().sort(function (a, b) { return b.block - a.block || b.from - a.from; });
      var tr = ed.state.tr;
      list.forEach(function (e) {
        var b = now[e.block], from = posOf(b, e.from), to = posOf(b, e.to);
        if (e.text) tr.insertText(e.text, from, to); else tr.delete(from, to);
      });
      if (!tr.docChanged) return false;
      ed.view.dispatch(tr); o.changed();
      return true;
    }
    async function keepVersion(label) {
      if (versioned) return; versioned = true;
      await o.flush();
      await J.api('/api/editor/docs/' + encodeURIComponent(o.id) + '/versions', { method: 'POST', body: { label: label } });
    }

    /** The AI second look: the findings not yet seen (40 at most) with their paragraphs; free, capped a day (server). */
    async function review() {
      if (rvBusy || (o.conf && o.conf.on)) return;
      var todo = issues.filter(function (x) { return !x.ai && RV[x.kind]; }).slice(0, 40);
      if (!todo.length) return;
      rvBusy = true; draw();
      await o.flush();
      var items = todo.map(function (x, i) {
        var prev = '';
        for (var j = x.block - 1; j >= 0; j--) if (blocks[j] && blocks[j].text.trim()) { prev = blocks[j].text; break; }
        return { k: String(i), kind: x.kind, found: x.found, msg: msg(x), para: blocks[x.block] ? blocks[x.block].text : '', prev: prev };
      });
      var r = await J.api('/api/editor/docs/' + encodeURIComponent(o.id) + '/check-review', { method: 'POST', body: { items: items, lang: J.lang, hide: o.hide ? o.hide.list.slice(0, 20) : [] } });
      rvBusy = false;
      if (!r.ok) { J.toast(J.errMsg(r.data)); if (!side.hidden) draw(); return; }
      var no = 0;
      (r.data.results || []).forEach(function (y) { var x = todo[Number(y.k)]; if (!x) return; aiv[keyOf(x)] = { v: y.v, why: y.why || '' }; if (y.v === 'false') no++; });
      J.toast(no ? s('rvDone', { n: no }) : s('rvNone'));
      run();
    }
    function run() {
      blocks = blocksOf(ed);
      issues = G.JAIDocCheck ? G.JAIDocCheck.run(blocks.map(function (b) { return b.text; }), blocks.map(function (b) { return b.cell; })) : [];
      issues.forEach(function (x) { var r = aiv[keyOf(x)]; if (r) { x.ai = r; if (r.v === 'unsure') x.weak = true; } });
      if (!side.hidden) draw(); else paintPreview();
      // F1b: the dock shows the count on its "Tekshiruv" tab and marks every place (editor.js)
      if (o.onRun) o.onRun();
    }
    function draw() {
      var snap = blocks.map(function (b) { return b.text; });
      var groups = {}; issues.forEach(function (x) { (groups[x.kind] = groups[x.kind] || []).push(x); });
      var html = head() + '<div class="ed-ai-h">' + esc(s('rules')) + ' · ' + esc(s('free')) + '</div>';
      if (!issues.length) html += '<p class="muted ed-ai-p">' + esc(s('clean')) + '</p>';
      var toReview = issues.filter(function (x) { return !x.ai && RV[x.kind]; }).length;
      if (o.canWrite && (toReview || rvBusy)) {
        var cf = !!(o.conf && o.conf.on);
        html += '<div class="ed-chk-rv">' + (rvBusy ? '<span class="spin"></span><span class="muted">' + esc(s('rvRun')) + '</span>'
          : cf ? '<span class="muted">' + esc(s('rvConf')) + '</span>'
          : '<button type="button" class="pill sm ghost" data-a="rv">' + esc(s('rv')) + '</button><small class="muted">' + esc(s('rvNote')) + '</small>') + '</div>';
      }
      if (!o.canWrite && issues.length) html += '<p class="muted ed-ai-p">' + esc(s('readonly')) + '</p>';
      html += '<div class="ed-chk-g"></div>';
      if (o.canWrite) html += '<div class="ed-ai-h ed-chk-aih">' + esc(s('ai')) + '</div><div class="ed-chk-ai"></div>';
      side.innerHTML = html;
      $('[data-a=close]', side).onclick = function () { side.hidden = true; };
      var rvb = $('[data-a=rv]', side); if (rvb) rvb.onclick = function () { review(); };
      var host = $('.ed-chk-g', side);
      (G.JAIDocCheck ? G.JAIDocCheck.KINDS : []).forEach(function (kind) {
        var list = groups[kind]; if (!list) return;
        var fixable = list.filter(function (x) { return x.edits.length && !x.weak && !(x.ai && x.ai.v === 'false'); }); // a "please check" is never fixed in bulk
        var g = J.h('<div class="ed-chk-grp"><div class="ed-chk-gh"><b></b><span class="muted"></span>' +
          (o.canWrite && SAFE_ALL[kind] && fixable.length > 1 ? '<button type="button" class="link" data-a="all">' + esc(s('fixAll', { n: fixable.length })) + '</button>' : '') + '</div></div>');
        $('b', g).textContent = s('k')[kind] || kind; $('.muted', g).textContent = '(' + list.filter(function (x) { return !(x.ai && x.ai.v === 'false'); }).length + ')';
        var ab = $('[data-a=all]', g);
        if (ab) ab.onclick = async function () {
          var all = []; fixable.forEach(function (x) { all = all.concat(x.edits); });
          // S3: a bulk fix first keeps the text as a version (Tarix), then goes in as one step (one Ctrl+Z)
          await o.flush();
          await J.api('/api/editor/docs/' + encodeURIComponent(o.id) + '/versions', { method: 'POST', body: { label: s('verRules') } });
          if (apply(all, snap)) { J.toast(s('fixed')); run(); }
        };
        list.slice(0, 50).forEach(function (x) {
          var no = !!(x.ai && x.ai.v === 'false');
          var c = J.h('<div class="ed-card ed-chk-c ed-go' + (no ? ' ed-chk-no' : '') + '" tabindex="0" title="' + esc(s('show')) + '"><p class="ed-chk-s"></p><p class="ed-chk-m"></p>' + (x.ai ? '<p class="ed-chk-why"></p>' : '') + '<div class="ed-ca">' +
            (o.canWrite && x.edits.length && !no ? '<button type="button" class="link" data-a="fix">' + esc(s('fix')) + (x.edits.length === 1 && x.edits[0].text ? ' → «' + esc(x.edits[0].text.slice(0, 40)) + '»' : '') + '</button>' : '') + '</div></div>');
          $('.ed-chk-s', c).innerHTML = snippet(x);
          $('.ed-chk-m', c).textContent = (x.weak ? s('weak') + ' ' : '') + msg(x) + (x.edits.length ? '' : ' ' + s('noFix'));
          if (x.ai) $('.ed-chk-why', c).textContent = s(x.ai.v === 'false' ? 'aiFalse' : x.ai.v === 'real' ? 'aiReal' : 'aiUnsure') + (x.ai.why ? ' ' + x.ai.why : '');
          // U5a: a click on the card (not on "Tuzatish") marks the place
          c.addEventListener('click', function (e) { if (e.target.closest('button, a')) return; show(x); });
          c.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); show(x); } });
          var fb = $('[data-a=fix]', c);
          if (fb) fb.onclick = function () { if (apply(x.edits, snap)) { J.toast(s('fixed')); run(); } };
          g.appendChild(c);
        });
        host.appendChild(g);
      });
      if (o.canWrite) drawSpell();
    }

    /* ---------- B: AI imlo ---------- */
    var base = '/api/editor/docs/' + encodeURIComponent(o.id) + '/spell';
    function drawSpell() {
      paintPreview();
      var box = $('.ed-chk-ai', side); if (!box) return;
      if (busy) { box.innerHTML = '<div class="card ed-ai-run"><span class="spin"></span><span>' + esc(s('running')) + '</span></div>'; return; }
      if (!spell) {
        box.innerHTML = '<p class="ed-ai-p">' + esc(s('aiIntro')) + '</p><div class="ed-ai-q">' + (quote ? '' : '<button class="pill sm" type="button" data-a="q">' + esc(s('price')) + '</button>') + '</div>';
        if (quote) drawQuote(box); else $('[data-a=q]', box).onclick = getQuote;
        return;
      }
      var left = spell.paragraphs.filter(function (p) { return !doneSpell[p.i]; });
      box.innerHTML = (spell.dropped && (spell.dropped.protected + spell.dropped.length) ? '<p class="muted ed-ai-by"></p>' : '') + (spell.failed ? '<p class="muted ed-ai-by ed-chk-fail"></p>' : '') +
        (spell.withheld ? '<p class="muted ed-chk-held">' + esc(s('pvHeld', { n: spell.withheld })) + '</p>' : '') +
        (spell.tooLong ? '<p class="muted ed-chk-held">' + esc(s('tooLong', { n: spell.tooLong })) + '</p>' : '') +
        (left.length > 1 ? '<div class="ed-ai-q"><button class="pill sm" type="button" data-a="acc-all">' + esc(s('acceptAll', { n: left.length })) + '</button></div>' : '') +
        (spell.paragraphs.length ? '' : '<p class="muted ed-ai-p">' + esc(s('none')) + '</p>') + '<div class="ed-chk-sp"></div>' +
        '<div class="ed-ai-q"><button class="pill sm ghost" type="button" data-a="again">' + esc(s('price')) + '</button></div>';
      var dp = $('.ed-ai-by', box); if (dp && !dp.classList.contains('ed-chk-fail')) dp.textContent = s('dropped', { n: spell.dropped.protected + spell.dropped.length });
      var fl = $('.ed-chk-fail', box); if (fl) fl.textContent = s(spell.quotaRefunded ? 'failedRefund' : 'failed', { n: spell.failed });
      $('[data-a=again]', box).onclick = function () { spell = null; quote = null; getQuote(); };
      var list = $('.ed-chk-sp', box);
      spell.paragraphs.forEach(function (p) {
        var c = J.h('<div class="ed-card ed-chk-c' + (doneSpell[p.i] ? ' ed-ai-done' : '') + '"><p class="ed-chk-d"></p><div class="ed-ca"></div></div>');
        var t = p.text, html = '', at = 0;
        p.changes.forEach(function (ch) {
          html += esc(t.slice(at, ch.from)) + (ch.to > ch.from ? '<s class="ed-chk-old">' + esc(t.slice(ch.from, ch.to)) + '</s>' : '') + (ch.text ? '<span class="ed-chk-new">' + esc(ch.text) + '</span>' : '');
          at = ch.to;
        });
        $('.ed-chk-d', c).innerHTML = html + esc(t.slice(at));
        var ca = $('.ed-ca', c);
        if (doneSpell[p.i]) ca.innerHTML = '<span class="muted">' + esc(doneSpell[p.i] === 'acc' ? s('done') : s('reject')) + '</span>';
        else {
          ca.innerHTML = '<button type="button" class="link" data-a="acc">' + esc(s('accept')) + '</button><button type="button" class="link" data-a="rej">' + esc(s('reject')) + '</button>';
          $('[data-a=acc]', c).onclick = async function () { if (await acceptSpell([p])) drawSpell(); };
          $('[data-a=rej]', c).onclick = function () { doneSpell[p.i] = 'rej'; drawSpell(); };
        }
        list.appendChild(c);
      });
      var aa = $('[data-a=acc-all]', box); if (aa) aa.onclick = async function () { await acceptSpell(left); drawSpell(); };
    }
    /* S3 (the owner 2026-12-22 "Chiqar va yig'"): the open spelling proposals shown in the text itself while the
       panel is open - the words to go grey and struck through, the new words in light blue, a ✓ / ✕ after each
       paragraph's last change. Decorations only (editor bundle b=5): nothing is in the text until it is accepted. */
    function paintPreview() {
      if (!ed.commands.setPreview) return;
      var list = [];
      if (spell && !side.hidden && document.body.contains(side)) {
        var now = blocksOf(ed), used = {};
        spell.paragraphs.forEach(function (p) {
          if (doneSpell[p.i]) return;
          var k = -1; for (var i = 0; i < now.length; i++) if (!used[i] && now[i].text === p.text) { k = i; break; }
          if (k < 0) return; used[k] = 1;
          p.changes.forEach(function (ch, j) {
            list.push({ id: p.i, from: posOf(now[k], ch.from), to: posOf(now[k], ch.to), text: ch.text || '', buttons: j === p.changes.length - 1, okLabel: s('accept'), noLabel: s('reject') });
          });
        });
      }
      ed.commands.setPreview(list);
    }
    ed.view.dom.addEventListener('jai-preview', async function (e) {
      var d = e.detail || {}, p = spell && spell.paragraphs.filter(function (x) { return x.i === d.id; })[0];
      if (!p || doneSpell[p.i] || !o.canWrite) return;
      if (d.ok) await acceptSpell([p]); else doneSpell[p.i] = 'rej';
      drawSpell();
    });
    // the panel shown or hidden (by its own x or the dock): the preview follows
    if (G.MutationObserver) new G.MutationObserver(function () { paintPreview(); }).observe(side, { attributes: true, attributeFilter: ['hidden'] });
    /** A paragraph's changes go in where its text still stands exactly as it was checked; else it is named as changed. */
    async function acceptSpell(list) {
      await keepVersion(s('verLabel'));
      var now = blocksOf(ed), edits = [], snap = now.map(function (b) { return b.text; }), any = false;
      list.forEach(function (p) {
        var k = -1; for (var i = 0; i < now.length; i++) if (now[i].text === p.text && !edits.some(function (e) { return e.block === i; })) { k = i; break; }
        if (k < 0) { doneSpell[p.i] = 'rej'; J.toast(s('gone')); return; }
        p.changes.forEach(function (ch) { edits.push({ block: k, from: ch.from, to: ch.to, text: ch.text }); });
        doneSpell[p.i] = 'acc'; any = true;
      });
      if (any && edits.length) apply(edits, snap);
      run();
      return any;
    }
    async function getQuote() {
      var box = $('.ed-chk-ai', side); if (box) box.innerHTML = '<span class="spin"></span>';
      await o.flush();
      var r = await J.api(base + '/quote', { method: 'POST', body: {} });
      if (!r.ok) { if (box) { box.innerHTML = '<p class="err"></p>'; $('p', box).textContent = J.errMsg(r.data); } return; }
      quote = r.data; drawSpell();
    }
    function drawQuote(box) {
      var q = $('.ed-ai-q', box);
      if (quote.fits === false) { q.innerHTML = '<div class="note warn"></div>'; $('.note', q).textContent = s('tooBig', { m: J.fmtNum ? J.fmtNum(quote.maxChars) : quote.maxChars }); return; }
      // F2c: what the run keeps back, said before the button
      var conf = !!(o.conf ? o.conf.on : quote.confidential), pv = [quote.privacy ? s('pv') : '', conf ? s('pvConf') : ''].filter(Boolean).join(' ');
      q.innerHTML = '<div class="card ed-ai-cost"><p></p>' + (pv ? '<small class="muted ed-chk-pv">' + esc(pv) + '</small>' : '') + '<button class="pill sm" type="button" data-a="run">' + esc(s('run')) + ' →</button></div>';
      var c = J.fmtNum ? J.fmtNum(quote.chars) : quote.chars;
      $('p', q).textContent = quote.unlimited || quote.remaining == null ? s('costUnl', { c: c, u: quote.units }) : s('cost', { c: c, u: quote.units, r: quote.remainingAfter });
      $('[data-a=run]', q).onclick = runSpell;
    }
    async function runSpell() {
      if (busy) return; busy = true; drawSpell();
      await o.flush();
      // F2c: the document's own words to hide (kept on the server, editor.js HIDE) are hidden here too
      var hide = o.hide ? o.hide.list.slice(0, 20) : []; // the server adds the document's kept list too (audit item 8)
      // the price shown goes with the press: if the text grew since, nothing is charged and the new price is shown (audit #16)
      var body = { confirmed: true, hide: hide }; if (quote && quote.units) body.units = quote.units;
      var r = await J.api(base, { method: 'POST', body: body });
      busy = false; quote = null;
      J.refreshTariff && J.refreshTariff();
      if (!r.ok && r.data && r.data.error === 'PRICE_CHANGED') { J.toast(s('changedPrice'), 6000); await getQuote(); return; }
      if (!r.ok) { if (!(J.handleLimit && J.handleLimit(r.data))) J.toast(J.errMsg(r.data), 6000); drawSpell(); return; }
      spell = r.data; doneSpell = {}; versioned = false; drawSpell(); // S3: each new result keeps its own "before" version
    }

    ed.on('update', function () { clearTimeout(timer); timer = setTimeout(run, 700); });
    setTimeout(run, 0);
    return {
      el: side,
      open: function () { side.hidden = false; run(); },
      hide: function () { side.hidden = true; },
      /** M1 (editor-draft.js): the AI spelling's price (free to ask), then the run the person pressed for */
      spell: o.canWrite ? { quote: async function () { await getQuote(); return quote; }, run: function () { runSpell(); return true; } } : null,
      /** F1b / F1c: how many issues the free check has now, and where each stands in the text */
      count: function () { return live().length; },
      marks: function () {
        return live().slice(0, 200).map(function (x) {
          var b = blocks[x.block]; if (!b) return null;
          var from = posOf(b, x.from), to = posOf(b, Math.max(x.to, x.from + 1));
          return to > from ? { from: from, to: to } : null;
        }).filter(Boolean);
      },
    };
  };
})(window);
