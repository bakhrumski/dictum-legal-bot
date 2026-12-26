/* AI huquqiy chat: yozish oynasi (@ hujjat, / ko'nikma), oqimli javob (bosqichlar), manbalar paneli, suhbatlar tarixi.
   Server: POST /api/legal-chat (SSE), /api/ai-chat-sessions, /api/analyze/extract, /api/analyze/scan-quote, /api/analyze/ocr-image. */
(function (G) {
  'use strict';
  var J = G.JAI, t = J.t, esc = J.esc, $ = J.$, $$ = J.$$;

  /* ================= KO'NIKMALAR =================
     kind 'chat'  — xabar serverga yuboriladi (msg: tayyor so'rov; prefix: foydalanuvchi matnidan oldin).
     kind 'nav'   — tegishli bo'limni ochadi.
     needDoc      — avval hujjat biriktirilishi kerak (tahlil va xulosa butun hujjat bo'yicha xizmat sifatida ishlaydi,
                    server narxni ko'rsatib tasdiq so'raydi: 409 DOC_COST_CONFIRM). */
  var L3 = function (uz, ru, en) { return { uz: uz, ru: ru, en: en }; };
  var BUILTIN = [
    { id: 'risk', icon: 'scan', kind: 'chat', needDoc: true, area: L3('Shartnoma', 'Договоры', 'Contracts'),
      name: L3('Shartnoma xavf tahlili', 'Анализ рисков договора', 'Contract risk review'),
      desc: L3('Xavfli bandlar, yetishmayotgan shartlar va tavsiyalar.', 'Опасные пункты, недостающие условия и рекомендации.', 'Risky clauses, missing terms and recommendations.'),
      msg: L3('Ushbu hujjatni to‘liq tahlil qiling: xavfli bandlar, yetishmayotgan shartlar va tavsiyalar.', 'Проанализируйте этот документ целиком: опасные пункты, недостающие условия и рекомендации.', 'Ushbu hujjatni to‘liq tahlil qiling: xavfli bandlar, yetishmayotgan shartlar va tavsiyalar. Answer in English.') },
    { id: 'opinion', icon: 'book', kind: 'chat', needDoc: true, area: L3('Umumiy', 'Общее', 'General'),
      name: L3('Yuridik xulosa', 'Юридическое заключение', 'Legal opinion'),
      desc: L3('Hujjat bo‘yicha rasmiy uslubdagi xulosa.', 'Заключение по документу в официальном стиле.', 'A formal opinion on the document.'),
      msg: L3('Ushbu hujjat bo‘yicha yuridik xulosa tayyorlang.', 'Подготовьте юридическое заключение по этому документу.', 'Ushbu hujjat bo‘yicha yuridik xulosa tayyorlang. Answer in English.') },
    { id: 'explain', icon: 'doc', kind: 'chat', needDoc: true, area: L3('Umumiy', 'Общее', 'General'),
      name: L3('Hujjatni oddiy tilda tushuntirish', 'Объяснить документ простым языком', 'Explain a document in plain words'),
      desc: L3('Asosiy mazmun, majburiyatlar va muddatlar.', 'Главное, обязанности и сроки.', 'Key points, obligations and deadlines.'),
      msg: L3('Ushbu hujjatning asosiy mazmunini, taraflar majburiyatlarini va muddatlarini oddiy tilda tushuntiring.', 'Объясните простым языком главное в этом документе, обязанности сторон и сроки.', 'Explain in plain English the key points of this document, the parties’ obligations and the deadlines.') },
    { id: 'deadline', icon: 'cal', kind: 'chat', area: L3('Umumiy', 'Общее', 'General'),
      name: L3('Muddatlarni aniqlash', 'Определить сроки', 'Find the deadlines'),
      desc: L3('Qonundagi muddatlar va ular qachon boshlanishi.', 'Сроки по закону и когда они начинаются.', 'Statutory deadlines and when they start.'),
      prefix: L3('Quyidagi vaziyatda qonunda belgilangan muddatlarni aniqlang va har biri qachon boshlanishini ko‘rsating: ', 'Определите сроки, установленные законом в следующей ситуации, и укажите, когда начинается каждый: ', 'List the statutory deadlines in the following situation and when each starts: ') },
    { id: 'labor', icon: 'team', kind: 'chat', area: L3('Mehnat', 'Труд', 'Employment'),
      name: L3('Mehnat nizosi bo‘yicha yo‘l', 'Порядок по трудовому спору', 'Employment dispute steps'),
      desc: L3('Xodim va ish beruvchining huquqlari, qadamlar.', 'Права работника и работодателя, шаги.', 'Rights of both sides and the steps.'),
      prefix: L3('Mehnat nizosi bo‘yicha xodim va ish beruvchining huquqlarini hamda qadamlarni tushuntiring: ', 'Объясните права работника и работодателя и шаги по трудовому спору: ', 'Explain the rights of employee and employer and the steps in this employment dispute: ') },
    { id: 'claim', icon: 'flag', kind: 'nav', to: '#/tayyorlash?type=claim', area: L3('Sud', 'Суд', 'Litigation'),
      name: L3('Talabnoma yoki ariza', 'Претензия или заявление', 'Demand letter or application'),
      desc: L3('Loyiha hujjat tayyorlash bo‘limida ochiladi.', 'Проект открывается в разделе подготовки.', 'Opens a draft in Drafting.') },
    { id: 'draft', icon: 'pen', kind: 'nav', to: '#/tayyorlash', area: L3('Hujjatlar', 'Документы', 'Documents'),
      name: L3('Hujjat yaratish', 'Создать документ', 'Draft a document'),
      desc: L3('Shablondan yoki AI bilan: shartnoma, buyruq, ariza.', 'По шаблону или с AI: договор, приказ, заявление.', 'From a template or with AI: contract, order, application.') },
    { id: 'lawyer', icon: 'scale', kind: 'nav', to: '#/advokatlar', area: L3('Advokatura', 'Адвокатура', 'Bar'),
      name: L3('Advokat topish', 'Найти адвоката', 'Find an attorney'),
      desc: L3('Litsenziyali advokat soha va hudud bo‘yicha.', 'Лицензированный адвокат по сфере и региону.', 'Licensed attorney by field and region.') }
  ];
  function L(o) { return o ? (o[J.lang] || o.uz) : ''; }
  /* K1a: own skills live on the server (/api/skills) and follow the account to every device.
     The browser's old list (localStorage jai-skills) is moved up once; without the server
     (SKILLS=off, offline) the browser list is used as before. */
  function localSkills() { try { return JSON.parse(localStorage.getItem('jai-skills') || '[]'); } catch (e) { return []; } }
  function setLocal(list) { try { localStorage.setItem('jai-skills', JSON.stringify(list.slice(0, 40))); } catch (e) {} }
  var SRV = null; // the server's list once loaded, else null
  J.skills = {
    builtin: BUILTIN,
    onServer: function () { return SRV !== null; },
    mine: function () { return SRV ? SRV.map(function (x) { return { id: x.id, name: x.name, ins: x.ins, scope: 'p' }; }) : localSkills(); },
    load: async function () {
      var r = await J.api('/api/skills', { allow401: true });
      if (!r.ok || !r.data || !Array.isArray(r.data.skills)) return false;
      SRV = r.data.skills;
      var old = localSkills();
      if (old.length) {
        var m = await J.api('/api/skills/import', { method: 'POST', body: { skills: old } });
        if (m.ok && m.data && Array.isArray(m.data.skills)) {
          SRV = m.data.skills;
          // what did not fit stays in this browser; what moved leaves it
          try { localStorage.setItem('jai-skills-moved', JSON.stringify(old)); } catch (e) {}
          if (!m.data.full) { try { localStorage.removeItem('jai-skills'); } catch (e) {} }
        }
      }
      J.emit('skills');
      return true;
    },
    /** Saves a skill { id?, name, ins }: on the server when it is there, else in this browser. */
    save: async function (sk) {
      if (!SRV) { var list = localSkills().filter(function (x) { return x.id !== sk.id; }); list.unshift({ id: sk.id || Date.now().toString(36), name: sk.name, ins: sk.ins, scope: 'p' }); setLocal(list); return { ok: true }; }
      var known = SRV.some(function (x) { return x.id === sk.id; });
      var r = await J.api(known ? '/api/skills/' + encodeURIComponent(sk.id) : '/api/skills', { method: known ? 'PUT' : 'POST', body: { name: sk.name, ins: sk.ins } });
      if (r.ok && r.data) { SRV = [r.data].concat(SRV.filter(function (x) { return x.id !== r.data.id; })); J.emit('skills'); }
      return r;
    },
    remove: async function (id) {
      if (!SRV) { setLocal(localSkills().filter(function (x) { return x.id !== id; })); return { ok: true }; }
      var r = await J.api('/api/skills/' + encodeURIComponent(id), { method: 'DELETE' });
      if (r.ok || r.status === 404) { SRV = SRV.filter(function (x) { return x.id !== id; }); J.emit('skills'); }
      return r;
    },
    all: function () {
      return BUILTIN.map(function (s) { return { id: s.id, icon: s.icon, name: L(s.name), desc: L(s.desc), area: L(s.area), scope: 'j', builtin: true, src: s }; })
        .concat(J.skills.mine().map(function (s) { return { id: 'u:' + s.id, icon: 'spark', name: s.name, desc: s.ins, area: t('sk.mine'), scope: 'p', mine: true, src: s }; }))
        // the firm's skills (K1b, GET /api/library): used like one's own, changed by owner / member
        .concat(J.firm ? J.firm.items('skill').map(function (x) { return { id: 'f:' + x.id, icon: 'team', name: x.name, desc: x.data.ins, area: x.workspaceName || J.firm.text('firm'), scope: 't', firm: true, item: x, src: { name: x.name, ins: x.data.ins } }; }) : []);
    },
    byId: function (id) { return J.skills.all().filter(function (s) { return s.id === id; })[0] || null; },
    title: L
  };
  var SCOPE_IC = { p: 'user', t: 'team', o: 'layers', j: 'shield' };
  J.scopeTag = function (sc) { return '<span class="tag">' + J.icon(SCOPE_IC[sc] || 'user') + esc(t('sk.scope.' + sc)) + '</span>'; };

  /* ================= FAYL O'QISH ================= */
  var SCANNABLE = /\.(png|jpe?g|webp|heic|tiff?)$/i;
  async function readFile(file, onScanQuote, service) {
    var name = file.name || 'hujjat';
    var isImg = SCANNABLE.test(name) || /^image\//.test(file.type || '');
    if (!isImg) {
      var fd = new FormData(); fd.append('file', file);
      var r = await J.api('/api/analyze/extract', { method: 'POST', body: fd });
      if (!r.ok) throw new Error(J.errMsg(r.data));
      if (!r.data.scanned && r.data.text && r.data.text.trim()) {
        // docId: the library row the server kept (U3: the editor and the other pages open it by id)
        return { name: name, text: r.data.text, docTicket: r.data.docTicket || null, pages: r.data.pageCount || null, chars: r.data.charCount || r.data.text.length, units: r.data.units || null, docId: r.data.docId || null };
      }
    }
    // skan yoki rasm: avval narx, so'ng tasdiq bilan OCR
    var fq = new FormData(); fq.append('file', file); fq.append('service', service || 'chat');
    var q = await J.api('/api/analyze/scan-quote', { method: 'POST', body: fq });
    if (!q.ok) throw new Error(J.errMsg(q.data));
    var ok = await onScanQuote(q.data);
    if (!ok) throw new Error('cancel');
    var fo = new FormData(); fo.append('file', file); fo.append('scanTicket', q.data.scanTicket); fo.append('confirmed', 'true');
    var o = await J.api('/api/analyze/ocr-image', { method: 'POST', body: fo });
    if (!o.ok) throw new Error(J.errMsg(o.data));
    return { name: name, scanId: o.data.scanId, pages: o.data.pages, chars: o.data.chars, units: o.data.units };
  }
  J.readFile = readFile;
  J.scanConfirm = function (q) {
    return new Promise(function (ok) {
      var m = J.modal({ cls: 'sm', onClose: function () { ok(false); }, html: '<h2>' + esc(q.title || t('cost.title')) + '</h2><p class="sub"></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px"><button class="pill ghost" data-a="no">' + esc(t('cost.no')) + '</button><button class="pill" data-a="ok">' + esc(t('cost.ok')) + '</button></div>' });
      $('.sub', m.body).textContent = q.message || t('an.scan', { p: q.pages, u: q.units });
      $('[data-a=no]', m.body).onclick = function () { m.close(); };
      $('[data-a=ok]', m.body).onclick = function () { ok(true); m.el.remove(); };
    });
  };

  /* ================= YOZISH OYNASI ================= */
  /** opts: {onSend(payload), placeholder, compact} → api {el, focus, setSkill, addFiles, busy(bool), clearDocs} */
  /* ---------- ovozli buyruq kartasi (2-daraja, docs/design/ovozli-buyruqlar-2.md) - chat va Ishlar buyruq qatori.
     Gapirish o'zi hech narsa bajarmaydi: [Bajarish] tokenni /api/voice/command/run ga yuboradi; sahifa ochiladi;
     taqiqlangan amal faqat sahifasini ochadi; ishga yozadigan buyruq o'z [Tasdiqlash]ini kutadi. ---------- */
  J.parseVoiceCommand = async function (text, place) {
    var p = await J.api('/api/voice/command/parse', { method: 'POST', body: { text: text, place: place, voice: true } });
    return (p.ok && p.data && p.data.command) || null;
  };
  /* ---------- ovozli agent, 1-PR (2026-12-24): oddiy va qaytarsa bo'ladigan buyruq darhol bajariladi (c.instant -
     src/voice/actions.js, VOICE_INSTANT). Nima bo'lgani pastdagi qatorda ko'rinadi: [Orqaga] / [Qaytarish], chatdan
     aytilgan bo'lsa [Savol sifatida yuborish]. Qator 10 soniyada yoki boshqa sahifaga o'tganda yopiladi. ---------- */
  var bar = null;
  function closeBar() { if (bar) { clearTimeout(bar.timer); bar.el.remove(); bar = null; } }
  J.closeVoiceBar = closeBar;
  /** o: { text, heard, undoLabel, onUndo, onAsk, onAgain, againText } */
  J.voiceBar = function (o) {
    closeBar();
    var el = J.h('<div class="vc-bar" role="status"><span class="vc-ok">' + J.icon('check') + '</span><span class="vc-bt"><b></b><small class="muted"></small></span><span class="vc-ba">' +
      (o.onUndo ? '<button type="button" class="pill sm ghost" data-v="undo">' + J.icon('back') + '<span></span></button>' : '') +
      (o.onAsk ? '<button type="button" class="pill sm ghost" data-v="ask">' + esc(t('vcmd.ask')) + '</button>' : '') +
      (o.onAgain ? '<button type="button" class="pill sm ghost" data-v="again">' + J.icon('mic') + esc(o.againText) + '</button>' : '') +
      '</span><button type="button" class="ib" data-v="x" aria-label="' + esc(t('vcmd.close')) + '">' + J.icon('x') + '</button></div>');
    // the server's replies open with an emoji for Telegram; the row has its own mark
    $('b', el).textContent = String(o.text || '').replace(/^(?:✅|↩️)\s*/, '');
    $('small', el).textContent = o.heard ? '«' + o.heard + '»' : '';
    if (o.onUndo) { $('[data-v=undo] span', el).textContent = o.undoLabel || t('vcmd.undo'); $('[data-v=undo]', el).onclick = function () { closeBar(); o.onUndo(); }; }
    if (o.onAsk) $('[data-v=ask]', el).onclick = function () { closeBar(); o.onAsk(); };
    if (o.onAgain) $('[data-v=again]', el).onclick = function () { closeBar(); o.onAgain(); };
    $('[data-v=x]', el).onclick = closeBar;
    document.body.appendChild(el);
    var me = bar = { el: el, hash: location.hash || '#/', timer: null };
    function later() { clearTimeout(me.timer); me.timer = setTimeout(function () { if (bar === me) closeBar(); }, 10000); }
    el.onmouseenter = el.onfocusin = function () { clearTimeout(me.timer); };
    el.onmouseleave = el.onfocusout = later;
    later();
  };
  J.on('route', function (h) { if (bar && '#' + h !== bar.hash) closeBar(); });
  /** "Qaytarish" of a written command: d.undo from /api/matters/command (10 minutes, once). */
  J.matterUndo = function (d) {
    return async function () {
      var r = await J.api('/api/matters/command', { method: 'POST', body: { undo: d.undo, lang: J.lang === 'ru' ? 'ru' : 'uz' } });
      if (!r.ok) { J.toast(J.errMsg(r.data), 5000); return; }
      J.toast(r.data.reply, 5000);
      if (r.data.action === 'matter_undone') J.go(r.data.matterId ? '#/ishlar/' + r.data.matterId : '#/ishlar');
    };
  };
  /** What the page itself does (src/voice/commands.js UI). Returns how to take it back, or null when it was so already. */
  J.voiceUi = {
    theme_dark: function () { if (J.theme === 'dark') return null; J.toggleTheme(); return J.toggleTheme; },
    theme_light: function () { if (J.theme !== 'dark') return null; J.toggleTheme(); return J.toggleTheme; },
    // moving about: seen at once, so nothing is said about it (undefined)
    back: function () { if (trail.length > 1) history.back(); else J.go('#/'); },
    refresh: function () { location.reload(); },
    lang_uz: function () { return toLang('uz'); }, lang_ru: function () { return toLang('ru'); }, lang_en: function () { return toLang('en'); },
    scroll_down: function () { scrollPage(1); }, scroll_up: function () { scrollPage(-1); },
    search: function () { J.openFind(''); }
  };
  var trail = []; // the pages opened since the app was loaded: "orqaga" never leaves the app
  J.on('route', function (h) { if (trail[trail.length - 2] === h) trail.pop(); else if (trail[trail.length - 1] !== h) trail.push(h); });
  function toLang(l) { if (J.lang === l) return null; J.setLang(l); }
  function scrollPage(d) {
    var el = [$('.chatv .thread'), $('.ed-scroll'), $('#view')].filter(function (x) { return x && x.scrollHeight > x.clientHeight + 4; })[0];
    if (el) el.scrollBy({ top: d * el.clientHeight * 0.85, behavior: 'smooth' });
  }
  /** Where an "open" command leads: a page, one thing found by its name, or the search window with the words. */
  J.voiceGo = function (d) {
    if (d.href) { location.href = d.href; return; }
    if (d.item && d.rename && J.renameDoc) { J.renameDoc(d.item, d.rename); return; }
    if (d.item && J.openItem) { J.openItem(d.item); return; }
    if (d.find && J.openFind) { J.openFind(d.find); return; }
    if (d.route) J.go('#' + d.route);
  };
  /** A command that was a question after all: asked in the chat it was said in, or in a new one. */
  J.askAgain = function (chatId, text) {
    var p = { text: text, skill: null, files: [] };
    if (chatId) { C.again = { id: String(chatId), payload: p }; J.go('#/c/' + chatId); } else J.startChat(p);
  };
  // after the seconds of speech recognition only Chromium still lets a page copy without a fresh press
  J.canCopyLater = function () { return /Chrome\//.test(navigator.userAgent || ''); };

  /** host: the card goes first inside it. opts: ask (show "Savol sifatida"), onAsk, askAgain(text), onClose, onDone, beforeRun;
      the "Buyruq" window (command.js) also: again, againText ([Yana buyruq] in the row), pickNote, onPick({ titles, choose }). Returns { close, el }. */
  J.voiceCard = function (host, c, heard, opts) {
    opts = opts || {};
    var blocked = c.kind === 'blocked', closed = false, instant = !!c.instant, token = c.token, from = location.hash || '#/';
    var card = J.h('<div class="vc-card" aria-live="polite"><div class="vc-h"><span class="vc-t">' + J.icon('mic') + esc(t('vcmd.title')) + '</span><b class="vc-l"></b></div>' +
      '<p class="vc-heard muted"><span>' + esc(t('vcmd.heard')) + '</span> <i></i></p>' +
      '<div class="vc-acts"><button type="button" class="pill sm" data-v="run">' + esc(blocked ? t('vcmd.open') : t('vcmd.run')) + '</button>' +
      (opts.ask ? '<button type="button" class="pill sm ghost" data-v="ask">' + esc(t('vcmd.ask')) + '</button>' : '') +
      '<button type="button" class="pill sm ghost" data-v="no">' + esc(t('vcmd.cancel')) + '</button></div></div>');
    $('.vc-l', card).textContent = c.label;
    $('.vc-heard i', card).textContent = '«' + heard + '»';
    host.insertBefore(card, host.firstChild);
    function close() { if (!closed) { closed = true; card.remove(); } }
    function go(d) {
      close(); if (opts.onDone) opts.onDone(d);
      J.voiceGo(d);
      if (instant && !d.href && !d.find && !d.rename) opened((d.item && d.item.title) || d.title || c.name || c.label);
    }
    /** the row under the page after a command that ran at once; "Orqaga" goes to where it was said */
    function opened(what, undo) {
      var moved = (location.hash || '#/') !== from;
      J.voiceBar({ text: undo ? what : t('vcmd.opened', { t: what }), heard: heard, undoLabel: undo ? t('vcmd.undo') : t('vcmd.back'),
        onUndo: undo ? function () { told('cancel'); undo(); } : (moved ? function () { told('cancel'); J.go(from); } : null),
        onAsk: opts.askAgain ? function () { told('as_question'); opts.askAgain(heard); } : null, onAgain: opts.again, againText: opts.againText });
    }
    /** a written command: said in the row with [Qaytarish], or in a toast when there is nothing to take back */
    function wrote(d) {
      close(); if (opts.onDone) opts.onDone(d);
      J.go(d.matterId ? '#/ishlar/' + d.matterId : '#/ishlar');
      if (d.undo) J.voiceBar({ text: d.reply, onUndo: J.matterUndo(d), onAgain: opts.again, againText: opts.againText }); else if (d.reply) J.toast(d.reply, 5000);
    }
    // V5: a cancel, or a question taken for a command, is counted as codes only (src/voice/command-events.js)
    function told(outcome) { J.api('/api/voice/command/event', { method: 'POST', body: { token: token, outcome: outcome } }); }
    $('[data-v=no]', card).onclick = function () { told('cancel'); close(); if (opts.onClose) opts.onClose(); };
    if (opts.ask) $('[data-v=ask]', card).onclick = function () { told('as_question'); close(); if (opts.onAsk) opts.onAsk(); };
    async function runIt(b, matterId) {
      if (b) b.disabled = true;
      if (b && opts.beforeRun) opts.beforeRun();
      if (c.kind === 'context' && J.voiceUi[c.action]) {
        J.api('/api/voice/command/run', { method: 'POST', body: { token: c.token } });
        var back = J.voiceUi[c.action]();
        close(); if (opts.onDone) opts.onDone({ kind: 'context', action: c.action });
        if (back) opened(c.label, back); else if (back === null) J.toast(c.label);
        return;
      }
      // a page known already opens at once; the server only counts it
      if (instant && c.direct && !b) {
        J.api('/api/voice/command/run', { method: 'POST', body: { token: token } });
        return go({ kind: 'open', route: c.route, href: c.href });
      }
      // V4: an action on the open chat sends the chat it is about (saved first when it is new)
      var ctx = c.kind === 'context' && opts.context ? await opts.context() : null;
      var r = await J.api('/api/voice/command/run', { method: 'POST', body: { token: token, lastMatterId: opts.lastMatterId || null, matterId: matterId || null, context: ctx } });
      if (b) b.disabled = false;
      if (!r.ok) { J.toast(r.status === 410 ? t('vcmd.gone') : J.errMsg(r.data), 5000); close(); if (opts.onClose) opts.onClose(); return; }
      var d = r.data;
      // several documents or chats under the said words: the window lists them by number instead of the search window
      if (d.find && d.items && opts.onPick) { pickOne(t('vcmd.which.one'), d.items.map(function (x) { return x.title; }), function (i) { go({ item: d.items[i], rename: d.rename }); }, d.many > d.items.length ? function () { go({ find: d.find }); } : null); return; }
      if (d.kind === 'open' || d.kind === 'blocked') return go(d);
      if (d.kind === 'context') { close(); if (opts.onDone) opts.onDone(d); if (opts.onContext) opts.onContext(d); if (instant && c.action === 'analyze_doc') opened(c.name || c.label); return; }
      // the day's plan (agenda.js): what was heard comes back as a filled form; [Saqlash] writes it
      if (d.kind === 'agenda' && J.agendaCard) {
        card.hidden = false;
        J.agendaCard(card, d, { host: $('.vc-acts', card), title: function (x) { $('.vc-l', card).textContent = x; }, close: function () { close(); if (opts.onDone) opts.onDone(d); },
          cancel: function () { told('cancel'); close(); if (opts.onClose) opts.onClose(); }, pick: pickOne, none: function (x) { $('.vc-heard', card).textContent = x; var b = $('[data-v=run]', card); if (b) b.remove(); },
          bar: { heard: heard, onAgain: opts.again, againText: opts.againText } });
        return;
      }
      // a matter command: a write waits for its own confirmation (src/matters/commands.js)
      if (d.confirm && d.confirm.token) {
        card.hidden = false;
        var acts = $('.vc-acts', card), writes = d.confirm.action === 'create' || d.confirm.action === 'note';
        // the matter is named as it is in the list, not as it was heard
        if (d.confirm.action === 'note') $('.vc-l', card).textContent = d.confirm.title + ': «' + (d.confirm.text || '') + '»'; else if (!writes) $('.vc-l', card).textContent = d.reply;
        acts.innerHTML = '<button type="button" class="pill sm" data-v="ok">' + esc(t('vcmd.confirm')) + '</button>' +
          (writes ? '<button type="button" class="pill sm ghost" data-v="fix">' + esc(t('vcmd.fix')) + '</button>' : '') +
          (instant && opts.ask ? '<button type="button" class="pill sm ghost" data-v="ask">' + esc(t('vcmd.ask')) + '</button>' : '') +
          '<button type="button" class="pill sm ghost" data-v="no">' + esc(t('vcmd.cancel')) + '</button>';
        if (writes) $('[data-v=fix]', acts).onclick = function () { fixHeard(d); };
        if (instant && opts.ask) $('[data-v=ask]', acts).onclick = function () { told('as_question'); J.api('/api/matters/command', { method: 'POST', body: { cancel: d.confirm.token } }); close(); if (opts.onAsk) opts.onAsk(); };
        $('[data-v=no]', acts).onclick = function () { J.api('/api/matters/command', { method: 'POST', body: { cancel: d.confirm.token } }); close(); if (opts.onClose) opts.onClose(); };
        $('[data-v=ok]', acts).onclick = async function () {
          var x = await J.api('/api/matters/command', { method: 'POST', body: { confirm: d.confirm.token } });
          if (!x.ok) { J.toast(J.errMsg(x.data), 5000); return; }
          wrote(x.data);
        };
        return;
      }
      // several matters under the said name: picked by a press, never guessed; no such matter: nothing is opened
      if (d.again && d.matters && d.matters.length) {
        pickOne(t('vcmd.which'), d.matters.map(function (m) { return m.title; }), function (i) { token = d.again; card.hidden = true; runIt(null, d.matters[i].id); });
        return;
      }
      if (instant && (d.action === 'matter_not_found' || d.action === 'matter_ambiguous')) { card.hidden = false; $('.vc-heard', card).textContent = d.reply; $('[data-v=run]', card).remove(); return; }
      // "yangi ish och" with no name: the next step is the name, not a toast (2026-10-30, owner)
      if (d.needsTitle) {
        if (opts.onNeedsTitle) { close(); opts.onNeedsTitle(d); return; }
        card.hidden = false; askTitle(d); return;
      }
      if (d.reply && !instant) J.toast(d.reply, 6000);
      go({ route: d.matterId ? '/ishlar/' + d.matterId : '/ishlar', title: d.title });
    }
    $('[data-v=run]', card).onclick = function () { runIt(this); };
    /** a numbered list: pressed, or its number said in the "Buyruq" window (opts.onPick) */
    function pickOne(title, titles, choose, more) {
      card.hidden = false;
      $('.vc-l', card).textContent = title;
      var acts = $('.vc-acts', card);
      acts.innerHTML = '<div class="vc-list">' + titles.map(function (x, i) { return '<button type="button" class="vc-row" data-m="' + i + '"><span class="n">' + (i + 1) + '</span><span class="vc-rt"></span></button>'; }).join('') + '</div>' +
        (opts.pickNote ? '<p class="muted vc-pn">' + esc(opts.pickNote) + '</p>' : '') + (more ? '<button type="button" class="pill sm ghost" data-v="more">' + esc(t('vcmd.all')) + '</button>' : '') + '<button type="button" class="pill sm ghost" data-v="no">' + esc(t('vcmd.cancel')) + '</button>';
      $$('[data-m]', acts).forEach(function (b) { $('.vc-rt', b).textContent = titles[+b.dataset.m]; b.onclick = function () { choose(+b.dataset.m); }; });
      if (more) $('[data-v=more]', acts).onclick = more;
      if (opts.onPick) opts.onPick({ titles: titles, choose: choose });
      $('[data-v=no]', acts).onclick = function () { told('cancel'); close(); if (opts.onClose) opts.onClose(); };
    }
    /** a misheard name or note, corrected in the card before anything is written */
    function fixHeard(d) {
      var acts = $('.vc-acts', card), was = d.confirm.action === 'note' ? (d.confirm.text || '') : d.confirm.title;
      acts.innerHTML = '<input class="inp vc-name" maxlength="' + (d.confirm.action === 'note' ? 300 : 160) + '"><button type="button" class="pill sm" data-v="ok">' + esc(t('vcmd.save')) + '</button><button type="button" class="pill sm ghost" data-v="no">' + esc(t('vcmd.cancel')) + '</button>';
      var inp = $('.vc-name', acts);
      inp.value = was; inp.setAttribute('aria-label', t('vcmd.fix'));
      $('[data-v=no]', acts).onclick = function () { J.api('/api/matters/command', { method: 'POST', body: { cancel: d.confirm.token } }); close(); if (opts.onClose) opts.onClose(); };
      async function ok() {
        if (inp.value.trim().length < 2) { inp.focus(); return; }
        var x = await J.api('/api/matters/command', { method: 'POST', body: { correct: d.confirm.token, value: inp.value.trim(), lang: J.lang === 'ru' ? 'ru' : 'uz' } });
        if (!x.ok) { J.toast(J.errMsg(x.data), 5000); return; }
        wrote(x.data);
      }
      $('[data-v=ok]', acts).onclick = ok;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok(); } });
      inp.focus();
    }
    /** the name asked inside the card: typed (or dictated into the field), then opened as written */
    function askTitle(d) {
      $('.vc-heard', card).textContent = d.reply;
      var acts = $('.vc-acts', card);
      acts.innerHTML = '<input class="inp vc-name" maxlength="160"><button type="button" class="pill sm" data-v="ok">' + esc(t('vcmd.run')) + '</button><button type="button" class="pill sm ghost" data-v="no">' + esc(t('vcmd.cancel')) + '</button>';
      var name = $('.vc-name', acts);
      name.setAttribute('aria-label', d.reply);
      $('[data-v=no]', acts).onclick = function () { close(); if (opts.onClose) opts.onClose(); };
      async function ok() {
        var v = name.value.trim();
        if (v.length < 2) { name.focus(); return; }
        var x = await J.api('/api/matters/command', { method: 'POST', body: { text: (J.lang === 'ru' ? 'новое дело: ' : 'yangi ish och: ') + v, lang: J.lang === 'ru' ? 'ru' : 'uz' } });
        if (!x.ok) { J.toast(J.errMsg(x.data), 5000); return; }
        wrote(x.data);
      }
      $('[data-v=ok]', acts).onclick = ok;
      name.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok(); } });
      name.focus();
    }
    if (instant) { card.hidden = true; runIt(null); }
    return { close: close, el: card };
  };

  J.composer = function (host, opts) {
    var st = { skill: null, files: [], busy: false };
    var el = J.h('<div class="cmp">' +
      '<div class="cmp-chips"></div>' +
      '<textarea rows="1"></textarea>' +
      '<div class="cmp-bar">' +
        '<button type="button" class="chip" data-a="at">' + J.icon('clip') + '<span>' + esc(t('cmp.attach')) + '</span></button>' +
        '<button type="button" class="chip" data-a="sl"><b>/</b><span>' + esc(t('cmp.skills')) + '</span></button>' +
        '<button type="button" class="chip cmp-kb" data-a="kb" hidden aria-pressed="false">' + J.icon('layers') + '<span></span></button>' +
        '<button type="button" class="chip cmp-mic" data-a="mic" hidden aria-label="' + esc(t('cmp.mic')) + '" title="' + esc(t('cmp.mic')) + '">' + J.icon('mic') + '<span class="mic-t"></span></button>' +
        '<span class="sp"></span><span class="src-lock">' + J.icon('shield') + esc(t('cmp.src')) + '</span>' +
        '<button type="button" class="send" aria-label="Send">' + J.icon('send') + '</button>' +
      '</div><input type="file" hidden multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,.tif,.tiff,image/*"></div>');
    host.appendChild(el);
    var ta = $('textarea', el), chips = $('.cmp-chips', el), send = $('.send', el), fileIn = $('input[type=file]', el), menu = null;
    ta.placeholder = opts.placeholder || t('cmp.ph');
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(240, ta.scrollHeight) + 'px'; }
    function drawChips() {
      var html = '';
      if (st.skill) html += '<span class="chip on static"><b>/</b><span>' + esc(st.skill.name) + '</span><button type="button" data-x="skill" aria-label="x">' + J.icon('x') + '</button></span>';
      st.files.forEach(function (f, i) {
        html += '<span class="chip static">' + (f.status === 'reading' ? '<span class="spin"></span>' : J.icon('doc')) + '<span data-noalpha>' + esc(f.name) + (f.status === 'reading' ? ' · ' + esc(t('cmp.reading')) : '') + '</span>' +
          '<button type="button" data-x="' + i + '" aria-label="x">' + J.icon('x') + '</button></span>';
      });
      chips.innerHTML = html;
      $$('[data-x]', chips).forEach(function (b) {
        b.onclick = function () { var x = b.dataset.x; if (x === 'skill') st.skill = null; else { st.files.splice(+x, 1); closeDa(); } drawChips(); };
      });
      sync();
    }
    function sync() { send.disabled = st.busy ? false : !(ta.value.trim() || st.skill || st.files.length); send.innerHTML = J.icon(st.busy ? 'stop' : 'send'); }
    /* U3: a file that has just been read, with nothing typed and no skill chosen, gets "Nima qilaylik?" (docact.js);
       nothing runs by itself - a service still shows its price first (409 DOC_COST_CONFIRM) */
    var daCard = null;
    function closeDa() { if (daCard) { daCard.remove(); daCard = null; } }
    function offerDa(f) {
      closeDa();
      if (!J.docActions || opts.docActions === false || st.skill || ta.value.trim() || st.files.length !== 1) return;
      daCard = J.docActions(f, {
        explain: function () { closeDa(); pick('explain'); submit(); },
        risk: function () { closeDa(); pick('risk'); submit(); },
        ask: function () { closeDa(); ta.placeholder = J.docActText('askPh'); ta.focus(); },
        full: J.docGo.full, editor: J.docGo.editor, playbook: J.docGo.playbook, compare: J.docGo.compare
      }, { inline: true, onClose: closeDa });
      el.insertBefore(daCard, chips.nextSibling);
    }
    function closeMenu() { if (menu) { menu.remove(); menu = null; } }
    function openMenu(kind, q) {
      closeMenu();
      menu = J.h('<div class="menu"></div>'); el.appendChild(menu);
      if (opts.menuDown) menu.classList.add('down');
      if (kind === 'at') {
        menu.innerHTML = '<div class="menu-h">' + esc(t('cmp.attach')) + '</div><button type="button" class="mi on" data-a="up">' + J.icon('up') + '<span class="mi-t">' + esc(t('an.drop')) + '<small>' + esc(t('an.types')) + '</small></span></button>' +
          (J.pickDocs ? '<button type="button" class="mi" data-a="lib">' + J.icon('folder') + '<span class="mi-t">' + esc(t('nav.docs')) + '<small>' + esc(t('cmp.lib')) + '</small></span></button>' : '');
        $('[data-a=up]', menu).onclick = function () { closeMenu(); fileIn.click(); };
        // "Hujjatlarim": an earlier upload, read on the server by its id - no second upload, no second OCR
        var lb = $('[data-a=lib]', menu);
        if (lb) lb.onclick = function () {
          closeMenu();
          J.pickDocs({ max: Math.max(0, 5 - st.files.length) || 1 }).then(function (picked) {
            picked.forEach(function (f) { if (!st.files.some(function (x) { return x.scanId === f.scanId; })) st.files.push(f); });
            drawChips();
          });
        };
        return;
      }
      var list = J.skills.all().filter(function (s) { return !q || (s.name + ' ' + s.area).toLowerCase().indexOf(q.toLowerCase()) > -1; });
      menu.innerHTML = '<div class="menu-h">' + esc(t('nav.skills')) + '</div>' + (list.length ? list.map(function (s, i) {
        return '<button type="button" class="mi' + (i === 0 ? ' on' : '') + '" data-id="' + esc(s.id) + '"><b class="k">/</b><span class="mi-t">' + esc(s.name) + '<small>' + esc(s.desc || '') + '</small></span>' + J.scopeTag(s.scope) + '</button>';
      }).join('') : '<div class="empty">—</div>');
      $$('.mi', menu).forEach(function (b) { b.onclick = function () { pick(b.dataset.id); }; });
    }
    function pick(id) {
      var s = J.skills.byId(id); if (!s) return;
      closeMenu(); ta.value = ta.value.replace(/(^|\s)\/[^\s]*$/, '$1').trimStart();
      if (s.src.kind === 'nav') { J.go(s.src.to); return; }
      st.skill = s; drawChips(); ta.focus();
      if (s.src.needDoc && !st.files.length && !(opts.hasDocs && opts.hasDocs())) J.toast(t('sk.attachfirst'));
    }
    function menuMove(d) {
      if (!menu) return false; var items = $$('.mi', menu); if (!items.length) return false;
      var i = items.findIndex(function (x) { return x.classList.contains('on'); });
      items.forEach(function (x) { x.classList.remove('on'); }); var n = items[(i + d + items.length) % items.length]; n.classList.add('on'); n.scrollIntoView({ block: 'nearest' });
      return true;
    }
    /* ---------- ovoz bilan yozish (diktovka): /api/voice/dictate, matn maydonga tushadi, avtomatik yuborilmaydi ---------- */
    (function dictation() {
      var mic = $('[data-a=mic]', el), lab = $('.mic-t', mic), rec = null, chunks = [], timer = null, secs = 0, MAX = 120;
      if (!G.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
      if (J.dictationOk === undefined) J.dictationOk = J.api('/api/voice/balance').then(function (r) { return !!(r.ok && r.data && r.data.dictation); });
      J.dictationOk.then(function (ok) { mic.hidden = !ok; });
      var meter = null;
      function reset() { clearInterval(timer); timer = null; secs = 0; lab.textContent = ''; mic.classList.remove('on'); mic.disabled = false; if (meter) { meter.stop(); meter = null; } }
      async function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
      mic.onclick = async function () {
        if (rec && rec.state === 'recording') return stop();
        var stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { J.toast(t('cmp.mic.denied')); return; }
        chunks = [];
        rec = new MediaRecorder(stream);
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = async function () {
          stream.getTracks().forEach(function (tr) { tr.stop(); });
          if (meter) { meter.stop(); meter = null; }
          clearInterval(timer); mic.classList.remove('on'); mic.disabled = true; lab.textContent = t('cmp.mic.busy');
          var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), fd = new FormData();
          fd.append('file', blob, 'dictation.' + (/ogg/.test(blob.type) ? 'ogg' : /mp4|aac/.test(blob.type) ? 'm4a' : 'webm'));
          fd.append('lang', J.lang === 'ru' ? 'ru' : 'uz');
          var r = await J.api('/api/voice/dictate', { method: 'POST', body: fd });
          reset();
          if (!r.ok) { J.toast(J.errMsg(r.data), r.data && r.data.engines ? 15000 : 5000); return; }
          var wasEmpty = !ta.value.trim();
          ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + r.data.text; grow(); sync(); ta.focus();
          // level 2: a spoken command becomes a card - it never runs by itself (docs/design/ovozli-buyruqlar-2.md)
          if (wasEmpty) voiceCommand(r.data.text);
          // a word that looks like a mis-heard legal term is named, never changed (src/voice/glossary.js)
          var sg = r.data.suggestions || [];
          if (sg.length) J.toast(t('cmp.mic.check') + ' ' + sg.map(function (x) { return '«' + x.from + '» → «' + x.to + '»?'; }).join(', '), 7000);
        };
        rec.start();
        // the level and the time are shown by the meter; the label stays for "transcribing…"
        mic.classList.add('on'); secs = 0; lab.textContent = '';
        meter = J.micMeter(stream, mic);
        timer = setInterval(function () { secs++; if (secs >= MAX) stop(); }, 1000);
      };
    })();

    /* ---------- ovozli buyruq (2-daraja): POST /api/voice/command/parse -> karta (J.voiceCard): [Bajarish] bosilganda
       /run, oddiy amal esa darhol (c.instant). Yozilgan matn buyruq emas - faqat gapirilgani. ---------- */
    var vcCard = null, vx = opts.voiceContext || null, actDoc = null;
    /** V4: whether an action on the open chat has something to act on, else the text stays a question */
    function canAct(c) {
      actDoc = st.files.filter(function (f) { return f.status === 'ready'; }).pop() || (vx && vx.doc ? vx.doc() : null);
      return c.action === 'analyze_doc' ? !!actDoc : !!(vx && vx.has(c.action));
    }
    function act(d) {
      if (d.action === 'analyze_doc') { J.analyzePrefill = actDoc; J.go('#/tahlil'); return; }
      if (d.action === 'attach_matter') { if (d.matterId) J.toast(t('vcmd.attached', { t: d.matterTitle || '' }), 5000); else vx.attachPick(); return; }
      if (vx && vx[d.action]) vx[d.action]();
    }
    /** leaving the page would lose something: a file waiting, an answer being written, a chat not saved */
    function loses() { return !!(st.files.length || st.busy || (opts.unsaved && opts.unsaved())); }
    function closeCard() { if (vcCard) { vcCard.close(); vcCard = null; } }
    async function voiceCommand(text) {
      closeCard();
      if (opts.voiceCommands === false) return;
      var c = await J.parseVoiceCommand(text, 'chat');
      if (!c || ta.value.trim() !== String(text).trim()) return;
      if (c.kind === 'context' && !J.voiceUi[c.action] && !canAct(c)) return;
      // at once only when leaving the page loses nothing: no file waiting, no answer being written, the chat saved
      var chatId = opts.chatId ? opts.chatId() : null;
      if (loses() && (c.kind !== 'context' || c.leaves || !J.voiceUi[c.action]) || (c.action === 'copy_answer' && !J.canCopyLater())) c.instant = false;
      vcCard = J.voiceCard(el, c, text, {
        ask: true,
        askAgain: function (q) { J.askAgain(chatId, q); },
        context: vx ? vx.context : null,
        onContext: act,
        onAsk: function () { vcCard = null; submit(); },
        onClose: function () { vcCard = null; ta.focus(); },
        onDone: function () { vcCard = null; ta.value = ''; grow(); sync(); },
      });
    }

    ta.addEventListener('input', function () {
      closeCard(); if (ta.value.trim()) closeDa();
      grow(); sync();
      var m = ta.value.match(/(?:^|\s)\/([^\s]*)$/);
      if (m) openMenu('sl', m[1]); else if (/(?:^|\s)@$/.test(ta.value)) { ta.value = ta.value.replace(/@$/, ''); openMenu('at'); } else if (menu && !menu.querySelector('[data-a=up]')) closeMenu();
    });
    ta.addEventListener('keydown', function (e) {
      if (menu) {
        if (e.key === 'ArrowDown') { if (menuMove(1)) e.preventDefault(); return; }
        if (e.key === 'ArrowUp') { if (menuMove(-1)) e.preventDefault(); return; }
        if (e.key === 'Escape') { closeMenu(); return; }
        if (e.key === 'Enter') { var on = $('.mi.on', menu); if (on) { e.preventDefault(); on.click(); return; } }
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
    });
    document.addEventListener('mousedown', function (e) { if (menu && !el.contains(e.target)) closeMenu(); });
    $('[data-a=at]', el).onclick = function () { menu ? closeMenu() : openMenu('at'); };
    $('[data-a=sl]', el).onclick = function () { menu ? closeMenu() : openMenu('sl', ''); };
    fileIn.onchange = function () { addFiles(Array.prototype.slice.call(fileIn.files)); fileIn.value = ''; };
    el.addEventListener('dragover', function (e) { e.preventDefault(); });
    el.addEventListener('drop', function (e) { e.preventDefault(); addFiles(Array.prototype.slice.call(e.dataTransfer.files || [])); });
    function addFiles(files) {
      files.slice(0, 5).forEach(function (file) {
        var f = { name: file.name, status: 'reading' }; st.files.push(f); drawChips();
        readFile(file, J.scanConfirm).then(function (d) { Object.assign(f, d, { status: 'ready' }); drawChips(); offerDa(f); })
          .catch(function (err) { var i = st.files.indexOf(f); if (i > -1) st.files.splice(i, 1); drawChips(); if (err.message !== 'cancel') J.toast(f.name + ': ' + err.message); });
      });
    }
    function submit() {
      if (st.busy) { if (opts.onStop) opts.onStop(); return; }
      if (st.files.some(function (f) { return f.status === 'reading'; })) { J.toast(t('cmp.wait')); return; }
      var text = ta.value.trim();
      if (!text && !st.skill && !st.files.length) return;
      var payload = { text: text, skill: st.skill, files: st.files.slice() };
      if (opts.onSend(payload) === false) return;
      closeDa(); ta.value = ''; st.skill = null; st.files = []; drawChips(); grow();
    }
    send.onclick = submit;
    // what the "Buyruq" window (command.js) needs of the box on this page
    J.openComposer = {
      el: el, can: canAct, loses: loses, onContext: act, context: vx ? vx.context : null,
      draft: function () { return !!ta.value.trim(); },
      /** a command that was a question: sent, or - beside a draft or an answer being written - only put into the box */
      ask: function (q) {
        if (ta.value.trim() || loses()) { ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + q; grow(); sync(); ta.focus(); return; }
        ta.value = q; sync(); submit();
      }
    };
    // K4: the firm's knowledge base as a source, chosen here (public/app/firm-kb.js J.chatKb)
    if (J.chatKb) J.chatKb.bind($('[data-a=kb]', el), el, opts.menuDown);
    drawChips();
    return {
      el: el, focus: function () { ta.focus(); },
      setText: function (s) { ta.value = s; grow(); sync(); ta.focus(); },
      setSkill: function (id) { pick(id); },
      addFiles: addFiles,
      /** a file already read (a document carried from another page): attached as it is, no card; the box asks for the question */
      addReady: function (f) { st.files.push(Object.assign({}, f, { status: 'ready' })); drawChips(); ta.placeholder = J.docActText ? J.docActText('askPh') : ta.placeholder; ta.focus(); },
      busy: function (b) { st.busy = !!b; sync(); }
    };
  };

  /* ================= SUHBAT ================= */
  var C = J.chat = { id: null, history: [], docs: [], ctrl: null, pending: null };
  J.on('route', function (h) { if (!/^\/c\//.test(h) && C.ctrl) { /* boshqa bo'limga o'tganda oqim davom etadi */ } });

  J.newChat = function () { C.id = null; C.history = []; C.docs = []; C.title = ''; J.go('#/c/new'); };

  /** Bosh sahifadan birinchi xabar: suhbat ko'rinishiga o'tadi va yuboradi */
  J.startChat = function (payload) { C.id = null; C.history = []; C.docs = []; C.pending = payload; J.go('#/c/new'); };
  /** U3: a new chat with this document - a service (explain / risk) is sent at once, else it waits in the box for the question */
  J.chatWithDoc = function (f, skillId) {
    C.id = null; C.history = []; C.docs = [];
    var file = Object.assign({}, f, { status: 'ready' });
    if (!file.text && !file.scanId && (f.docId || f.scanId)) file.scanId = f.docId || f.scanId;
    if (skillId) C.pending = { text: '', skill: J.skills.byId(skillId), files: [file] };
    else C.preFiles = [file];
    J.go('#/c/new');
  };

  J.viewChat = async function (id) {
    var v = J.mount('<div class="chatv"><div class="thread"><div class="thread-in"></div></div><div class="dock"></div>' +
      '<aside class="drawer" aria-label="' + esc(t('src.title')) + '"><div class="drawer-h"><b>' + esc(t('src.title')) + '</b><button class="ib" data-a="cx">' + J.icon('x') + '</button></div><div class="drawer-b"></div></aside></div>');
    var thread = $('.thread-in', v), scroller = $('.thread', v), drawer = $('.drawer', v);
    $('[data-a=cx]', v).onclick = function () { drawer.classList.remove('open'); };
    v.addEventListener('click', function (e) {
      var c = e.target.closest('a.cite'); if (!c) return; e.preventDefault();
      var box = c.closest('.m-ai'); if (box && box._sources) openSources(box._sources, +c.dataset.src);
    });
    function openSources(list, focus) {
      var b = $('.drawer-b', drawer);
      b.innerHTML = list.length ? list.map(function (s) {
        return '<div class="src-item" data-n="' + s.n + '"><div><span class="n">' + s.n + '</span><b>' + esc(s.title) + '</b></div><p>' + esc(s.url.replace(/^https?:\/\//, '')) + '</p><a class="pill sm ghost" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(t('src.open')) + ' ↗</a></div>';
      }).join('') : '<p class="muted">' + esc(t('src.none')) + '</p>';
      drawer.classList.add('open');
      if (focus) { var it = $('[data-n="' + focus + '"]', b); if (it) { it.scrollIntoView({ block: 'center' }); it.style.borderColor = 'var(--cta)'; } }
    }
    // V4: what a spoken action on this chat acts on (src/voice/commands.js CONTEXT)
    function lastAct(a) { var l = $$('.m-ai [data-a=' + a + ']', v); return l.length ? l[l.length - 1] : null; }
    var voiceContext = {
      has: function (action) {
        if (action === 'copy_answer') return !!lastAct('copy');
        if (action === 'word_answer') return !!lastAct('word');
        if (action === 'attach_matter') return !!J.addToMatter && C.history.length > 0;
        return false;
      },
      copy_answer: function () { var b = lastAct('copy'); if (b) b.click(); },
      word_answer: function () { var b = lastAct('word'); if (b) b.click(); },
      attachPick: function () { var b = lastAct('matter'); if (b) b.click(); },
      doc: function () { return C.docs.length ? C.docs[C.docs.length - 1] : null; },
      context: async function () { if (!C.id) await save(); return C.id ? { chatId: Number(C.id) || C.id, title: C.title || '' } : null; },
    };
    var cmp = J.composer($('.dock', v), {
      voiceContext: voiceContext,
      chatId: function () { return C.id; },
      unsaved: function () { return C.history.length > 0 && !C.id; },
      placeholder: t('cmp.ph2'),
      hasDocs: function () { return C.docs.length > 0; },
      onSend: function (p) {
        var ready = p.files.filter(function (f) { return f.status === 'ready'; }).length;
        if (p.skill && p.skill.src.needDoc && !C.docs.length && !ready) { J.toast(t('sk.attachfirst')); return false; }
        send(p);
      },
      onStop: function () { if (C.ctrl) C.ctrl.abort(); }
    });
    $('.dock', v).appendChild(J.h('<p class="hint">' + esc(t('cmp.hint')) + '</p>'));
    var scroll = function () { scroller.scrollTop = scroller.scrollHeight; };

    function userBubble(text, chipsHtml) {
      var b = J.h('<div class="m-user">' + (chipsHtml ? '<div class="cmp-chips">' + chipsHtml + '</div>' : '') + '<span></span></div>');
      // the bubble's own text line (not a file chip: 'span:last-child' found the chip first and wrote the message over the file name)
      b.lastElementChild.textContent = text; thread.appendChild(b); return b;
    }
    /* S3, citator: the act's status on lex.uz, its cited articles' changes, our copy's date, Plenum - from the server, no AI */
    var CT = {
      uz: { inForce: 'Amalda', lost: 'Kuchini yo‘qotgan', unchecked: 'Holati hali tekshirilmagan', last: 'oxirgi o‘zgarish', changed: 'o‘zgargan', stale: 'Bizdagi matn {d} holatida, lex.uz’da keyin o‘zgargan — havoladan tekshiring', plenum: 'Plenum', band: 'band', more: 'yana {n}', checked: 'lex.uz {d} da o‘qilgan' },
      ru: { inForce: 'Действует', lost: 'Утратил силу', unchecked: 'Статус ещё не проверен', last: 'последнее изменение', changed: 'изменена', stale: 'Наш текст от {d}, на lex.uz позже изменён — сверьте по ссылке', plenum: 'Пленум', band: 'п.', more: 'ещё {n}', checked: 'lex.uz прочитан {d}' },
      en: { inForce: 'In force', lost: 'No longer in force', unchecked: 'Status not checked yet', last: 'last amended', changed: 'amended', stale: 'Our text is as of {d}; lex.uz changed it later — check the link', plenum: 'Plenum', band: 'band', more: '{n} more', checked: 'lex.uz read {d}' },
    };
    function lexId(u) { var m = /lex\.uz\/(?:uz\/|ru\/|oz\/)?docs\/(-?\d+)/i.exec(String(u || '')); return m ? Math.abs(+m[1]) : 0; }
    function dmy(d) { return d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : ''; }
    function citeLine(list, url) {
      var id = lexId(url); if (!id || !Array.isArray(list)) return '';
      var c = list.filter(function (x) { return x.lexId === id; })[0]; if (!c) return '';
      var L = CT[J.lang] || CT.uz, ru = J.lang === 'ru', parts = [];
      var tip = c.checkedAt ? ' title="' + esc(L.checked.replace('{d}', dmy(c.checkedAt))) + '"' : '';
      parts.push(c.status === 'not_in_force' ? '<span class="ct-w"' + tip + '>⚠ ' + esc(c.statusLabel || L.lost) + '</span>'
        : c.status === 'in_force' ? '<span class="ct-ok"' + tip + '>' + esc(L.inForce) + '</span>' : '<span>' + esc(L.unchecked) + '</span>');
      if (c.lastChange) parts.push(esc(L.last) + ' ' + dmy(c.lastChange));
      (c.units || []).forEach(function (u) {
        var unit = ru ? (u.kind === 'band' ? 'п. ' : 'ст. ') + u.n : u.n + '-' + u.kind;
        if (u.changed) parts.push('<span' + (c.copy && c.copy.stale ? ' class="ct-w"' : u.recent ? ' class="ct-r"' : '') + '><span class="u">' + esc(unit) + '</span>: ' + esc(L.changed) + ' ' + dmy(u.changed) + (u.by ? ' (<span class="u">' + esc(u.by) + '</span>)' : '') + '</span>');
        if (u.plenum && u.plenum.count) {
          var p = u.plenum.top[0];
          parts.push(esc(L.plenum) + ' (<span class="u">' + esc(unit) + '</span>): <a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.name) + (p.bands && p.bands.length ? ', ' + esc(p.bands.join(', ')) + (ru ? '' : '-') + esc(L.band) : '') + '</a>' + (u.plenum.count > 1 ? ' · ' + esc(L.more.replace('{n}', u.plenum.count - 1)) : ''));
        }
      });
      var stale = c.copy && c.copy.stale ? '<div class="ct-w">⚠ ' + esc(L.stale.replace('{d}', dmy(c.copy.date))) + '</div>' : '';
      return '<div class="srcs-c">' + parts.join(' · ') + stale + '</div>';
    }
    function aiBox() { var a = J.h('<div class="m-ai"></div>'); thread.appendChild(a); return a; }
    /* X5 (2026-11-10 audit, Q9): "this answer is wrong / incomplete" - one tap and an optional line; a lawyer reads it in
       Boshqaruv -> Sifat. Nothing else is asked. */
    var RTS = {
      uz: { btn: 'Javob noto‘g‘ri yoki to‘liq emas', h: 'Javobda nima noto‘g‘ri?', lead: 'Yurist ko‘rib chiqadi. Savolingiz va shu javob birga yuboriladi.', wrong: 'Noto‘g‘ri', incomplete: 'To‘liq emas', ph: 'Nimasi noto‘g‘ri (ixtiyoriy)', send: 'Yuborish', ok: 'Rahmat — yurist ko‘rib chiqadi' },
      ru: { btn: 'Ответ неверный или неполный', h: 'Что не так в ответе?', lead: 'Юрист посмотрит. Ваш вопрос и этот ответ отправляются вместе.', wrong: 'Неверно', incomplete: 'Неполно', ph: 'Что именно не так (необязательно)', send: 'Отправить', ok: 'Спасибо — юрист посмотрит' },
      en: { btn: 'The answer is wrong or incomplete', h: 'What is wrong with the answer?', lead: 'A lawyer will look at it. Your question and this answer are sent together.', wrong: 'Wrong', incomplete: 'Incomplete', ph: 'What exactly is wrong (optional)', send: 'Send', ok: 'Thank you — a lawyer will look at it' }
    };
    function RT(k) { return (RTS[J.lang] || RTS.uz)[k]; }
    function rateAnswer(question, answer) {
      var m = J.modal({ cls: 'sm', html: '<h2>' + esc(RT('h')) + '</h2><p class="muted" style="font-size:13.5px">' + esc(RT('lead')) + '</p>' +
        '<div class="seg" style="margin:10px 0"><button type="button" class="on" data-k="wrong">' + esc(RT('wrong')) + '</button><button type="button" data-k="incomplete">' + esc(RT('incomplete')) + '</button></div>' +
        '<textarea class="inp" rows="3" maxlength="500" style="width:100%" placeholder="' + esc(RT('ph')) + '"></textarea>' +
        '<div class="btns" style="margin-top:12px;justify-content:flex-end"><button type="button" class="pill sm" data-a="send">' + esc(RT('send')) + '</button></div>' });
      var kind = 'wrong';
      $$('[data-k]', m.body).forEach(function (b) { b.onclick = function () { kind = b.dataset.k; $$('[data-k]', m.body).forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      $('[data-a=send]', m.body).onclick = async function () {
        var b = this; b.disabled = true;
        var r = await J.api('/api/answer-rating', { method: 'POST', body: { kind: kind, question: String(question || '').slice(0, 1000), answer: String(answer || '').slice(0, 12000), comment: $('textarea', m.body).value.trim() } });
        b.disabled = false;
        if (!r.ok) { J.toast(J.errMsg(r.data), 5000); return; }
        m.close(); J.toast(RT('ok'));
      };
    }
    function finishAi(a, data, question) {
      var r = J.md(data.reply || '', { answer: true }); a._sources = r.sources; a._raw = data.reply || '';
      var html = '<div class="md">' + r.html + '</div>';
      if (data.documentScope && data.documentScope.note) html += '<div class="note' + ((data.documentScope.insufficient || (data.documentScope.unread && data.documentScope.unread.length)) ? ' warn' : '') + '"></div>';
      if (r.sources.length) {
        // tartibli ro'yxat: raqam, akt va qism, lex.uz havolasi (bir xil nom J.md'da bitta raqam)
        var rows = r.sources;
        html += '<div class="srcs"><div class="srcs-h">' + esc(t('act.sources')) + '</div><ol class="srcs-l">' + rows.slice(0, 8).map(function (s) {
          return '<li><span class="n">' + s.n + '</span><div class="srcs-b"><a class="srcs-t" href="#" data-s="' + s.n + '" title="' + esc(s.title) + '">' + esc(s.title) + '</a>' + citeLine(data.citator, s.url) + '</div><a class="srcs-go" href="' + esc(s.url) + '" target="_blank" rel="noopener">lex.uz ↗</a></li>';
        }).join('') + '</ol>' + (rows.length > 8 ? '<button class="srcs-more" data-a="src">+' + (rows.length - 8) + '</button>' : '') + '</div>';
      }
      if (data.nextActions && data.nextActions.length) html += '<div class="next">' + data.nextActions.slice(0, 3).map(function (x, i) { return '<button class="chip" data-nx="' + i + '">' + J.icon('arrow') + esc(x.label || t('next.title')) + '</button>'; }).join('') + '</div>';
      html += '<div class="acts"><button class="ib" data-a="copy" title="' + esc(t('act.copy')) + '">' + J.icon('copy') + '</button><button class="ib" data-a="word" title="' + esc(t('act.word')) + '">' + J.icon('word') + '</button>' +
        (r.sources.length ? '<button class="ib" data-a="src" title="' + esc(t('act.sources')) + '">' + J.icon('book') + '</button>' : '') +
        (J.addToMatter ? '<button class="ib" data-a="matter" title="' + esc(J.matterText('add')) + '">' + J.icon('folder') + '</button>' : '') +
        '<button class="ib" data-a="rate" title="' + esc(RT('btn')) + '" aria-label="' + esc(RT('btn')) + '">' + J.icon('flag') + '</button></div>';
      var body = J.h('<div>' + html + '</div>');
      var note = $('.note', body); if (note) note.textContent = data.documentScope.note;
      // K4: which firm bands the answer was given, or why none
      var kbn = J.chatKb && data.firm ? J.chatKb.note(data.firm) : null;
      if (kbn) { var md = $('.md', body); md.parentNode.insertBefore(kbn, md.nextSibling); }
      a.appendChild(body);
      $$('[data-s]', body).forEach(function (c) { c.onclick = function (e) { e.preventDefault(); openSources(r.sources, +c.dataset.s); }; });
      $$('[data-nx]', body).forEach(function (b) {
        b.onclick = function () {
          var x = data.nextActions[+b.dataset.nx];
          if (x.kind === 'attorney') J.go('#/advokatlar');
          else if (x.kind === 'document') { J.draftPrefill = { type: x.documentType || x.label, question: question, answer: data.reply, action: x.label, from: location.hash || '#/' }; J.go('#/tayyorlash?type=ai'); }
        };
      });
      $('[data-a=rate]', body).onclick = function () { rateAnswer(question, data.reply || ''); };
      $('[data-a=copy]', body).onclick = function () { navigator.clipboard.writeText(J.plain(r.html)).then(function () { J.toast(t('act.copied')); }); };
      $('[data-a=word]', body).onclick = function () { J.exportWord((question || 'JuristAI').slice(0, 60), '<h2>' + esc(question || '') + '</h2>' + r.html); };
      $$('[data-a=src]', body).forEach(function (sb) { sb.onclick = function () { openSources(r.sources); }; });
      // the whole chat goes into a matter (the session is saved after the answer)
      var mb = $('[data-a=matter]', body);
      if (mb) mb.onclick = async function () {
        if (!C.id) await save();
        if (!C.id) { J.toast(J.matterText('waitChat')); return; }
        J.addToMatter({ kind: 'chat', ref: Number(C.id) || C.id, title: C.title || (question || '').slice(0, 80) });
      };
    }

    // ---- javob bosqichlari (6 qatlamning foydalanuvchiga ko'rinadigan qismi) ----
    var STEP_OF = { search: 1, sources: 1, compose: 2, verify: 3 };
    function stepsEl() {
      return J.h('<div class="steps">' + [0, 1, 2, 3].map(function (i) { return '<div class="step' + (i === 0 ? ' cur' : '') + '"><span class="s"></span><span>' + esc(t('steps.' + i)) + '</span></div>'; }).join('') + '</div>');
    }
    function setStep(se, i) { $$('.step', se).forEach(function (s, k) { s.classList.toggle('ok', k < i); s.classList.toggle('cur', k === i); }); }
    function doneSteps(se, nSrc) {
      $$('.step', se).forEach(function (s) { s.classList.remove('cur'); s.classList.add('ok'); });
      se.classList.add('done'); var last = $$('.step', se).pop();
      $('span:last-child', last).textContent = t('steps.done', { n: 4 }) + (nSrc ? ' · ' + t('src.n', { n: nSrc }) : '');
    }

    async function send(p) {
      var skill = p.skill, text = p.text;
      C.docs = C.docs.concat(p.files.filter(function (f) { return f.status === 'ready'; }));
      var msg = text;
      if (skill && skill.builtin) {
        var s = skill.src;
        if (s.msg) msg = L(s.msg) + (text ? '\n\n' + text : '');
        else if (s.prefix) msg = L(s.prefix) + (text || '');
      } else if (skill && skill.mine) {
        msg = (text || skill.name) + '\n\n' + (J.lang === 'ru' ? 'Требования к ответу: ' : J.lang === 'en' ? 'Answer requirements: ' : 'Javobga talablar: ') + skill.src.ins;
      }
      if (!msg && C.docs.length) msg = L(BUILTIN[2].msg);
      if (!msg) return false;
      var shown = text || (skill ? skill.name : msg);
      var chipsHtml = (skill ? '<span class="chip on static"><b>/</b><span>' + esc(skill.name) + '</span></span>' : '') +
        p.files.map(function (f) { return '<span class="chip static">' + J.icon('doc') + '<span>' + esc(f.name) + '</span></span>'; }).join('');
      userBubble(shown, chipsHtml);
      C.history.push({ role: 'user', text: msg });
      // a chat about a document is named by the document: "Shartnoma.docx — Xavflar", not the same request line every time
      if (!C.title) C.title = (p.files.length ? p.files[0].name + (text || skill ? ' — ' + (text || skill.name) : '') : shown).slice(0, 60);
      J.setTitle(C.title);
      scroll();
      await ask(msg, shown, null);
    }

    async function ask(msg, shown, confirmedJob) {
      var a = aiBox(), se = stepsEl(); a.appendChild(se); scroll();
      cmp.busy(true);
      var typed = C.docs.filter(function (d) { return !d.scanId; }), scans = C.docs.filter(function (d) { return d.scanId; });
      var documentText = typed.length === 1 ? typed[0].text : typed.map(function (d) { return '【' + d.name + '】\n' + d.text; }).join('\n\n');
      var body = {
        message: msg, history: C.history.slice(0, -1).map(function (h) { return { role: h.role, text: h.text }; }),
        databases: ['lex.uz'], topic: null, topics: null, autoDetect: true,
        documentText: documentText || null, docTicket: typed.length === 1 ? (typed[0].docTicket || null) : null,
        scanIds: scans.length ? scans.map(function (d) { return { id: d.scanId, name: d.name }; }) : null,
        confirmedJob: confirmedJob, stream: true,
        firmWorkspaceId: J.chatKb ? J.chatKb.chosen() : null
      };
      C.ctrl = new AbortController();
      var res;
      try { res = await fetch('/api/legal-chat', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: C.ctrl.signal }); }
      catch (e) { cmp.busy(false); se.remove(); C.history.pop(); a.appendChild(J.h('<p class="err">' + esc(t('err.net')) + '</p>')); retryBtn(a, msg, shown, confirmedJob); return; }
      if (res.status === 401) return J.toLogin();
      var ct = res.headers.get('Content-Type') || '';
      if (!res.ok || ct.indexOf('event-stream') < 0) {
        var d = {}; try { d = await res.json(); } catch (e) {}
        if (!res.ok && d && typeof d === 'object') d._status = res.status;
        se.remove(); cmp.busy(false);
        if (res.status === 409 && d.code === 'DOC_COST_CONFIRM') return costCard(a, d, msg, shown);
        if (res.ok) { finishAi(a, d, shown); afterReply(d); return; }
        C.history.pop();
        var lim = J.handleLimit(d);
        a.appendChild(J.h('<div class="note"></div>')); $('.note', a).textContent = J.errMsg(d);
        if (lim) { var bt = J.h('<div class="btns" style="margin-top:10px"><button class="pill sm">' + esc(t('limit.btn')) + '</button></div>'); bt.firstChild.onclick = function () { J.openPlans({ ended: true }); }; a.appendChild(bt); }
        // a server or gateway failure (5xx, 0) is retried with one tap; a limit or a refused request is not
        else if (!res.status || res.status >= 500) retryBtn(a, msg, shown, confirmedJob);
        return;
      }
      // SSE oqimi
      var live = null, acc = '', done = null, err = null;
      function ensureLive() { if (!live) { live = J.h('<div class="md live"></div>'); a.appendChild(live); } return live; }
      try {
        var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
        for (;;) {
          var rr = await reader.read(); if (rr.done) break;
          buf += dec.decode(rr.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf('\n')) !== -1) {
            var line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
            if (line.indexOf('data:') !== 0) continue;
            var ev; try { ev = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
            if (ev.type === 'status') setStep(se, STEP_OF[ev.kind] != null ? STEP_OF[ev.kind] : 1);
            else if (ev.type === 'status_clear') { acc = ''; if (live) live.textContent = ''; }
            else if (ev.type === 'token') { setStep(se, 2); acc += ev.t; ensureLive().textContent = acc; if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160) scroll(); }
            else if (ev.type === 'replace') { setStep(se, 3); acc = ev.text; ensureLive().textContent = acc; }
            else if (ev.type === 'done') done = ev;
            else if (ev.type === 'error') err = ev;
          }
        }
      } catch (e) { if (e.name === 'AbortError') err = { error: '—' }; else err = err || { error: t('err.cut') }; }
      cmp.busy(false); C.ctrl = null;
      if (live) live.remove();
      if (done) {
        var n = J.md(done.reply || '').sources.length; doneSteps(se, n); finishAi(a, done, shown);
        // X5 (Q6): what the claim guard left is not an answer - the unit was returned; it is not kept in the chat, and the
        // same question goes again in one tap
        if (done.notSubstantive) { C.history.pop(); J.refreshTariff(); retryBtn(a, msg, shown, confirmedJob); }
        else afterReply(done);
        scroll(); return;
      }
      se.remove(); C.history.pop();
      var p2 = J.h('<p class="err"></p>'); p2.textContent = (err && err.error) || t('err.cut'); a.appendChild(p2);
      if (err && err.quotaRefunded) a.appendChild(J.h('<p class="muted" style="font-size:13px">↺</p>'));
      retryBtn(a, msg, shown, confirmedJob);
    }
    /* "Qayta urinish": the same message with the same documents (still in this chat: C.docs) and the cost already
       confirmed - nothing is uploaded or typed again. A stream cut before anything arrived is not charged (the server
       releases its units), so the retry is the only charge. */
    function retryBtn(a, msg, shown, confirmedJob) {
      var b = J.h('<div class="btns" style="margin-top:10px"><button type="button" class="pill sm" data-a="retry">' + J.icon('refresh') + '<span>' + esc(t('err.retry')) + '</span></button></div>');
      $('[data-a=retry]', b).onclick = function () {
        if (C.ctrl) return;
        a.remove();
        C.history.push({ role: 'user', text: msg });
        ask(msg, shown, confirmedJob);
      };
      a.appendChild(b); scroll();
    }
    function afterReply(d) {
      C.history.push({ role: 'model', text: d.reply || '', nextActions: d.nextActions || [], citator: d.citator || [], firm: d.firm || null });
      save(); J.refreshTariff();
    }
    function costCard(a, d, msg, shown) {
      var card = J.h('<div class="card"><h4>' + esc(t('cost.title')) + '</h4><p class="muted" style="font-size:14px"></p><div class="btns"><button class="pill sm" data-a="ok">' + esc(t('cost.ok')) + '</button><button class="pill sm ghost" data-a="no">' + esc(t('cost.no')) + '</button></div></div>');
      $('p', card).textContent = d.message || '';
      a.appendChild(card); scroll();
      $('[data-a=no]', card).onclick = function () { a.remove(); C.history.pop(); };
      $('[data-a=ok]', card).onclick = function () {
        var cj = {}; var sv = d.services || [d.service || 'analysis'];
        (d.quotes || [d.quote]).forEach(function (q, i) { if (q) cj[sv[i]] = q.units; });
        a.remove(); ask(msg, shown, cj);
      };
    }
    async function save() {
      if (C.history.length < 2) return;
      // birinchi saqlash tugamay ikkinchisi kelsa, ikkita bir xil suhbat yaratilmasin
      if (C.saving) { C.saveAgain = true; return; }
      C.saving = true;
      try { await saveNow(); } finally { C.saving = false; }
      if (C.saveAgain) { C.saveAgain = false; save(); }
    }
    async function saveNow() {
      var r = await J.api('/api/ai-chat-sessions', { method: 'POST', body: { id: C.id, title: C.title || C.history[0].text.slice(0, 60), databases: ['lex.uz'], topic: null, messages: C.history } });
      if (r.ok && r.data.id) {
        var isNew = !C.id; C.id = r.data.id;
        if (isNew) history.replaceState(null, '', '#/c/' + C.id);
        J.loadSessions();
      }
    }

    // ---- ochish: yangi yoki saqlangan suhbat ----
    if (id && id !== 'new') {
      if (String(C.id) !== String(id) || !C.history.length) {
        C.id = id; C.history = []; C.docs = [];
        thread.innerHTML = '<div class="skel" style="width:60%"></div><div class="skel" style="width:90%"></div>';
        var r = await J.api('/api/ai-chat-sessions/' + encodeURIComponent(id));
        thread.innerHTML = '';
        if (!r.ok) { thread.appendChild(J.h('<p class="muted">' + esc(J.errMsg(r.data)) + '</p>')); return; }
        C.title = r.data.title || ''; C.history = (r.data.messages || []).map(function (m) { return { role: m.role === 'user' ? 'user' : 'model', text: m.text || '', nextActions: m.nextActions || [], citator: m.citator || [], firm: m.firm || null }; });
      }
      J.setTitle(C.title);
      var lastQ = '';
      C.history.forEach(function (m) { if (m.role === 'user') { lastQ = m.text; userBubble(m.text); } else finishAi(aiBox(), { reply: m.text, nextActions: m.nextActions, citator: m.citator, firm: m.firm }, lastQ); });
      scroll();
      if (C.again) { var ag = C.again; C.again = null; if (ag.id === String(id)) send(ag.payload); }
    } else {
      J.setTitle(t('new'));
      if (C.pending) { var p = C.pending; C.pending = null; send(p); }
      else if (C.preFiles) { var pf = C.preFiles; C.preFiles = null; pf.forEach(function (f) { cmp.addReady(f); }); }
      else cmp.focus();
    }
  };

  /* ================= TARIX ================= */
  J.loadSessions = async function () {
    var r = await J.api('/api/ai-chat-sessions');
    J.S.sessions = r.ok && Array.isArray(r.data) ? r.data : [];
    J.emit('sessions');
  };
})(window);
