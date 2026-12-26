/* Kun tartibi (2026-12-26, egasi: «bugun nima ishlarim bor» - o'sha kungi sudlar vaqti, mijozlar bilan uchrashuv, dashboardda
   qaysi ishlar bo'lsa o'sha). Sahifa #/kun: yetti kun, har kunning sud, uchrashuv, muddat va vazifalari, muddati o'tganlari va
   sizni kutayotganlar. Ovoz bilan: src/voice/agenda-commands.js - ko'rsatish darhol, qo'shish va ko'chirish to'ldirilgan
   shaklda: [Saqlash] bosilmaguncha hech narsa yozilmaydi. Server: src/agenda/agenda.js. AI yo'q, birlik yo'q. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var S = {
    uz: { nav: 'Kun tartibi', add: 'Qo‘shish', none: 'Bu kunga hech narsa yozilmagan.', noneWeek: 'Bu kunlarga hech narsa yozilmagan.', today: 'Bugun', tomorrow: 'Ertaga', all: 'Hammasi', prev: 'Oldingi kunlar', next: 'Keyingi kunlar',
      late: 'Muddati o‘tgan', wait: 'Sizni kutmoqda', msgs: 'Mijozlardan o‘qilmagan xabar', queue: 'Navbatdagi murojaatlar', open: 'Ochish',
      k: { hearing: 'Sud', meeting: 'Uchrashuv', deadline: 'Muddat', task: 'Vazifa' }, f: { what: 'Nima', kind: 'Turi', date: 'Sana', time: 'Vaqt', matter: 'Ish', noMatter: 'Ishsiz' },
      save: 'Saqlash', cancel: 'Bekor', del: 'O‘chirish', edit: 'O‘zgartirish', newT: 'Yangi yozuv', done: 'Bajarildi', saved: 'Qo‘shildi: {t}', moved: 'Ko‘chirildi: {t}', did: 'Bajarildi: {t}', gone: 'O‘chirildi: {t}', undo: 'Qaytarish',
      was: 'Avval: {t}', tAdd: 'Kun tartibiga qo‘shish', tMove: 'Ko‘chirish', noRow: 'Kun tartibida bunday yozuv topilmadi.', home: 'Bugungi ishlar', which: 'Qaysi biri?', days: ['Yak', 'Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha'],
      long: ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'], m: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'], sep: '-', ph: 'Masalan: Mijoz bilan uchrashuv' },
    ru: { nav: 'План дня', add: 'Добавить', none: 'На этот день ничего не записано.', noneWeek: 'На эти дни ничего не записано.', today: 'Сегодня', tomorrow: 'Завтра', all: 'Все', prev: 'Предыдущие дни', next: 'Следующие дни',
      late: 'Просрочено', wait: 'Ждёт вас', msgs: 'Непрочитанные сообщения клиентов', queue: 'Обращения в очереди', open: 'Открыть',
      k: { hearing: 'Суд', meeting: 'Встреча', deadline: 'Срок', task: 'Задача' }, f: { what: 'Что', kind: 'Вид', date: 'Дата', time: 'Время', matter: 'Дело', noMatter: 'Без дела' },
      save: 'Сохранить', cancel: 'Отмена', del: 'Удалить', edit: 'Изменить', newT: 'Новая запись', done: 'Выполнено', saved: 'Добавлено: {t}', moved: 'Перенесено: {t}', did: 'Выполнено: {t}', gone: 'Удалено: {t}', undo: 'Вернуть',
      was: 'Было: {t}', tAdd: 'Добавить в план дня', tMove: 'Перенести', noRow: 'В плане дня такой записи нет.', home: 'Дела на сегодня', which: 'Какая запись?', days: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
      long: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'], m: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], sep: ' ', ph: 'Например: Встреча с клиентом' },
    en: { nav: 'Day plan', add: 'Add', none: 'Nothing is written for this day.', noneWeek: 'Nothing is written for these days.', today: 'Today', tomorrow: 'Tomorrow', all: 'All', prev: 'Earlier days', next: 'Later days',
      late: 'Overdue', wait: 'Waiting for you', msgs: 'Unread client messages', queue: 'Requests in the queue', open: 'Open',
      k: { hearing: 'Court', meeting: 'Meeting', deadline: 'Deadline', task: 'Task' }, f: { what: 'What', kind: 'Kind', date: 'Date', time: 'Time', matter: 'Matter', noMatter: 'No matter' },
      save: 'Save', cancel: 'Cancel', del: 'Delete', edit: 'Edit', newT: 'New entry', done: 'Done', saved: 'Added: {t}', moved: 'Moved: {t}', did: 'Done: {t}', gone: 'Deleted: {t}', undo: 'Undo',
      was: 'Before: {t}', tAdd: 'Add to the day plan', tMove: 'Move', noRow: 'There is no such entry in the day plan.', home: 'Today', which: 'Which one?', days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], m: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], sep: ' ', ph: 'For example: Meeting with a client' }
  };
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; return v ? x.replace('{t}', v) : x; }
  if (G.JAI_I18N) ['uz', 'ru', 'en'].forEach(function (l) { (G.JAI_I18N[l] = G.JAI_I18N[l] || {})['nav.plan'] = S[l].nav; });
  var KINDS = ['hearing', 'meeting', 'deadline', 'task'], ICON = { hearing: 'scale', meeting: 'team', deadline: 'flag', task: 'check' };

  function utc(d) { return new Date(d + 'T00:00:00Z'); }
  function plus(d, n) { return new Date(utc(d).getTime() + n * 86400000).toISOString().slice(0, 10); }
  function today() { return new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10); }
  function dayName(d, short) {
    var x = utc(d), t = today(), near = d === t ? s('today') : (d === plus(t, 1) ? s('tomorrow') : ''), date = x.getUTCDate() + s('sep') + s('m')[x.getUTCMonth()];
    return short ? (near || date) : (near ? near + ', ' + date : date) + ', ' + s('long')[x.getUTCDay()];
  }
  function when(x) { return dayName(x.date, true) + (x.time ? ' ' + x.time : ''); }

  /* ---------- shakl: qo'lda qo'shish, o'zgartirish va ovoz bilan aytilgani ---------- */
  /** Draws the form into host. o: { item, matters, removable, onSave(values, button), onCancel, onRemove } */
  function form(host, o) {
    var x = o.item || {};
    host.innerHTML = '<div class="ag-f"><div class="field"><label>' + esc(s('f').what) + '</label><input class="inp" data-f="title" maxlength="160" placeholder="' + esc(s('ph')) + '"></div>' +
      '<div class="ag-f2"><div class="field"><label>' + esc(s('f').date) + '</label><input class="inp" type="date" data-f="date"></div><div class="field"><label>' + esc(s('f').time) + '</label><input class="inp" type="time" data-f="time"></div>' +
      '<div class="field"><label>' + esc(s('f').kind) + '</label><select class="inp" data-f="kind">' + KINDS.map(function (k) { return '<option value="' + k + '">' + esc(s('k')[k]) + '</option>'; }).join('') + '</select></div></div>' +
      (o.matters && o.matters.length ? '<div class="field"><label>' + esc(s('f').matter) + '</label><select class="inp" data-f="matterId"><option value="">' + esc(s('f').noMatter) + '</option>' + o.matters.map(function (m) { return '<option value="' + esc(m.id) + '"></option>'; }).join('') + '</select></div>'
        : (x.matterTitle ? '<p class="muted ag-m">' + J.icon('folder') + '<span></span></p>' : '')) +
      '<div class="ag-acts"><button type="button" class="pill sm" data-a="ok">' + esc(s('save')) + '</button><button type="button" class="pill sm ghost" data-a="no">' + esc(s('cancel')) + '</button>' +
      (o.onRemove ? '<button type="button" class="pill sm ghost ag-del" data-a="del">' + J.icon('trash') + esc(s('del')) + '</button>' : '') + '</div></div>';
    var f = function (k) { return $('[data-f=' + k + ']', host); };
    f('title').value = x.title || ''; f('date').value = x.date || today(); f('time').value = x.time || ''; f('kind').value = x.kind || 'meeting';
    if (f('matterId')) { o.matters.forEach(function (m, i) { f('matterId').options[i + 1].textContent = m.title; }); f('matterId').value = x.matterId || ''; }
    if ($('.ag-m span', host)) $('.ag-m span', host).textContent = x.matterTitle;
    function ok() {
      if (f('title').value.trim().length < 2) { f('title').focus(); return; }
      o.onSave({ title: f('title').value.trim(), date: f('date').value, time: f('time').value || null, kind: f('kind').value, matterId: f('matterId') ? f('matterId').value || null : x.matterId || null }, $('[data-a=ok]', host));
    }
    $('[data-a=ok]', host).onclick = ok;
    f('title').onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ok(); } };
    $('[data-a=no]', host).onclick = o.onCancel;
    if (o.onRemove) $('[data-a=del]', host).onclick = o.onRemove;
  }
  async function send(method, id, body, btn) {
    if (btn) btn.disabled = true;
    var r = await J.api('/api/agenda' + (id ? '/' + encodeURIComponent(id) : ''), { method: method, body: body });
    if (btn) btn.disabled = false;
    if (!r.ok) { J.toast(J.errMsg(r.data), 5000); return null; }
    return r.data;
  }
  function again() { if (/^#\/kun(?:\?|$)/.test(location.hash) && J.viewDay.redraw) J.viewDay.redraw(); }
  /** The row under the page with [Qaytarish]; undo writes the row as it was. */
  function said(text, undo, extra) {
    J.voiceBar(Object.assign({ text: text, undoLabel: s('undo'), onUndo: undo ? function () { undo().then(again); } : null }, extra || {}));
  }
  function core(x) { return { title: x.title, kind: x.kind, date: x.date, time: x.time, done: x.done }; }

  /** A command about the plan came back from the server (chat.js J.voiceCard): the form, a choice, or "no such thing". */
  J.agendaCard = function (card, d, o) {
    function go(x) { J.go('#/kun?d=' + x.date); }
    function one(x) {
      if (d.action === 'done') {
        send('PATCH', x.id, { done: true }).then(function (r) { if (!r) return; o.close(); go(x); said(s('did', x.title), function () { return send('PATCH', x.id, { done: false }); }, o.bar); });
        return;
      }
      o.title(s(d.action === 'move' ? 'tMove' : 'tAdd') + (x.was ? ' · ' + s('was', when({ date: x.was.date, time: x.was.time })) : ''));
      form(o.host, { item: x, onCancel: o.cancel, onSave: async function (v, btn) {
        var moved = d.action === 'move', r = await send(moved ? 'PATCH' : 'POST', moved ? x.id : null, v, btn);
        if (!r) return;
        o.close(); go(r.item);
        said(s(moved ? 'moved' : 'saved', when(r.item) + ', ' + r.item.title), function () { return moved ? send('PATCH', r.item.id, core(r.was)) : send('DELETE', r.item.id); }, o.bar);
      } });
    }
    if (d.none) return o.none(s('noRow'));
    if (d.item) return one(d.item);
    if (d.items.length === 1) return one(d.items[0]);
    o.pick(s('which'), d.items.map(function (x) { return (x.was ? when(x.was) : when(x)) + ', ' + x.title; }), function (i) { one(d.items[i]); });
  };

  /** Adding or changing by hand. */
  async function edit(x) {
    var isNew = !x.id, matters = null;
    if (isNew) { var r = await J.api('/api/matters'); matters = r.ok ? (r.data.matters || []).filter(function (m) { return m.status === 'open' && m.access === 'write'; }).slice(0, 100) : null; }
    var m = J.modal({ cls: 'ag-modal', html: '<h2>' + esc(s(isNew ? 'newT' : 'edit')) + '</h2><div class="ag-host"></div>' });
    form($('.ag-host', m.body), { item: x, matters: matters, onCancel: function () { m.close(); },
      onSave: async function (v, btn) {
        var y = await send(isNew ? 'POST' : 'PATCH', x.id, v, btn);
        if (!y) return;
        m.close(); again();
        said(s(isNew ? 'saved' : 'moved', when(y.item) + ', ' + y.item.title), function () { return isNew ? send('DELETE', y.item.id) : send('PATCH', y.item.id, core(y.was)); });
      },
      onRemove: isNew ? null : async function () {
        if (!await send('DELETE', x.id)) return;
        m.close(); again();
        said(s('gone', x.title), function () { return send('POST', null, Object.assign(core(x), { matterId: x.matterId })); });
      } });
    if (isNew) $('[data-f=title]', m.body).focus();
  }

  /* ---------- sahifa ---------- */
  function rowHtml(x, i, dated) {
    return '<div class="ag-row' + (x.done ? ' done' : '') + '" data-i="' + i + '"><button type="button" class="ag-ck" role="checkbox" aria-checked="' + (x.done ? 'true' : 'false') + '" aria-label="' + esc(s('done')) + '"' + (x.source === 'workspace' ? ' disabled' : '') + '>' + J.icon('check') + '</button>' +
      '<span class="num ag-t">' + esc(dated ? dayName(x.date, true) : (x.time || '—')) + '</span><button type="button" class="ag-b"><b data-noalpha></b><small class="muted"></small></button></div>';
  }
  function fill(host, list) {
    $$('.ag-row', host).forEach(function (el) {
      var x = list[+el.dataset.i];
      $('b', el).textContent = x.title;
      $('small', el).innerHTML = J.icon(ICON[x.kind]) + '<span></span>';
      $('small span', el).textContent = [s('k')[x.kind], x.matterTitle].filter(Boolean).join(' · ');
      $('.ag-b', el).onclick = function () { if (x.source === 'workspace') J.go('#/jamoa'); else edit(x); };
      $('.ag-ck', el).onclick = async function () {
        // the mark stays where it was pressed; the list is not drawn again under the finger
        var on = !x.done, r = await send('PATCH', x.id, { done: on });
        if (!r) return;
        x.done = on; el.classList.toggle('done', on); this.setAttribute('aria-checked', on ? 'true' : 'false');
      };
    });
  }
  J.viewDay = function (query) {
    var q = {}; String(query || '').split('&').forEach(function (p) { var a = p.split('='); q[a[0]] = a[1]; });
    var t = today(), day = /^\d{4}-\d\d-\d\d$/.test(q.d || '') ? q.d : t, week = +q.n > 1, kind = KINDS.indexOf(q.k) > -1 ? q.k : '';
    var from = day >= t && day < plus(t, 7) ? t : day;
    J.setTitle(s('nav'));
    var v = J.mount('<div class="wrap narrow"><div class="vh"><div><h2>' + esc(s('nav')) + '</h2></div><button type="button" class="pill ag-add">' + J.icon('plus') + esc(s('add')) + '</button></div>' +
      '<div class="ag-strip" role="tablist"></div><div class="ag-list"><div class="skel"></div></div></div>');
    var data = null, seq = 0;
    $('.ag-add', v).onclick = function () { edit({ date: day }); };
    function strip() {
      var h = '<button type="button" class="ag-ar" data-m="-7" aria-label="' + esc(s('prev')) + '">' + J.icon('back') + '</button>';
      for (var i = 0; i < 7; i++) {
        var d = plus(from, i), n = data ? data.items.filter(function (x) { return x.date === d && !x.done; }).length : 0;
        h += '<button type="button" role="tab" class="ag-d' + (d === t ? ' now' : '') + (!week && d === day ? ' on' : '') + '" aria-selected="' + (!week && d === day) + '" data-d="' + d + '"><small>' + esc(s('days')[utc(d).getUTCDay()]) + '</small><b class="num">' + utc(d).getUTCDate() + '</b><i' + (n ? ' class="has"' : '') + '></i></button>';
      }
      h += '<button type="button" role="tab" class="ag-d ag-all' + (week ? ' on' : '') + '" aria-selected="' + week + '" data-d="">' + esc(s('all')) + '</button><button type="button" class="ag-ar ag-nx" data-m="7" aria-label="' + esc(s('next')) + '">' + J.icon('back') + '</button>';
      $('.ag-strip', v).innerHTML = h;
      $$('.ag-d', v).forEach(function (b) { b.onclick = function () { week = !b.dataset.d; if (b.dataset.d) day = b.dataset.d; kind = ''; keep(); strip(); list(); }; });
      $$('.ag-ar', v).forEach(function (b) { b.onclick = function () { from = plus(from, +b.dataset.m); day = from; keep(); load(); }; });
    }
    /** the address follows the chosen day, without a new step in the history */
    function keep() { try { history.replaceState(null, '', '#/kun?d=' + (week ? from + '&n=7' : day)); } catch (e) { /* the page works all the same */ } }
    function list() {
      if (!data) return;
      var box = $('.ag-list', v), items = data.items.filter(function (x) { return (week || x.date === day) && (!kind || x.kind === kind); });
      var late = kind ? [] : data.late, html = '', last = null, all = items.concat(late);
      if (kind) html += '<button type="button" class="chip on ag-k">' + esc(s('k')[kind]) + J.icon('x') + '</button>';
      if (!week) html += '<h3 class="ag-h">' + esc(dayName(day)) + '</h3>';
      items.forEach(function (x, i) { if (week && x.date !== last) { html += '<h3 class="ag-h">' + esc(dayName(x.date)) + '</h3>'; last = x.date; } html += rowHtml(x, i); });
      if (!items.length) html += '<div class="ag-none muted">' + esc(s(week ? 'noneWeek' : 'none')) + '</div>';
      if (late.length) html += '<h3 class="ag-h ag-late">' + esc(s('late')) + '</h3>' + late.map(function (x, i) { return rowHtml(x, items.length + i, true); }).join('');
      var w = data.waiting || {}, wait = [];
      if (w.messages) wait.push([w.messages, s('msgs'), w.messagesMatter ? '#/ishlar/' + w.messagesMatter : '#/ishlar']);
      if (J.isStaff && J.isStaff() && data.queue) wait.push([data.queue, s('queue'), '#/navbat']);
      if (wait.length) html += '<h3 class="ag-h">' + esc(s('wait')) + '</h3>' + wait.map(function (x) { return '<a class="ag-w" href="' + esc(x[2]) + '"><b class="num">' + esc(String(x[0])) + '</b><span>' + esc(x[1]) + '</span>' + J.icon('back') + '</a>'; }).join('');
      box.innerHTML = html;
      fill(box, all);
      if (kind) $('.ag-k', box).onclick = function () { kind = ''; keep(); list(); };
    }
    async function load() {
      var my = ++seq;
      strip();
      var got = await Promise.all([J.api('/api/agenda?from=' + from + '&days=7'), J.isStaff && J.isStaff() ? J.api('/api/stats', { allow401: true }) : null]);
      if (my !== seq || !document.body.contains(v)) return;
      if (!got[0].ok) { $('.ag-list', v).innerHTML = '<div class="empty-state">' + esc(J.errMsg(got[0].data)) + '</div>'; return; }
      data = got[0].data;
      data.queue = got[1] && got[1].ok && J.queueNeeds ? J.queueNeeds(got[1].data) : 0;
      strip(); list();
    }
    J.viewDay.redraw = load;
    load();
  };
  J.route(/^\/kun(?:\?(.*))?$/, function (q) { J.viewDay(q); });

  /* ---------- bosh sahifa: bugungi ishlar bir qatorda ---------- */
  var home = J.viewHome;
  J.viewHome = function () {
    home.apply(this, arguments);
    if (!J.S || !J.S.user) return;
    J.api('/api/agenda?days=1', { allow401: true }).then(function (r) {
      if (!r.ok || (location.hash && location.hash !== '#/' && location.hash !== '#')) return;
      var left = (r.data.items || []).filter(function (x) { return !x.done; }), late = (r.data.late || []).length, n = left.length + late;
      var host = $('#view .home') || $('#view .wrap');
      if (!n || !host || $('.ag-home', host)) return;
      var next = left.slice(0, 2).map(function (x) { return (x.time ? x.time + ' ' : '') + x.title; }).concat(late ? [s('late') + ': ' + late] : []).join(' · ');
      var el = J.h('<a class="card q-home ag-home" href="#/kun"><span class="q-home-n">' + n + '</span><span class="q-home-t"><b>' + esc(s('home')) + '</b><small></small></span><span class="pill sm">' + esc(s('open')) + '</span></a>');
      $('small', el).textContent = next;
      host.insertBefore(el, host.firstChild);
    });
  };
})(window);
