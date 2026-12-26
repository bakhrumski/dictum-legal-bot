/* Hujjat nomlari (2026-12-26): "hujjatlar nomini tartibga keltir" - takliflar ro'yxati, har birini tuzatish yoki belgisini olib
   tashlash mumkin; "... hujjatini ... deb nomla" - bitta hujjat. Taklif qoidasi: public/js/tidy-name.js. [Qaytarish] bor. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var S = {
    uz: { title: 'Hujjat nomlari', one: 'Hujjat nomi', btn: 'Nomlarni tartiblash', apply: 'Qo‘llash', cancel: 'Bekor', good: 'Hamma nomlar tartibda', done: '{n} ta hujjat nomi o‘zgardi', renamed: 'Nomi o‘zgardi: {n}', undo: 'Qaytarish', use: 'O‘zgartirish' },
    ru: { title: 'Названия документов', one: 'Название документа', btn: 'Упорядочить названия', apply: 'Применить', cancel: 'Отмена', good: 'Все названия в порядке', done: 'Изменено названий: {n}', renamed: 'Новое название: {n}', undo: 'Вернуть', use: 'Изменить' },
    en: { title: 'Document names', one: 'Document name', btn: 'Tidy names', apply: 'Apply', cancel: 'Cancel', good: 'All names are in order', done: 'Names changed: {n}', renamed: 'New name: {n}', undo: 'Undo', use: 'Change' }
  };
  function s(k, n) { var x = (S[J.lang] || S.uz)[k]; return n === undefined ? x : x.replace('{n}', n); }
  J.namesText = s;
  async function put(x, name) {
    var r, u = (x.kind === 'editor' ? '/api/editor/docs/' : '/api/documents/') + encodeURIComponent(x.id);
    if (x.kind === 'editor') {
      // open in the editor right now: its own title field saves it; otherwise saved at the revision it is on
      var here = G.location.hash.indexOf(x.id) > 0 && $('.ed-title');
      if (here) { here.value = name; here.dispatchEvent(new Event('input', { bubbles: true })); return true; }
      r = await J.api(u);
      if (r.ok) r = await J.api(u, { method: 'PUT', body: { title: name, revision: r.data.revision } });
    } else r = await J.api(u, { method: 'PATCH', body: { name: name } });
    if (!r.ok) J.toast(J.errMsg(r.data));
    return r.ok;
  }
  function told() { J.emit('documents'); }

  /** list: [{ id, was, name, kind? }] */
  function open(list, single) {
    var m = J.modal({ cls: 'nm-modal', html: '<h2>' + esc(s(single ? 'one' : 'title')) + '</h2><div class="nm-l">' + list.map(function (x, i) {
      return '<div class="nm-r">' + (single ? '' : '<input type="checkbox" checked data-c="' + i + '" aria-label="' + esc(s('use')) + '">') + '<div><small class="muted" data-noalpha></small><input class="inp" data-n="' + i + '" maxlength="200" aria-label="' + esc(s('one')) + '"></div></div>';
    }).join('') + '</div><div class="nm-a"><button type="button" class="pill" data-a="ok">' + esc(s('apply')) + '</button><button type="button" class="pill ghost" data-a="no">' + esc(s('cancel')) + '</button></div>' });
    $$('.nm-r', m.body).forEach(function (r, i) { $('small', r).textContent = list[i].was; $('.inp', r).value = list[i].name; });
    $('[data-a=no]', m.body).onclick = function () { m.close(); };
    var ok = $('[data-a=ok]', m.body);
    function count() { ok.disabled = !single && !$$('[data-c]:checked', m.body).length; }
    $$('[data-c]', m.body).forEach(function (c) { c.onchange = function () { count(); $('[data-n="' + c.dataset.c + '"]', m.body).disabled = !c.checked; }; });
    async function go() {
      var go = list.filter(function (x, i) { var c = $('[data-c="' + i + '"]', m.body); x.to = $('[data-n="' + i + '"]', m.body).value.trim(); return (!c || c.checked) && x.to && x.to !== x.was; });
      ok.disabled = true;
      var did = [];
      for (var i = 0; i < go.length; i++) { if (!await put(go[i], go[i].to)) break; did.push(go[i]); }
      m.close(); told();
      if (did.length) J.voiceBar({ text: did.length === 1 ? s('renamed', did[0].to) : s('done', did.length), undoLabel: s('undo'),
        onUndo: async function () { for (var k = 0; k < did.length; k++) await put(did[k], did[k].was); told(); } });
    }
    ok.onclick = go;
    if (single) { var inp = $('.inp', m.body); inp.focus(); inp.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } }; }
  }

  /** One document: by the pencil, or "... deb nomla" (name: what was said). */
  J.renameDoc = function (d, name) {
    var was = d.name || d.title || '';
    open([{ id: d.id, kind: d.kind === 'editor' ? 'editor' : 'doc', was: was, name: name ? G.JAITidyName.named(name, was) : was }], true);
  };
  /** Every name that could be clearer; the person looks, corrects and applies. */
  J.tidyNames = async function () {
    var r = await J.api('/api/documents');
    if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
    var list = G.JAITidyName.plan(r.data.documents || []);
    if (!list.length) { J.toast(s('good')); return; }
    open(list);
  };
  J.voiceUi.names_tidy = function () { J.tidyNames(); return false; };
})(window);
