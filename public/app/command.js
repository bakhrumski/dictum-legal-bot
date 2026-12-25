/* "Buyruq" tugmasi (ovozli agent, 2-PR, 2026-12-25, egasi: "Ha, boshla"): har bir sahifada - kompyuterda yuqorida,
   telefonda pastki qatorning o'rtasida. Bir marta bosiladi va gapiriladi: gap tugagach o'zi to'xtaydi (yoki [Tayyor]).
   Bajarish chatdagi bilan bir xil: /api/voice/command/parse -> J.voiceCard (chat.js); oddiy amal darhol, yozadigani
   tasdiq bilan, o'chirish / yuborish / to'lov - hech qachon. Tanilmagan gap hech narsa bajarmaydi: matn tuzatiladi yoki
   savol sifatida yuboriladi. Kimga ko'rinishi serverda: VOICE_BUTTON = master (standart) / all / off. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, esc = J.esc;
  var MAX = 30, KEY = 'jai-cmd';
  var TX = {
    uz: { btn: 'Buyruq', title: 'Ovozli buyruq', listen: 'Tinglayapman', what: 'Nima qilay?', done: 'Tayyor', cancel: 'Bekor', again: 'Yana aytish', more: 'Yana buyruq', close: 'Yopish',
      busy: 'Tushunyapman…', run: 'Bajarilyapti…', eg: 'Masalan: «hujjatlarimni och», «yangi ish och: Ijara qarzi»', egMatter: 'Masalan: «shu ishga yozuv qo‘sh: avans keldi», «hujjatlarimni och»',
      miss: 'Bunday buyruq topilmadi', missNote: 'Hech narsa bajarilmadi. Matnni tuzating yoki savol qilib yuboring.', quiet: 'Ovoz eshitilmadi', denied: 'Mikrofonga ruxsat berilmagan', type: 'Buyruqni yozsangiz ham bo‘ladi.',
      here: 'Bu buyruq shu sahifada ishlamaydi', hereNote: 'Avval kerakli suhbat yoki hujjatni oching.', go: 'Bajarish', ask: 'Savol sifatida yuborish', field: 'Buyruq matni', pick: 'Raqamini bosing yoki mikrofonni bosib «ikkinchisi» deng.' },
    ru: { btn: 'Команда', title: 'Голосовая команда', listen: 'Слушаю', what: 'Что сделать?', done: 'Готово', cancel: 'Отмена', again: 'Сказать ещё раз', more: 'Ещё команда', close: 'Закрыть',
      busy: 'Разбираю…', run: 'Выполняю…', eg: 'Например: «открой мои документы», «новое дело: Долг по аренде»', egMatter: 'Например: «добавь заметку: аванс пришёл», «открой мои дела»',
      miss: 'Такой команды нет', missNote: 'Ничего не выполнено. Исправьте текст или отправьте как вопрос.', quiet: 'Голос не слышен', denied: 'Нет доступа к микрофону', type: 'Команду можно и написать.',
      here: 'Эта команда здесь не работает', hereNote: 'Сначала откройте нужный чат или документ.', go: 'Выполнить', ask: 'Отправить как вопрос', field: 'Текст команды', pick: 'Нажмите номер или нажмите микрофон и скажите «второй».' },
    en: { btn: 'Command', title: 'Voice command', listen: 'Listening', what: 'What should I do?', done: 'Done', cancel: 'Cancel', again: 'Say it again', more: 'Another command', close: 'Close',
      busy: 'Working it out…', run: 'Doing it…', eg: 'Say it in Uzbek or Russian: «hujjatlarimni och»', egMatter: 'Say it in Uzbek or Russian: «shu ishga yozuv qo‘sh: avans keldi»',
      miss: 'No such command', missNote: 'Nothing was done. Correct the text or send it as a question.', quiet: 'No voice was heard', denied: 'The microphone is not allowed', type: 'You can also type the command.',
      here: 'This command does not work here', hereNote: 'Open the chat or the document first.', go: 'Run', ask: 'Send as a question', field: 'Command', pick: 'Press a number, or press the microphone and say which one.' }
  };
  function s(k) { return (TX[J.lang] || TX.uz)[k]; }

  /* ---------- gap tugaganini sezish ----------
     level: J.micMeter's 0..1, ten times a second. The floor follows the room's noise: down at once, up slowly.
     'stop' - something was said and 1.4 s of quiet followed; 'quiet' - nothing for 10 s. A level that never moves
     (no audio context) decides nothing: the person presses [Tayyor]. */
  J.speechEnd = function (o) {
    var hold = (o && o.hold) || 1400, wait = (o && o.wait) || 10000;
    var floor = 0.03, loud = 0, heard = false, quietAt = 0, startAt = 0, alive = false;
    return function (level, now) {
      startAt = startAt || now;
      if (level > 0.002) alive = true;
      if (!alive) return null;
      var speaking = level > Math.max(0.1, floor * 2);
      floor = level < floor ? level : floor + (level - floor) * 0.02;
      if (speaking) { loud++; if (loud >= 2) heard = true; quietAt = 0; return null; }
      loud = 0;
      if (!heard) return now - startAt >= wait ? 'quiet' : null;
      quietAt = quietAt || now;
      return now - quietAt >= hold ? 'stop' : null;
    };
  };

  /* ---------- "ikkinchisi" ---------- */
  var ORD = [
    /^(?:1|bir|birinchi\S*|bitta|один|перв\S*)$/, /^(?:2|ikki|ikkinchi\S*|два|втор\S*)$/, /^(?:3|uch|uchinchi\S*|три|трет\S*)$/,
    /^(?:4|to'rt|to'rtinchi\S*|четыре|четв[её]рт\S*)$/, /^(?:5|besh|beshinchi\S*|пять|пят\S*)$/
  ];
  function plain(t) { return String(t || '').toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").replace(/[^a-zа-яёўқғҳ0-9' ]+/gi, ' ').replace(/\s+/g, ' ').trim(); }
  /** Which of the titles the person meant: a number, or words that fit one title only; else -1. */
  J.pickSpoken = function (text, titles) {
    var words = plain(text).replace(/(\d)\s*(?:chi\S*|nchi\S*|si|й|ая|ое|ую)(?=\s|$)/g, '$1').split(' ').filter(function (w) { return w && !/^(?:och|oching|ochib|ber|ni|raqam\S*|variant\S*|ish\S*|номер|открой|дело)$/.test(w); });
    if (!words.length) return -1;
    if (words.length === 1) {
      for (var i = 0; i < ORD.length; i++) if (ORD[i].test(words[0])) return i < titles.length ? i : -1;
      if (/^(?:oxirgi\S*|последн\S*)$/.test(words[0])) return titles.length - 1;
    }
    var fit = titles.map(function (x, n) { return { n: n, t: plain(x).split(' ') }; }).filter(function (x) {
      return words.every(function (w) { return x.t.some(function (y) { return y === w || (w.length >= 4 && y.length >= 4 && (y.indexOf(w.slice(0, 5)) === 0 || w.indexOf(y.slice(0, 5)) === 0)); }); });
    });
    return fit.length === 1 ? fit[0].n : -1;
  };

  /* ---------- tugma ---------- */
  var on = false;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) { /* no storage: asked each time */ }
  /** Whether the button is drawn: the last answer of the server, so the bottom row does not change after it is shown. */
  J.commandOn = function () { return on && !!G.MediaRecorder; };
  function mark() {
    var live = !!(win && win.rec);
    J.$$('.cmd-top,.bn-mic').forEach(function (b) { b.classList.toggle('on', live); b.setAttribute('aria-expanded', win ? 'true' : 'false'); });
  }
  J.commandButton = function (cls) {
    var b = J.h('<button type="button" class="' + cls + '" aria-haspopup="dialog" aria-expanded="false" title="' + esc(s('title')) + '" aria-label="' + esc(s('title')) + '">' + J.icon('mic') + '<span>' + esc(s('btn')) + '</span></button>');
    b.onclick = press;
    return b;
  };
  function drawTop() {
    var old = $('.top .cmd-top'); if (old) old.remove();
    var scope = $('.top #scope');
    if (J.commandOn() && scope) scope.parentNode.insertBefore(J.commandButton('cmd-top'), scope);
  }
  J.drawCommand = function () {
    drawTop();
    J.api('/api/voice/command/button', { allow401: true }).then(function (r) {
      if (!r.ok && r.status !== 401) return;
      var now = !!(r.ok && r.data && r.data.button);
      if (now === on) return;
      on = now;
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* as above */ }
      drawTop(); if (J.drawBottomNav) J.drawBottomNav();
    });
  };

  /* ---------- oyna ---------- */
  var win = null; // { el, body, rec, choice, from }
  function halt(w) {
    if (!w) return;
    clearInterval(w.timer); w.timer = null;
    if (w.meter) { w.meter.stop(); w.meter = null; }
    if (w.stream) { w.stream.getTracks().forEach(function (tr) { tr.stop(); }); w.stream = null; }
  }
  function close(back) {
    var w = win; if (!w) return;
    win = null; w.gone = true;
    if (w.rec && w.rec.state === 'recording') { w.rec.onstop = function () {}; w.rec.stop(); }
    w.rec = null; halt(w); w.el.remove(); mark();
    if (back) { var b = J.$$('.cmd-top,.bn-mic').filter(function (x) { return x.offsetWidth; })[0]; if (b) b.focus(); }
  }
  J.closeCommand = close;
  function open() {
    if (win) return win;
    var el = J.h('<div class="cw" role="dialog" aria-label="' + esc(s('title')) + '" data-nomic><div class="cw-h"><span class="cw-ic">' + J.icon('mic') + '</span><b class="cw-t" aria-live="polite"></b>' +
      '<button type="button" class="ib" data-w="x" aria-label="' + esc(s('close')) + '">' + J.icon('x') + '</button></div><div class="cw-b"></div></div>');
    $('[data-w=x]', el).onclick = function () { close(true); };
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(true); } });
    document.body.appendChild(el);
    win = { el: el, body: $('.cw-b', el), rec: null, choice: null, from: location.hash || '#/' };
    return win;
  }
  function show(state, title, html) {
    var w = open();
    w.el.className = 'cw cw-' + state; $('.cw-t', w.el).textContent = title; w.body.innerHTML = html || '';
    return w;
  }
  /** One press: starts; while listening - finishes; with a card or a list open - listens again (the list waits for its number). */
  function press() {
    if (win && win.rec) { stop(); return; }
    if (win && win.asking) return;
    listen();
  }
  J.command = press;
  function stop() { var w = win; if (w && w.rec && w.rec.state === 'recording') w.rec.stop(); }

  async function listen() {
    var choice = win && win.choice, w = open();
    w.asking = true; w.choice = choice || null;
    if (J.closeVoiceBar) J.closeVoiceBar();
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { stream = null; }
    if (w.gone) { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); return; }
    w.asking = false;
    if (!stream) { typed(s('denied'), '', s('type')); return; }
    var matter = /^#\/ishlar\/[^/?]+/.test(location.hash || '');
    show('listen', s('listen'), '<div class="cw-m"></div><p class="cw-q">' + esc(s('what')) + '</p><div class="vc-acts"><button type="button" class="pill sm" data-w="ok">' + esc(s('done')) + '</button>' +
      '<button type="button" class="pill sm ghost" data-w="no">' + esc(s('cancel')) + '</button></div><p class="cw-f muted">' + esc(choice ? s('pick') : s(matter ? 'egMatter' : 'eg')) + '</p>');
    var chunks = [], rec = new MediaRecorder(stream), ended = J.speechEnd(), t0 = Date.now(), silent = false;
    w.stream = stream; w.rec = rec;
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      halt(w); w.rec = null; mark();
      if (w.gone) return;
      if (silent) { typed(s('quiet'), '', s('type')); return; }
      send(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
    };
    rec.start();
    w.meter = J.micMeter(stream, $('.cw-m', w.body));
    w.timer = setInterval(function () {
      var r = w.meter ? ended(w.meter.level(), Date.now()) : null;
      if (r === 'quiet') silent = true;
      if (r || Date.now() - t0 >= MAX * 1000) stop();
    }, 100);
    $('[data-w=ok]', w.body).onclick = stop;
    $('[data-w=no]', w.body).onclick = function () { close(true); };
    $('[data-w=ok]', w.body).focus();
    mark();
  }

  async function send(blob) {
    var w = show('busy', s('busy'), '<div class="cw-w"><span class="spin"></span></div>'), fd = new FormData();
    fd.append('file', blob, 'command.' + (/ogg/.test(blob.type) ? 'ogg' : /mp4|aac/.test(blob.type) ? 'm4a' : 'webm'));
    fd.append('lang', J.lang === 'ru' ? 'ru' : 'uz');
    // the answer already holds the command: one trip to the server, not two
    fd.append('place', 'button');
    var r = await J.api('/api/voice/dictate', { method: 'POST', body: fd });
    if (w.gone) return;
    if (!r.ok) { typed(s('title'), '', J.errMsg(r.data) + ' ' + s('type')); return; }
    understand(String(r.data.text || '').trim(), true, r.data);
  }

  /** The words of a command: a pick from the open list, a command of this page, or nothing (and nothing is done). */
  async function understand(text, voice, said) {
    var w = win; if (!w) return;
    if (w.choice) {
      var n = -1;
      (said && said.texts || [text]).forEach(function (x) { if (n < 0) n = J.pickSpoken(x, w.choice.titles); });
      if (n > -1) { var c0 = w.choice; w.choice = null; show('card', s('title'), ''); w.body.appendChild(c0.card); c0.choose(n); return; }
      w.choice = null;
    }
    var c = said && said.command;
    if (!said || said.command === undefined) {
      var p = await J.api('/api/voice/command/parse', { method: 'POST', body: { text: text, place: 'button', voice: voice } });
      if (w.gone) return;
      c = p.ok && p.data && p.data.command;
    }
    if (!c) { typed(s('miss'), text, s('missNote')); return; }
    var box = J.openComposer && document.body.contains(J.openComposer.el) ? J.openComposer : null;
    if (c.kind === 'context' && !J.voiceUi[c.action] && !(box && box.can(c))) { typed(s('here'), text, s('hereNote')); return; }
    // leaving the page would lose a draft, a file or an answer being written: the card waits for its button
    if (((c.kind !== 'context' || c.leaves) && box && (box.loses() || box.draft())) || (c.action === 'copy_answer' && !J.canCopyLater())) c.instant = false;
    var m = /^#\/ishlar\/([^/?]+)/.exec(location.hash || '');
    show('card', s('title'), '<div class="cw-w"><span class="spin"></span><span class="muted">' + esc(s('run')) + '</span></div>');
    var card = J.voiceCard(w.body, c, text, {
      lastMatterId: m ? m[1] : null,
      context: box ? box.context : null,
      onContext: box ? box.onContext : null,
      again: J.command, againText: s('more'), pickNote: s('pick'),
      onPick: function (x) { w.choice = { titles: x.titles, choose: x.choose, card: card.el }; },
      onClose: function () { close(true); },
      onDone: function () { close(); }
    });
  }

  /** The heard words in a field: corrected and run, sent as a question, or said again. */
  function typed(title, value, note) {
    // words that are no command are most likely a question: that button comes first then
    function pill(id, text, main, ic) { return '<button type="button" class="pill sm' + (main ? '' : ' ghost') + '" data-w="' + id + '">' + (ic || '') + esc(text) + '</button>'; }
    var runB = pill('run', s('go'), !value), again = pill('again', s('again'), false, J.icon('mic')), askB = pill('ask', s('ask'), !!value);
    var w = show('type', title, '<input class="inp" maxlength="300" aria-label="' + esc(s('field')) + '" placeholder="' + esc(s('field')) + '"><p class="cw-f muted"></p>' +
      '<div class="vc-acts">' + (value ? askB + again + runB : runB + again + askB) + '</div>');
    var inp = $('.inp', w.body), run = $('[data-w=run]', w.body), ask = $('[data-w=ask]', w.body);
    inp.value = value; $('.cw-f', w.body).textContent = note;
    // the same words would only fail again: [Bajarish] waits for a change
    function sync() { var v = inp.value.trim(); run.disabled = v.length < 2 || v === value; ask.disabled = v.length < 2; }
    inp.oninput = sync; sync();
    function go() { if (!run.disabled) { value = inp.value.trim(); understand(value, false); } }
    run.onclick = go;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
    $('[data-w=again]', w.body).onclick = press;
    ask.onclick = function () {
      var q = inp.value.trim(), box = J.openComposer && document.body.contains(J.openComposer.el) ? J.openComposer : null;
      close();
      if (box) box.ask(q); else J.askAgain(null, q);
    };
  }

  // another page: a command said for the old one is dropped
  J.on('route', function (h) { if (win && '#' + h !== win.from) close(); });
})(window);
