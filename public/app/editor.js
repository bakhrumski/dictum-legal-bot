/* Hujjat muharriri, D1 (docs/design/hujjat-muharriri.md; egasi 2026-10-30: "Platformaning o'zida Word kabi ochiladi
   va shu joyida o'zgartirishlar kiritiladi"). AI loyiha, yuklangan Word/PDF yoki Hujjatlarimdagi hujjat A4 sahifada ochiladi,
   asboblar paneli bilan tahrirlanadi, o'zi saqlanadi (versiyalar bilan), Word yoki PDF qilib yuklab olinadi.
   Muharrir kodi: /vendor/editor (TipTap, MIT, bir marta yig'ilgan); faqat shu sahifa ochilganda yuklanadi.
   Server: src/editor/ (migratsiya 036). Birgalikda tahrir, izohlar, AI paneli — D2-D5. */
(function (G) {
  'use strict';
  var J = G.JAI, $ = J.$, $$ = J.$$, esc = J.esc;
  var BUNDLE = '/vendor/editor/editor-3.31.4.js?b=6'; // b=2: D2 comment mark, b=3: D3 live co-editing, b=4: U5a Word set 1, b=5: S3 preview, b=6: S4 page view
  var S = {
    uz: { pn: { title: 'Yordamchi', back: 'Panel', ph: 'Hujjat haqida so‘rang', send: 'Yuborish', hint: '1 savol birligi. Matndan joy belgilasangiz, o‘sha joy haqida so‘raladi.',
        acts: 'Amallar', hist: 'Tarix', allVer: 'Barcha versiyalar', saveNow: 'Hozir saqlash', noHist: 'Hali versiya yo‘q.',
        a: { check: ['Tekshirish', 'Bo‘sh joy, raqamlash, summa raqam va so‘zda', 'Bepul'], spell: ['Imloni tuzatish', 'Imlo va ikki alifbo aralashuvi, taklif sifatida', 'Narxi oldin ko‘rsatiladi'],
          legal: ['Xavflarni topish', 'Xavfli va yetishmayotgan bandlar, lex.uz normasi bilan', 'Narxi oldin ko‘rsatiladi'], kb: ['Firma bandlari', 'Tayyor bandni kursor turgan joyga qo‘yish', 'Bepul'] } },
      title: 'Muharrir', docs: 'Muharrirdagi hujjatlar', none: 'Hali hujjat yo‘q. Bo‘sh hujjat oching yoki Word / PDF faylni yuklang.',
      blank: 'Bo‘sh hujjat', open: 'Word / PDF ochish', openHint: 'Word (.docx) formatlash bilan ochiladi; PDF — matn sifatida.',
      inEditor: 'Muharrirda ochish', untitled: 'Nomsiz hujjat', saving: 'Saqlanmoqda…', saved: 'Saqlandi', unsaved: 'Saqlanmadi — qayta urinilmoqda',
      stale: 'Bu hujjat boshqa oynada o‘zgartirilgan. Yo‘qotmaslik uchun saqlash to‘xtatildi.', reload: 'Qayta yuklash',
      conf: 'Maxfiy', confTip: 'Maxfiy hujjat (Tekshiruv bo‘limida o‘zgartiriladi)',
      download: 'Yuklab olish', word: 'Word (.docx)', pdf: 'PDF', pdfFail: 'PDF faylni tayyorlab bo‘lmadi — chop etish oynasi ochildi.', versions: 'Versiyalar', saveVer: 'Versiyani saqlash', verLabel: 'Versiya nomi (ixtiyoriy)',
      restore: 'Tiklash', view: 'Ko‘rish', restoreQ: 'Shu versiya tiklansinmi? Hozirgi matn ham versiya bo‘lib saqlanadi.', restored: 'Versiya tiklandi',
      cm: { title: 'Izohlar', add: 'Izoh qo‘shish', open: 'Ochiq', done: 'Hal qilingan', ph: 'Izoh yozing…', save: 'Saqlash', cancel: 'Bekor', reply: 'Javob', replyPh: 'Javob yozing…',
        resolve: 'Hal qilindi', reopen: 'Qayta ochish', del: 'O‘chirish', edit: 'Tahrirlash', delQ: 'Izoh (javoblari bilan) o‘chirilsinmi?', pick: 'Avval izoh qilinadigan so‘zlarni belgilang.',
        none: 'Izoh yo‘q. Matndan so‘z belgilab, «Izoh qo‘shish»ni bosing.', noneDone: 'Hal qilingan izoh yo‘q.', gone: 'Izohlangan matn o‘chirilgan', word: 'Word', me: 'Siz',
        hint: 'Word faylidagi izohlar shu yerda ochiladi; Word’ga yuklaganda ochiq izohlar Word izohi bo‘lib boradi.' },
      kinds: { auto: 'avto', named: 'nomli', restore: 'tiklashdan oldin' }, noVer: 'Hali versiya yo‘q — birinchisi 10 daqiqada o‘zi saqlanadi.',
      del: 'O‘chirish', delQ: 'Hujjat va uning barcha versiyalari butunlay o‘chiriladi. Davom etasizmi?', back: 'Hujjatlar',
      page: 'Sahifa {n} / {m}', chars: '{n} belgi', loading: 'Muharrir yuklanmoqda…', loadFail: 'Muharrirni yuklab bo‘lmadi. Sahifani yangilang.',
      notes: 'Ochishda saqlanmagan qismlar:', note: { header_footer: 'yuqori / pastki kolontitul', footnotes: 'sahifa osti izohlari', comments: 'Word izohlari',
        tracked_changes: 'Track Changes (qabul qilingan ko‘rinish olindi)', images: 'rasmlar', pdf_layout: 'PDF sahifa ko‘rinishi (matn olindi)', plain_text: 'formatlash (matn olindi)', unreadable_parts: 'faylning ayrim qismlari' },
      notesTail: 'Asl faylingiz o‘zgarmaydi.', ph: 'Hujjat matnini yozing…', table: 'Jadval', undo: 'Bekor qilish', redo: 'Qaytarish',
      color: 'Matn rangi', hl: 'Belgilash', font: 'Shrift', size: 'O‘lcham', bullet: 'Belgili ro‘yxat', ordered: 'Raqamli ro‘yxat', h: 'Sarlavha', para: 'Oddiy matn',
      left: 'Chapga', center: 'Markazga', right: 'O‘ngga', justify: 'Ikki tomonga', created: 'Hujjat yaratildi', busy: 'Ochilmoqda…',
      sub: 'Pastki indeks', sup: 'Yuqori indeks', line: 'Qator oralig‘i', indent: 'Xat boshini oshirish', outdent: 'Xat boshini kamaytirish', clear: 'Formatlashni tozalash',
      pb: 'Sahifa uzilishi (Ctrl+Enter)', pbLabel: 'Sahifa uzilishi', find: 'Topish va almashtirish (Ctrl+F)', words: '{n} so‘z', pages: '{n} sahifa', zoom: 'Masshtab',
      sh: { share: 'Ulashish', people: 'Ishtirokchilar', link: 'Havola yaratish', role: 'Havola beradigan huquq', roles: { owner: 'Egasi', editor: 'Tahrirlaydi', commenter: 'Izoh qoldiradi', viewer: 'Faqat o‘qiydi' },
        made: 'Havola tayyor — nusxalab yuboring. U faqat bir marta ko‘rsatiladi, {d} kun amal qiladi.', copy: 'Nusxalash', copied: 'Nusxalandi', links: 'Faol havolalar', revoke: 'Bekor qilish',
        joined: '{n} kishi qo‘shilgan', until: '{d} gacha', remove: 'Chiqarish', leave: 'Hujjatdan chiqish', leaveQ: 'Bu hujjatdan chiqasizmi? Qayta kirish uchun yangi havola kerak bo‘ladi.',
        lead: 'Platformadagi istalgan foydalanuvchi havola orqali qo‘shiladi. O‘zgarishlar hammaga darhol ko‘rinadi.', none: 'Hali hech kim qo‘shilmagan.',
        invTitle: 'Hujjatga taklif', invText: '{o} sizni «{t}» hujjatiga taklif qildi: {r}.', join: 'Qo‘shilish', open: 'Hujjatni ochish', gone: 'Havola eskirgan yoki bekor qilingan.',
        shared: '{o} ulashgan', live: 'Jonli', offline: 'Jonli aloqa ulanmadi — hujjat faqat shu oynada saqlanadi.', reload: 'Hujjat yangilandi — qayta ochilmoqda',
        removed: 'Sizning bu hujjatga kirishingiz o‘zgardi.', readonly: { commenter: 'Siz bu hujjatga faqat izoh qoldira olasiz.', viewer: 'Siz bu hujjatni faqat o‘qiy olasiz.', editor: 'Jonli aloqa yo‘q — tahrir to‘xtatildi.' }, waiting: 'Hujjat tahrirlovchi ochguncha saqlangan ko‘rinishi ko‘rsatilmoqda.' } },
    ru: { pn: { title: 'Помощник', back: 'Панель', ph: 'Спросите о документе', send: 'Отправить', hint: '1 единица вопроса. Выделите место — вопрос будет о нём.',
        acts: 'Действия', hist: 'История', allVer: 'Все версии', saveNow: 'Сохранить сейчас', noHist: 'Версий пока нет.',
        a: { check: ['Проверить', 'Пробелы, нумерация, сумма цифрами и прописью', 'Бесплатно'], spell: ['Исправить орфографию', 'Орфография и смешение алфавитов, как предложения', 'Цена видна заранее'],
          legal: ['Найти риски', 'Рискованные и недостающие пункты, с нормой lex.uz', 'Цена видна заранее'], kb: ['Пункты фирмы', 'Вставить готовый пункт на место курсора', 'Бесплатно'] } },
      title: 'Редактор', docs: 'Документы в редакторе', none: 'Документов пока нет. Создайте пустой или откройте файл Word / PDF.',
      blank: 'Пустой документ', open: 'Открыть Word / PDF', openHint: 'Word (.docx) открывается с форматированием; PDF — как текст.',
      inEditor: 'Открыть в редакторе', untitled: 'Документ без названия', saving: 'Сохранение…', saved: 'Сохранено', unsaved: 'Не сохранено — повторяем',
      stale: 'Документ изменён в другой вкладке. Сохранение остановлено, чтобы ничего не потерять.', reload: 'Обновить',
      conf: 'Конфиденциально', confTip: 'Конфиденциальный документ (меняется во вкладке «Проверка»)',
      download: 'Скачать', word: 'Word (.docx)', pdf: 'PDF', pdfFail: 'Не удалось подготовить PDF — открыто окно печати.', versions: 'Версии', saveVer: 'Сохранить версию', verLabel: 'Название версии (необязательно)',
      restore: 'Восстановить', view: 'Просмотр', restoreQ: 'Восстановить эту версию? Текущий текст тоже сохранится как версия.', restored: 'Версия восстановлена',
      cm: { title: 'Комментарии', add: 'Добавить комментарий', open: 'Открытые', done: 'Решённые', ph: 'Напишите комментарий…', save: 'Сохранить', cancel: 'Отмена', reply: 'Ответить', replyPh: 'Напишите ответ…',
        resolve: 'Решено', reopen: 'Открыть снова', del: 'Удалить', edit: 'Изменить', delQ: 'Удалить комментарий (с ответами)?', pick: 'Сначала выделите слова для комментария.',
        none: 'Комментариев нет. Выделите слова в тексте и нажмите «Добавить комментарий».', noneDone: 'Решённых комментариев нет.', gone: 'Текст комментария удалён', word: 'Word', me: 'Вы',
        hint: 'Комментарии из файла Word открываются здесь; при скачивании в Word открытые комментарии сохраняются как примечания Word.' },
      kinds: { auto: 'авто', named: 'именная', restore: 'перед восстановлением' }, noVer: 'Версий пока нет — первая сохранится сама через 10 минут.',
      del: 'Удалить', delQ: 'Документ и все его версии будут удалены. Продолжить?', back: 'Документы',
      page: 'Стр. {n} / {m}', chars: '{n} знаков', loading: 'Загрузка редактора…', loadFail: 'Не удалось загрузить редактор. Обновите страницу.',
      notes: 'При открытии не сохранены:', note: { header_footer: 'колонтитулы', footnotes: 'сноски', comments: 'примечания Word', tracked_changes: 'исправления (взят принятый вид)',
        images: 'изображения', pdf_layout: 'вид страниц PDF (взят текст)', plain_text: 'форматирование (взят текст)', unreadable_parts: 'некоторые части файла' },
      notesTail: 'Исходный файл не меняется.', ph: 'Введите текст документа…', table: 'Таблица', undo: 'Отменить', redo: 'Повторить',
      color: 'Цвет текста', hl: 'Выделение', font: 'Шрифт', size: 'Размер', bullet: 'Маркированный список', ordered: 'Нумерованный список', h: 'Заголовок', para: 'Обычный текст',
      left: 'По левому краю', center: 'По центру', right: 'По правому краю', justify: 'По ширине', created: 'Документ создан', busy: 'Открывается…',
      sub: 'Подстрочный', sup: 'Надстрочный', line: 'Междустрочный интервал', indent: 'Увеличить отступ', outdent: 'Уменьшить отступ', clear: 'Очистить форматирование',
      pb: 'Разрыв страницы (Ctrl+Enter)', pbLabel: 'Разрыв страницы', find: 'Найти и заменить (Ctrl+F)', words: '{n} слов', pages: '{n} стр.', zoom: 'Масштаб',
      sh: { share: 'Поделиться', people: 'Участники', link: 'Создать ссылку', role: 'Права по ссылке', roles: { owner: 'Владелец', editor: 'Редактирует', commenter: 'Комментирует', viewer: 'Только читает' },
        made: 'Ссылка готова — скопируйте и отправьте. Она показывается один раз и действует {d} дн.', copy: 'Копировать', copied: 'Скопировано', links: 'Активные ссылки', revoke: 'Отозвать',
        joined: 'Присоединились: {n}', until: 'до {d}', remove: 'Убрать', leave: 'Выйти из документа', leaveQ: 'Выйти из этого документа? Чтобы вернуться, нужна новая ссылка.',
        lead: 'Любой пользователь платформы присоединяется по ссылке. Изменения видны всем сразу.', none: 'Пока никто не присоединился.',
        invTitle: 'Приглашение в документ', invText: '{o} приглашает вас в документ «{t}»: {r}.', join: 'Присоединиться', open: 'Открыть документ', gone: 'Ссылка устарела или отозвана.',
        shared: 'от {o}', live: 'Онлайн', offline: 'Онлайн-связь не установлена — документ сохраняется только в этой вкладке.', reload: 'Документ обновлён — открываем заново',
        removed: 'Ваш доступ к документу изменился.', readonly: { commenter: 'Вы можете только комментировать этот документ.', viewer: 'Вы можете только читать этот документ.', editor: 'Нет онлайн-связи — редактирование остановлено.' }, waiting: 'Пока редактор не откроет документ, показан сохранённый вид.' } }
  };
  function s(k, v) { var d = S[J.lang] || S.uz, x = d[k] !== undefined ? d[k] : S.uz[k]; if (typeof x === 'string' && v) Object.keys(v).forEach(function (n) { x = x.replace('{' + n + '}', v[n]); }); return x; }

  var kitP = null;
  function loadKit() {
    if (G.JAIEditorKit) return Promise.resolve(G.JAIEditorKit);
    if (kitP) return kitP;
    kitP = new Promise(function (ok, no) {
      var sc = document.createElement('script'); sc.src = BUNDLE; sc.async = true;
      sc.onload = function () { G.JAIEditorKit ? ok(G.JAIEditorKit) : no(new Error('kit')); };
      sc.onerror = function () { kitP = null; no(new Error('load')); };
      document.head.appendChild(sc);
    });
    return kitP;
  }

  /* ---------- kirish nuqtalari: AI loyiha, Hujjatlarim, fayl ---------- */
  J.openInEditor = async function (title, html) {
    var r = await J.api('/api/editor/docs', { method: 'POST', body: { title: title || s('untitled'), html: html || '', source: 'draft' } });
    if (!r.ok) { J.toast(J.errMsg(r.data), 5000); return; }
    J.go('#/muharrir/' + r.data.id);
  };
  J.openLibraryInEditor = async function (doc) {
    var r = await J.api('/api/editor/docs', { method: 'POST', body: { libraryId: doc.id, title: doc.name || '' } });
    if (!r.ok) { J.toast(J.errMsg(r.data), 5000); return; }
    J.go('#/muharrir/' + r.data.id);
  };
  /** A Word / PDF / .txt file straight into the editor (F1: the home page's "Hujjat" door, Hujjatlar).
      { ok, id } and the editor opens, or { ok: false, error: 'scanned' | 'type' | 'corrupt' | ..., message }. */
  J.editorImportFile = async function (file) {
    var fd = new FormData(); fd.append('file', file);
    var r = await J.api('/api/editor/import', { method: 'POST', body: fd });
    if (!r.ok) return { ok: false, error: (r.data && r.data.error) || 'failed', message: J.errMsg(r.data) };
    J.go('#/muharrir/' + r.data.id);
    return { ok: true, id: r.data.id };
  };
  J.editorUploadButton = function () { return '<button class="pill sm" type="button" data-a="ed-open">' + J.icon('up') + esc(s('open')) + '</button><input type="file" data-f="ed-file" accept=".docx,.pdf,.txt" hidden>'; };
  J.wireEditorUpload = function (root) {
    var b = $('[data-a=ed-open]', root), f = $('[data-f=ed-file]', root);
    if (!b || !f) return;
    b.onclick = function () { f.click(); };
    f.onchange = async function () {
      var file = f.files && f.files[0]; f.value = '';
      if (!file) return;
      b.disabled = true; var old = b.innerHTML; b.innerHTML = '<span class="spin"></span>' + esc(s('busy'));
      var r = await J.editorImportFile(file);
      b.disabled = false; b.innerHTML = old;
      if (!r.ok) J.toast(r.message, 7000);
    };
  };

  /** The editor documents block on Hujjatlarim (library.js calls it). */
  J.editorDocsBlock = function (host) {
    host.innerHTML = '<div class="ed-block"><div class="ed-bh"><h3>' + esc(s('docs')) + '</h3><div class="ed-bb"><button class="pill sm ghost" type="button" data-a="ed-blank">' + J.icon('plus') + esc(s('blank')) + '</button>' + J.editorUploadButton() + '</div></div>' +
      '<p class="muted ed-hint">' + esc(s('openHint')) + '</p><div class="ed-list"><div class="skel"></div></div></div>';
    J.wireEditorUpload(host);
    $('[data-a=ed-blank]', host).onclick = function () { J.openInEditor(s('untitled'), ''); };
    J.api('/api/editor/docs').then(function (r) {
      var box = $('.ed-list', host);
      if (!box) return; // the Hujjatlarim pane shows another tab by now
      if (!r.ok) { box.innerHTML = r.status === 503 ? '' : '<div class="empty-state">' + esc(J.errMsg(r.data)) + '</div>'; return; }
      var list = r.data.documents || [];
      box.innerHTML = list.length ? list.slice(0, 50).map(function (d) {
        return '<a class="mt-item ed-it" href="#/muharrir/' + esc(d.id) + '"><span>' + J.icon('pen') + '</span><span style="flex:1;min-width:0"><b class="ed-n" data-noalpha style="display:block;overflow-wrap:anywhere"></b><small class="muted">' +
          esc(s('chars', { n: J.fmtNum(d.chars) }) + ' · ' + J.fmtDate(d.updated_at) + (d.role && d.role !== 'owner' ? ' · ' + s('sh').shared.replace('{o}', d.owner_name || '—') + ' · ' + (s('sh').roles[d.role] || d.role) : '')) + '</small></span></a>';
      }).join('') : '<div class="empty-state" style="padding:14px 4px;text-align:left">' + esc(s('none')) + '</div>';
      list.slice(0, 50).forEach(function (d) { var el = $('a[href="#/muharrir/' + d.id + '"] .ed-n', box); if (el) el.textContent = d.title; });
    });
  };

  /** U5a: a card points at words - they get the light blue spot (a decoration, never saved) and come into view.
      On a phone the side panel covers the sheet, so it steps aside (hide). */
  J.editorSpot = function (ed, range, side) {
    if (!range) return false;
    var narrow = !!(G.matchMedia && G.matchMedia('(max-width: 1099px)').matches), docked = !!(side && side.closest && side.closest('.ed-dock'));
    // F1b: in the dock a phone's panel is a bottom sheet - it stays, and the words come to the top, above it
    if (side && narrow && !docked) side.hidden = true;
    if (ed.jaiSpot) ed.jaiSpot(range); else ed.chain().focus().setTextSelection(range).run();
    var dom = ed.view.domAtPos(range.from), el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: narrow && docked ? 'start' : 'center', behavior: 'smooth' });
    return true;
  };

  /* ---------- muharrir sahifasi ---------- */
  var FONTS = ['Arial', 'Times New Roman', 'Calibri', 'Golos Text'];
  var SIZES = ['10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '20pt', '24pt'];
  var PAGE_PX = 1123; // A4 at 96 dpi
  var ZOOMS = [75, 90, 100, 110, 125, 150];
  var LINES = ['1', '1.15', '1.5', '2'];

  /* the editor opens a document again (a live session ended, a version came back) at the place the reader was
     (the owner, 2026-12-24: nothing should jump away from what you were looking at) */
  var keepAt = null;
  function reopenAt(id) { var sc = $('.ed-scroll'); keepAt = { id: id, top: sc ? sc.scrollTop : 0, at: Date.now() }; J.viewEditor(id); }

  J.viewEditor = async function (id) {
    function reopen() { reopenAt(id); }
    J.setTitle(s('title'));
    var v = J.mount('<div class="ed-wrap"><div class="ed-top"><a class="ed-back" href="#/hujjatlarim?muharrir">' + J.icon('back') + '<span>' + esc(s('back')) + '</span></a>' +
      '<input class="ed-title" maxlength="200" aria-label="' + esc(s('title')) + '"><span class="ed-st muted"></span><span class="ed-conf" hidden>' + J.icon('lock') + '<span></span></span><span class="ed-ppl"></span><span class="ed-sp"></span>' +
      '<button class="pill sm ghost" type="button" data-a="share">' + J.icon('team') + '<span class="ed-shn">' + esc(s('sh').share) + '</span></button>' +
      // F1b: the panels' own buttons moved into the right panel's tab strip; this one brings the panel back when it is closed
      '<button class="pill sm ghost" type="button" data-a="dock" aria-pressed="false">' + J.icon('check') + '<span class="ed-dockn">' + esc(J.editorCheckLabel ? J.editorCheckLabel() : s('cm').title) + '</span></button>' +
      '<button class="pill sm ghost" type="button" data-a="ver">' + esc(s('versions')) + '</button>' +
      '<div class="ed-dl"><button class="pill sm" type="button" data-a="dl">' + J.icon('up') + esc(s('download')) + '</button><div class="ed-menu" hidden><button type="button" data-a="docx">' + J.icon('word') + esc(s('word')) + '</button><button type="button" data-a="pdf">' + J.icon('doc') + esc(s('pdf')) + '</button><button type="button" data-a="del" class="ed-del">' + J.icon('trash') + esc(s('del')) + '</button></div></div></div>' +
      '<div class="ed-bar" role="toolbar"></div><div class="ed-banner" hidden></div>' +
      '<div class="ed-main"><div class="ed-scroll"><div class="ed-paper"><div class="ed-loading muted">' + esc(s('loading')) + '</div></div></div><aside class="ed-side" hidden></aside></div><div class="ed-foot muted"><span class="ed-pg"></span><span class="ed-wc"></span><span class="ed-cc"></span><span class="ed-np"></span><select class="ed-zoom" aria-label="' + esc(s('zoom')) + '">' +
      ZOOMS.map(function (z) { return '<option value="' + z + '">' + z + '%</option>'; }).join('') + '</select></div></div>');
    document.body.classList.add('ed-on');
    var r = await J.api('/api/editor/docs/' + encodeURIComponent(id));
    if (!r.ok) { $('.ed-paper', v).innerHTML = '<div class="empty-state">' + esc(r.status === 404 ? J.t('err.notFound') || 'Topilmadi' : J.errMsg(r.data)) + '</div>'; return; }
    var doc = r.data, rev = doc.revision, dirty = false, saving = false, stopped = false, timer = null, titleDirty = false;
    var titleIn = $('.ed-title', v); titleIn.value = doc.title;
    J.setTitle(doc.title);
    if (doc.importNotes && doc.importNotes.length) {
      var bn = $('.ed-banner', v); bn.hidden = false;
      bn.textContent = s('notes') + ' ' + doc.importNotes.map(function (k) { return (s('note') || {})[k] || k; }).join(', ') + '. ' + s('notesTail');
    }
    var kit;
    try { kit = await loadKit(); } catch (e) { $('.ed-paper', v).innerHTML = '<div class="empty-state">' + esc(s('loadFail')) + '</div>'; return; }
    if (!document.body.contains(v)) return;
    var paper = $('.ed-paper', v); paper.innerHTML = '';
    var SH = s('sh'), role = doc.role || 'owner', canWrite = role === 'owner' || role === 'editor', canComment = canWrite || role === 'commenter';
    /* D3: the live session (src/editor/live.js) - waits for the server's init and the first sync, else one-person mode */
    var live = null, init = null, staticView = false;
    if (kit.LiveDoc && G.WebSocket) {
      init = await new Promise(function (done) {
        var got = null, synced = false, t = setTimeout(function () { done(null); }, 7000);
        live = new kit.LiveDoc((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/editor/live?doc=' + encodeURIComponent(id), {
          onControl: function (m) {
            if (m.type === 'init') got = m;
            if (m.type === 'synced') synced = true;
            if (got && synced && t) { clearTimeout(t); t = null; done(got); return; }
            if (!t) onControl(m);
          },
          onStatus: function (k) { var pl = $('.ed-ppl', v); if (pl) pl.classList.toggle('off', k !== 'open'); }
        });
      });
      if (!init) { live.destroy(); live = null; }
    }
    if (!document.body.contains(v)) { if (live) live.destroy(); return; }
    if (!live && doc.role !== 'owner' && doc.role) { /* a member never edits outside the live session: two copies would part */ canWrite = false; }
    /* F2c: "Maxfiy hujjat" - the owner's switch (PUT .../confidential); the panels that send text to AI read it here
       and are told when it changes (in this tab, or by the owner in another - the live session says so) */
    var confTag = $('.ed-conf', v);
    var CONF = { on: doc.confidential === true, owner: role === 'owner', subs: [],
      apply: function (on) { CONF.on = !!on; confTag.hidden = !CONF.on; CONF.subs.forEach(function (fn) { try { fn(); } catch (e) { /* a panel that is gone */ } }); },
      set: async function (on) {
        var r = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/confidential', { method: 'PUT', body: { on: !!on } });
        if (!r.ok) { J.toast(J.errMsg(r.data)); return false; }
        CONF.apply(r.data.confidential); return true;
      } };
    $('span', confTag).textContent = s('conf'); confTag.title = s('confTip'); confTag.hidden = !CONF.on;
    /* audit item 8: the document's own "hide from AI" words, kept with it on the server (src/editor/hide-list.js),
       so a co-author and another device send the same list; a commenter and up adds, the owner also takes off */
    var HIDE = { list: Array.isArray(doc.hide) ? doc.hide.slice(0, 20) : [], owner: role === 'owner', subs: [],
      apply: function (list) { HIDE.list = Array.isArray(list) ? list.slice(0, 20) : []; HIDE.subs.forEach(function (fn) { try { fn(); } catch (e) { /* a panel that is gone */ } }); },
      change: async function (op) {
        var r = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/hide', { method: 'POST', body: op });
        if (!r.ok) { J.toast(J.errMsg(r.data)); return false; }
        HIDE.apply(r.data.hide); return true;
      } };
    // the words this browser kept before the list moved to the server: added to the document's list once, then this browser's copy goes
    (function () {
      var k = 'jai-ed-hide-' + id, old = [];
      try { old = JSON.parse(G.localStorage.getItem(k) || '[]'); } catch (e) { old = []; }
      old = Array.isArray(old) ? old.filter(function (w) { return typeof w === 'string'; }).slice(0, 20) : [];
      if (!old.length || !(role === 'owner' || role === 'editor' || role === 'commenter')) return;
      J.api('/api/editor/docs/' + encodeURIComponent(id) + '/hide', { method: 'POST', body: { add: old } }).then(function (r) {
        if (!r.ok) return;
        HIDE.apply(r.data.hide);
        try { G.localStorage.removeItem(k); } catch (e) { /* private mode */ }
      });
    })();
    var me = (J.S.user && (J.S.user.adminId || J.S.user.id)) || 0;
    var COLORS = ['#3D6BF2', '#1F9D63', '#C98A12', '#D9434A', '#7C4DDB', '#0E8F9C', '#C2410C'];
    var user = { name: (J.S.user && J.S.user.fullName) || 'JuristAI', color: COLORS[me % COLORS.length] };
    // a reader who opens a document no editor has opened live yet sees its saved text until one does
    if (live && !init.seeded && !init.seed && !canWrite) { staticView = true; live.destroy(); live = null; }
    var ready = false, st = $('.ed-st', v);
    var ed = new kit.Editor({ element: paper,
      extensions: kit.extensions({ placeholder: s('ph'), live: live ? { doc: live.doc, awareness: live.awareness, user: user } : null }),
      content: live ? undefined : (doc.html || '<p></p>'),
      editable: canWrite,
      editorProps: { attributes: { class: 'ed-doc', spellcheck: 'false', 'data-noalpha': '' } },
      onUpdate: function (o) {
        if (!ready) return;
        // a change that came from another person (y-sync) is theirs to save, not this page's
        var remote = o && o.transaction && o.transaction.getMeta('y-sync$');
        if (canWrite && !(remote && remote.isChangeOrigin)) { dirty = true; status('saving'); schedule(); }
        counts();
      },
      onSelectionUpdate: function () { if (!ready) return; syncBar(); if (CM) CM.follow(); clearSpot(); } });
    /* U5a: the place an AI / check card points to - light blue until the person clicks or types elsewhere (J.editorSpot) */
    var spotOn = false;
    function clearSpot() { if (spotOn) { spotOn = false; ed.commands.setSpot(null); } }
    ed.on('update', function () { if (spotOn && ed.isFocused) clearSpot(); });
    ed.jaiSpot = function (r) { spotOn = !!r; ed.commands.setSpot(r || null); };
    var CM = null, FIND = null;
    function seedIfEmpty() { if (live && canWrite && live.doc.getXmlFragment('default').length === 0) ed.commands.setContent(doc.html || '<p></p>'); }
    if (live) live.awareness.setLocalStateField('user', user);
    function onControl(m) {
      if (m.type === 'comments' && CM) CM.reload();
      else if (m.type === 'seed') seedIfEmpty();
      else if (m.type === 'title' && document.activeElement !== titleIn) titleIn.value = m.title;
      else if (m.type === 'confidential') CONF.apply(m.on === true);
      else if (m.type === 'hide') HIDE.apply(m.words);
      else if (m.type === 'closed') { J.toast(m.code === 4003 ? SH.removed : SH.reload, 4000); reopen(); }
    }
    if (staticView) {
      var bw = $('.ed-banner', v); bw.hidden = false; bw.textContent = SH.waiting;
      // when an editor opens it, this view opens live (src/editor/live.js 'seeded')
      var wait = new kit.LiveDoc((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/editor/live?doc=' + encodeURIComponent(id), {
        onControl: function (m) { if (m.type === 'seeded') { wait.destroy(); reopen(); } } });
      G.addEventListener('hashchange', function offw() { G.removeEventListener('hashchange', offw); wait.destroy(); });
    }
    if (!live && !staticView && kit.LiveDoc && G.WebSocket) { var bo = $('.ed-banner', v); bo.hidden = false; bo.textContent = SH.offline; }
    if (!canWrite) {
      titleIn.readOnly = true;
      var br = $('.ed-banner', v); br.hidden = false;
      br.textContent = (br.textContent ? br.textContent + ' ' : '') + (SH.readonly[role] || SH.readonly.viewer);
    }
    /* who else is here (awareness), as initials in the top bar */
    function people() {
      var pl = $('.ed-ppl', v); if (!pl || !live) return;
      var seen = {}, out = [];
      live.awareness.getStates().forEach(function (st, cid) { if (cid === live.doc.clientID || !st.user) return; var k = st.user.name + st.user.color; if (seen[k]) return; seen[k] = 1; out.push(st.user); });
      pl.innerHTML = out.slice(0, 6).map(function (u) { return '<span class="ed-pp" style="border-color:' + esc(u.color) + '" title="' + esc(u.name) + '">' + esc(J.initials(u.name)) + '</span>'; }).join('') + (out.length > 6 ? '<span class="ed-pp">+' + (out.length - 6) + '</span>' : '');
    }
    if (live) { live.awareness.on('change', people); people(); }
    function status(k) { st.textContent = k ? s(k) : ''; st.dataset.k = k || ''; }
    status('saved');

    /* saqlash: 1,5 soniya jimlikdan keyin; eskirgan revision — to'xtaydi va aytadi */
    // one-person: 1.5 s after typing stops; live: the text is saved by the server, this is the snapshot (3 s)
    function schedule() { clearTimeout(timer); timer = setTimeout(save, live ? 3000 : 1500); }
    /* one save at a time; a second call while one is under way gets that same save (audit #20) */
    var saveP = null;
    function save() {
      if (saveP) return saveP;
      if (stopped || (!dirty && !titleDirty)) return Promise.resolve();
      saveP = saveOnce().then(function () { saveP = null; }, function () { saveP = null; saving = false; });
      return saveP;
    }
    async function saveOnce() {
      saving = true;
      var body = live ? { live: true } : { revision: rev };
      if (dirty) body.html = ed.getHTML();
      if (titleDirty) body.title = titleIn.value;
      dirty = false; titleDirty = false;
      var x = await J.api('/api/editor/docs/' + encodeURIComponent(id), { method: 'PUT', body: body });
      saving = false;
      if (x.ok) { rev = x.data.revision; status(dirty || titleDirty ? 'saving' : 'saved'); if (dirty || titleDirty) schedule(); return; }
      if (x.status === 409) {
        stopped = true; status('');
        if (live) { J.toast(J.errMsg(x.data), 5000); reopen(); return; }
        var bn2 = $('.ed-banner', v); bn2.hidden = false;
        bn2.innerHTML = esc(s('stale')) + ' <button type="button" class="pill sm ghost" data-a="reload">' + esc(s('reload')) + '</button>';
        $('[data-a=reload]', bn2).onclick = function () { reopen(); };
        return;
      }
      if (body.html != null) dirty = true;
      if (body.title != null) titleDirty = true;
      status('unsaved'); clearTimeout(timer); timer = setTimeout(save, 5000);
    }
    titleIn.oninput = function () { if (!canWrite) return; titleDirty = true; status('saving'); schedule(); };
    titleIn.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); ed.commands.focus('start'); } };
    /* before a check or an export: the text the server keeps is the text on screen. A save already under way
       (autosave) is waited for, then what was typed meanwhile is saved too (audit #20: a check started during
       an autosave used to run on the text before it). */
    async function flush() {
      clearTimeout(timer);
      if (saveP) await saveP;
      clearTimeout(timer);
      await save();
    }
    var beforeUnload = function (e) { if (dirty || titleDirty || saving) { e.preventDefault(); e.returnValue = ''; } };
    G.addEventListener('beforeunload', beforeUnload);
    G.addEventListener('hashchange', function off() {
      G.removeEventListener('hashchange', off); G.removeEventListener('beforeunload', beforeUnload);
      document.body.classList.remove('ed-on');
      if (dirty || titleDirty) save(); // the last edits are sent even when leaving
      if (pager) pager.stop();
      setTimeout(function () { try { ed.destroy(); } catch (e) { /* allaqachon */ } if (live) live.destroy(); }, 2000);
    });

    /* asboblar paneli */
    var bar = $('.ed-bar', v);
    function btn(a, icon, label) { return '<button type="button" class="ed-b" data-c="' + a + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + icon + '</button>'; }
    bar.innerHTML =
      '<select class="ed-sel" data-c="block" aria-label="' + esc(s('h')) + '"><option value="p">' + esc(s('para')) + '</option><option value="1">' + esc(s('h')) + ' 1</option><option value="2">' + esc(s('h')) + ' 2</option><option value="3">' + esc(s('h')) + ' 3</option></select>' +
      '<select class="ed-sel" data-c="font" aria-label="' + esc(s('font')) + '"><option value="">' + esc(s('font')) + '</option>' + FONTS.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join('') + '</select>' +
      '<select class="ed-sel sm" data-c="size" aria-label="' + esc(s('size')) + '"><option value="">' + esc(s('size')) + '</option>' + SIZES.map(function (z) { return '<option value="' + z + '">' + parseInt(z, 10) + '</option>'; }).join('') + '</select><span class="ed-sep"></span>' +
      btn('bold', '<b>B</b>', 'Bold') + btn('italic', '<i>I</i>', 'Italic') + btn('underline', '<u>U</u>', 'Underline') + btn('strike', '<s>S</s>', 'Strike') +
      btn('sub', '<span>x<sub>2</sub></span>', s('sub')) + btn('sup', '<span>x<sup>2</sup></span>', s('sup')) +
      '<label class="ed-b ed-col" title="' + esc(s('color')) + '"><span style="text-decoration:underline">A</span><input type="color" data-c="color" value="#c00000" aria-label="' + esc(s('color')) + '"></label>' +
      '<label class="ed-b ed-col" title="' + esc(s('hl')) + '"><span class="ed-hl">ab</span><input type="color" data-c="hl" value="#fff59d" aria-label="' + esc(s('hl')) + '"></label><span class="ed-sep"></span>' +
      btn('left', '<span class="ed-al l"></span>', s('left')) + btn('center', '<span class="ed-al c"></span>', s('center')) + btn('right', '<span class="ed-al r"></span>', s('right')) + btn('justify', '<span class="ed-al j"></span>', s('justify')) +
      // U5a: line spacing and indent of the paragraphs the selection touches
      '<select class="ed-sel sm" data-c="line" title="' + esc(s('line')) + '" aria-label="' + esc(s('line')) + '"><option value="">↕</option>' + LINES.map(function (l) { return '<option value="' + l + '">' + l + '</option>'; }).join('') + '</select>' +
      btn('outdent', '⇤', s('outdent')) + btn('indent', '⇥', s('indent')) + '<span class="ed-sep"></span>' +
      btn('bullet', '•≡', s('bullet')) + btn('ordered', '1≡', s('ordered')) + btn('table', '▦', s('table')) + btn('pagebreak', '⤓', s('pb')) + '<span class="ed-sep"></span>' +
      btn('clear', '<span>T<sub>×</sub></span>', s('clear')) + btn('undo', '↶', s('undo')) + btn('redo', '↷', s('redo')) + '<span class="ed-sep"></span>' + btn('comment', '💬', s('cm').add) +
      btn('find', J.icon('search'), s('find'));
    var C = function () { return ed.chain().focus(); };
    var ACT = {
      bold: function () { C().toggleBold().run(); }, italic: function () { C().toggleItalic().run(); }, underline: function () { C().toggleUnderline().run(); }, strike: function () { C().toggleStrike().run(); },
      left: function () { C().setTextAlign('left').run(); }, center: function () { C().setTextAlign('center').run(); }, right: function () { C().setTextAlign('right').run(); }, justify: function () { C().setTextAlign('justify').run(); },
      bullet: function () { C().toggleBulletList().run(); }, ordered: function () { C().toggleOrderedList().run(); },
      table: function () { C().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run(); },
      sub: function () { C().toggleSubscript().run(); }, sup: function () { C().toggleSuperscript().run(); },
      indent: function () { C().indent().run(); }, outdent: function () { C().outdent().run(); },
      pagebreak: function () { C().setPageBreak().run(); },
      // marks, headings / lists back to plain paragraphs, spacing and indent
      // (never the comment anchors or links: those are not formatting)
      clear: function () {
        var c = C(); ['bold', 'italic', 'underline', 'strike', 'subscript', 'superscript', 'highlight', 'textStyle'].forEach(function (m) { c = c.unsetMark(m); });
        c.clearNodes().unsetParagraphFormat().unsetTextAlign().run();
      },
      find: function () { if (FIND) FIND.open(false); },
      undo: function () { C().undo().run(); }, redo: function () { C().redo().run(); },
      comment: function () { CM.compose(); }
    };
    $$('[data-c]', bar).forEach(function (b) {
      if (b.tagName === 'BUTTON') { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.onclick = function () { ACT[b.dataset.c](); syncBar(); }; }
    });
    $('[data-c=block]', bar).onchange = function () { var x = this.value; if (x === 'p') C().setParagraph().run(); else C().toggleHeading({ level: +x }).run(); };
    $('[data-c=font]', bar).onchange = function () { this.value ? C().setFontFamily(this.value).run() : C().unsetFontFamily().run(); };
    $('[data-c=size]', bar).onchange = function () { this.value ? C().setFontSize(this.value).run() : C().unsetFontSize().run(); };
    $('[data-c=color]', bar).oninput = function () { C().setColor(this.value).run(); };
    $('[data-c=hl]', bar).oninput = function () { C().toggleHighlight({ color: this.value }).run(); };
    $('[data-c=line]', bar).onchange = function () { C().setLineHeight(this.value || null).run(); };
    function syncBar() {
      ['bold', 'italic', 'underline', 'strike', 'subscript', 'superscript', 'bulletList', 'orderedList'].forEach(function (m) {
        var b = $('[data-c="' + ({ bulletList: 'bullet', orderedList: 'ordered', subscript: 'sub', superscript: 'sup' }[m] || m) + '"]', bar); if (b) b.classList.toggle('on', ed.isActive(m));
      });
      ['left', 'center', 'right', 'justify'].forEach(function (a) { var b = $('[data-c=' + a + ']', bar); if (b) b.classList.toggle('on', ed.isActive({ textAlign: a })); });
      var bl = $('[data-c=block]', bar); bl.value = ed.isActive('heading', { level: 1 }) ? '1' : ed.isActive('heading', { level: 2 }) ? '2' : ed.isActive('heading', { level: 3 }) ? '3' : 'p';
      var ts = ed.getAttributes('textStyle') || {};
      $('[data-c=font]', bar).value = FONTS.indexOf(String(ts.fontFamily || '').replace(/["']/g, '')) > -1 ? String(ts.fontFamily).replace(/["']/g, '') : '';
      $('[data-c=size]', bar).value = SIZES.indexOf(ts.fontSize) > -1 ? ts.fontSize : '';
      var pa = ed.getAttributes(ed.isActive('heading') ? 'heading' : 'paragraph') || {};
      $('[data-c=line]', bar).value = LINES.indexOf(pa.lineHeight) > -1 ? pa.lineHeight : '';
    }

    /* sahifa va belgi soni (A4 balandligi bo'yicha, taxminan — Word'da sahifa chegaralari biroz farq qilishi mumkin) */
    var scroller = $('.ed-scroll', v);
    /* S4: separate A4 sheets with their margins, as in Word (editor-pages.js); narrow screens keep one long sheet */
    var pager = null;
    /* U5a: masshtab (shu brauzerda eslab qolinadi); sahifa soni sahifa uzilishlarini ham hisobga oladi */
    var zoom = 100; try { zoom = +localStorage.getItem('jai-ed-zoom') || 100; } catch (e) { /* bo'lmasa 100 */ }
    if (ZOOMS.indexOf(zoom) < 0) zoom = 100;
    var zs = $('.ed-zoom', v); zs.value = String(zoom);
    function applyZoom() { paper.style.zoom = zoom === 100 ? '' : String(zoom / 100); counts(); if (pager) pager.refresh(); }
    if (G.JEDPAGES) pager = G.JEDPAGES.attach(ed, paper, { scroller: scroller, zoom: function () { return zoom; }, onPages: function () { counts(); } });
    zs.onchange = function () { zoom = +zs.value; try { localStorage.setItem('jai-ed-zoom', String(zoom)); } catch (e) { /* bo'lmasa ham */ } applyZoom(); };
    function pageMap() {
      // the sheet measured on screen and scaled back to 100 %, cut at each page break: every piece starts a new page
      var z = zoom / 100, pr = paper.getBoundingClientRect(), top = 0, out = [];
      $$('hr[data-page-break]', paper).forEach(function (hr) { var y = (hr.getBoundingClientRect().bottom - pr.top) / z; out.push(y - top); top = y; });
      out.push(Math.max(1, pr.height / z - top));
      return { pieces: out.map(function (h) { return Math.max(1, Math.ceil(h / PAGE_PX)); }), z: z };
    }
    function counts() {
      var m, n, pg = pager && pager.pages(), z = zoom / 100;
      if (pg) { m = pg; n = pager.pageAt(scroller.scrollTop / z + scroller.clientHeight / 3 / z); } // the sheets as drawn
      else {
        var pm = pageMap(); m = pm.pieces.reduce(function (a, b) { return a + b; }, 0);
        n = Math.min(m, Math.max(1, Math.floor((scroller.scrollTop / pm.z + scroller.clientHeight / 3 / pm.z) / PAGE_PX) + 1));
      }
      $('.ed-pg', v).textContent = s('page', { n: n, m: m });
      var st0 = ed.storage.characterCount;
      $('.ed-cc', v).textContent = s('chars', { n: J.fmtNum(st0 ? st0.characters() : ed.getText().length) });
      $('.ed-wc', v).textContent = s('words', { n: J.fmtNum(st0 && st0.words ? st0.words() : (ed.getText().match(/\S+/g) || []).length) });
    }
    scroller.addEventListener('scroll', counts, { passive: true });
    applyZoom(); syncBar();

    /* yuklab olish, versiyalar, o'chirish */
    var menu = $('.ed-menu', v);
    $('[data-a=dl]', v).onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; };
    document.addEventListener('click', function () { menu.hidden = true; });
    $('[data-a=docx]', v).onclick = async function () { await flush(); location.href = '/api/editor/docs/' + encodeURIComponent(id) + '/export.docx'; };
    // M2: a real PDF file from the server; if it cannot be made, the print dialog as before
    $('[data-a=pdf]', v).onclick = async function () {
      await flush();
      try {
        var r = await fetch('/api/editor/docs/' + encodeURIComponent(id) + '/export.pdf', { credentials: 'same-origin' });
        if (!r.ok) throw new Error('pdf ' + r.status);
        var url = URL.createObjectURL(await r.blob());
        var a = document.createElement('a');
        a.href = url; a.download = ((titleIn.value || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'hujjat') + '.pdf';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      } catch (e) {
        J.toast(s('pdfFail'), 6000);
        document.title = titleIn.value || 'Hujjat'; G.print();
      }
    };
    $('[data-a=del]', v).onclick = async function () {
      if (!(await J.confirm(s('delQ'), s('del')))) return;
      stopped = true; dirty = false; titleDirty = false;
      var x = await J.api('/api/editor/docs/' + encodeURIComponent(id), { method: 'DELETE' });
      if (!x.ok) { J.toast(J.errMsg(x.data)); return; }
      J.go('#/hujjatlarim?muharrir');
    };
    /* restore one saved version (the modal and the panel's "Tarix" both use it); the present text is kept as a version first (server) */
    async function restoreVer(n, done) {
      if (!(await J.confirm(s('restoreQ'), s('restore')))) return false;
      await flush();
      var x3 = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/versions/' + encodeURIComponent(n) + '/restore', { method: 'POST' });
      if (!x3.ok) { J.toast(J.errMsg(x3.data)); return false; }
      if (done) done();
      if (live) { reopen(); return true; } // everyone live reopens from the restored text
      rev = x3.data.revision; ed.commands.setContent(x3.data.html || '<p></p>', { emitUpdate: false }); dirty = false; status('saved'); counts(); if (pager) pager.refresh();
      J.toast(s('restored'));
      return true;
    }
    $('[data-a=ver]', v).onclick = async function () {
      await flush();
      var m = J.modal({ html: '<h2>' + esc(s('versions')) + '</h2>' + (canWrite ? '<div class="ed-vn"><input class="inp" maxlength="120" data-f="vl" placeholder="' + esc(s('verLabel')) + '"><button class="pill sm" type="button" data-a="vs">' + esc(s('saveVer')) + '</button></div>' : '') + '<div class="ed-vl"><div class="skel"></div></div>' });
      async function load() {
        var x = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/versions');
        var list = x.ok ? x.data.versions || [] : [];
        $('.ed-vl', m.body).innerHTML = list.length ? list.map(function (o) {
          return '<div class="mt-item"><span style="flex:1;min-width:0"><b>#' + o.number + '</b> <span class="ed-vlab"></span><small class="muted" style="display:block">' + esc(((s('kinds') || {})[o.kind] || o.kind) + ' · ' + J.fmtDate(o.created_at) + ' ' + new Date(o.created_at).toTimeString().slice(0, 5) + ' · ' + s('chars', { n: J.fmtNum(o.chars) })) + '</small></span>' +
            '<button class="pill sm ghost" type="button" data-pv="' + o.number + '">' + esc(s('view')) + '</button>' + (canWrite ? '<button class="pill sm ghost" type="button" data-rs="' + o.number + '">' + esc(s('restore')) + '</button>' : '') + '</div>';
        }).join('') : '<p class="muted">' + esc(s('noVer')) + '</p>';
        list.forEach(function (o, i) { var el = $$('.ed-vlab', m.body)[i]; if (el) el.textContent = o.label || ''; });
        $$('[data-pv]', m.body).forEach(function (b) {
          b.onclick = async function () {
            var x2 = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/versions/' + b.dataset.pv);
            if (!x2.ok) return;
            var pm = J.modal({ html: '<h2>#' + esc(b.dataset.pv) + '</h2><div class="ed-paper ed-preview"><div class="ed-doc"></div></div>' });
            $('.ed-doc', pm.body).innerHTML = J.cleanHtml ? J.cleanHtml(x2.data.html) : '';
          };
        });
        $$('[data-rs]', m.body).forEach(function (b) {
          b.onclick = function () { restoreVer(b.dataset.rs, function () { m.close(); }); };
        });
      }
      if ($('[data-a=vs]', m.body)) $('[data-a=vs]', m.body).onclick = async function () {
        var x = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/versions', { method: 'POST', body: { label: $('[data-f=vl]', m.body).value } });
        if (!x.ok) { J.toast(J.errMsg(x.data)); return; }
        $('[data-f=vl]', m.body).value = ''; load();
      };
      load();
    };
    // the first editor of a new live session fills it from the saved text (after the toolbar exists: syncBar runs on it)
    ready = true;
    if (live && init.seed) seedIfEmpty();
    if (keepAt && keepAt.id === id && Date.now() - keepAt.at < 30000) {
      var back = keepAt.top; keepAt = null;
      // the text may still be arriving (a live document): put the place back now and once more when it is in
      var put = function () { if (document.body.contains(scroller) && scroller.scrollTop < back) scroller.scrollTop = back; };
      requestAnimationFrame(put); setTimeout(put, 700);
    }
    CM = comments(v, ed, id, function () { if (canWrite) { dirty = true; status('saving'); schedule(); } }, { canMark: canWrite, canComment: canComment, canResolve: canWrite, isOwner: role === 'owner' });
    /* D4: the AI analysis panel (editor-ai.js) - one side panel at a time */
    var dockChanged = function () {}; // set by the dock below: a panel's findings changed (tab count, marks)
    if (J.editorAi) {
      var AI = J.editorAi(v, ed, { id: id, canWrite: canWrite, canRun: canComment, conf: CONF, hide: HIDE, flush: function () { return canWrite ? flush() : Promise.resolve(); },
        changed: function () { if (canWrite) { dirty = true; status('saving'); schedule(); } }, revision: function () { return rev; },
        onChange: function () { dockChanged(); } });
    }
    /* D5: the check panel (editor-check.js): free rules at once, AI spelling as proposals */
    var CHK = J.editorCheck ? J.editorCheck(v, ed, { id: id, canWrite: canWrite, conf: CONF, hide: HIDE, flush: function () { return canWrite ? flush() : Promise.resolve(); },
      changed: function () { if (canWrite) { dirty = true; status('saving'); schedule(); } }, onRun: function () { dockChanged(); } }) : null;
    /* K2b: the firm's clauses (firm-kb.js): find one, put it where the cursor is */
    var KB = J.editorKb ? J.editorKb(v, ed, { id: id, canWrite: canWrite, flush: function () { return canWrite ? flush() : Promise.resolve(); },
      changed: function () { if (canWrite) { dirty = true; status('saving'); schedule(); } } }) : null;
    /* U5a: find and replace (editor-find.js), Ctrl+F / Ctrl+H on this page */
    var findOpen = false, findChanged = function () {};
    FIND = J.editorFind ? J.editorFind(v, ed, { canWrite: canWrite, changed: function () { if (canWrite) { dirty = true; status('saving'); schedule(); } },
      onOpen: function () { findOpen = true; }, onClose: function () { findOpen = false; findChanged(); } }) : null;
    if (!FIND) { var fb0 = $('[data-c=find]', bar); if (fb0) fb0.hidden = true; }
    var onKeys = function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || !FIND || !document.body.contains(v)) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'f' || e.code === 'KeyF') { e.preventDefault(); FIND.open(false); }
      else if ((k === 'h' || e.code === 'KeyH') && canWrite) { e.preventDefault(); FIND.open(true); }
    };
    document.addEventListener('keydown', onKeys);
    G.addEventListener('hashchange', function offk() { G.removeEventListener('hashchange', offk); document.removeEventListener('keydown', onKeys); });
    /* one side panel at a time: comments, AI analysis, check, firm clauses */
    /* U5b: "Shu joy haqida so'rash" (editor-ask.js): the ordinary chat chain about the selected place, 1 chat unit a question */
    var ASK = J.editorAsk ? J.editorAsk(v, ed, { id: id, title: function () { return titleIn.value || doc.title; }, canWrite: canWrite, canComment: canComment, conf: CONF, hide: HIDE,
      flush: function () { return canWrite ? flush() : Promise.resolve(); },
      changed: function () { if (canWrite) { dirty = true; status('saving'); schedule(); } },
      addComment: function (range, quote, body) { return CM.addFrom(range, quote, body); } }) : null;
    /* F1b (docs/design/fokus-2-mahsulot.md, the owner 2026-12-04): one right panel for the side panels - the check,
       the AI analysis, the side chat, the comments, the firm's clauses.
       S2 (dashboard plan, the owner 2026-12-22 "Qabul qilaman"): no tab strip. The panel's own page has three parts:
       the chat on top ("Hujjat haqida so'rang": the side chat, about the selected words if any), the actions in the
       middle (each row: name, what it does, its price; a row opens its panel), the history at the bottom (the saved
       versions, one tap to restore). The comments open from the header's own button. A panel opened by a row, a
       card or the cursor (a card's "So'rash", commented words, the toolbar's comment button) shows alone with a
       "Panel" button back; its own x goes back to the panel's page too. One panel at a time; a wide screen opens on
       the panel's page; on a narrow one it is a bottom sheet, opened by the top bar's button. */
    var cmSide = $('.ed-side', v), mainEl = $('.ed-main', v), PN = s('pn');
    var TABS = [
      { k: 'check', label: J.editorCheckLabel ? J.editorCheckLabel() : '', els: [CHK && CHK.el, AI && AI.el].filter(Boolean), open: function () { if (CHK) CHK.open(); if (AI) AI.open(); } },
      { k: 'ask', label: J.editorAskLabel ? J.editorAskLabel() : '', els: [ASK && ASK.el].filter(Boolean), open: function () { ASK.open(); } },
      { k: 'cm', label: s('cm').title, cls: 'ed-cmn', els: [cmSide], open: function () { CM.open(); } },
      { k: 'kb', label: J.editorKbLabel ? J.editorKbLabel() : '', icon: 'layers', els: [KB && KB.el].filter(Boolean), open: function () { KB.open(); } }
    ].filter(function (t) { return t.els.length; });
    var hasTab = function (k) { return TABS.some(function (t) { return t.k === k; }); };
    // the actions: a row opens its panel; spelling and the legal check live on the check panel, the row goes to its part
    var ACTS = [
      { k: 'check', tab: 'check', on: !!CHK },
      { k: 'spell', tab: 'check', on: !!(CHK && canWrite), part: '.ed-chk-aih' },
      { k: 'legal', tab: 'check', on: !!(AI && canComment), part: '.ed-ai > *' },
      { k: 'kb', tab: 'kb', on: !!KB && canWrite }
    ].filter(function (a) { return a.on && hasTab(a.tab); });
    var dock = J.h('<div class="ed-dock" hidden><div class="ed-grab"></div><div class="ed-dtabs">' +
      '<button type="button" class="pill sm ghost ed-dback keep" data-a="dock-home" hidden>' + J.icon('back') + esc(PN.back) + '</button>' +
      '<b class="ed-dttl"></b>' +
      (hasTab('cm') ? '<button type="button" class="pill sm ghost ed-dmore" data-t="cm">' + J.icon('chat') + '<span class="ed-cmn">' + esc(s('cm').title) + '</span></button>' : '') +
      '<button type="button" class="ed-x" data-a="dock-x" aria-label="×">×</button></div><div class="ed-dbody">' +
      '<div class="ed-dhome" hidden>' +
      (ASK ? '<div class="ed-pchat"><textarea class="inp" rows="2" maxlength="4000" placeholder="' + esc(PN.ph) + '"></textarea>' +
        '<div class="ed-pbar"><small class="muted">' + esc(PN.hint) + '</small><button type="button" class="pill sm" data-a="pask">' + esc(PN.send) + '</button></div></div>' : '') +
      (ACTS.length ? '<div class="ed-ph">' + esc(PN.acts) + '</div><div class="ed-acts">' + ACTS.map(function (a) {
        var t = PN.a[a.k];
        return '<button type="button" class="ed-act" data-act="' + a.k + '"><span class="ed-act-n">' + esc(t[0]) + '<i></i></span><small>' + esc(t[1]) + '</small><span class="ed-act-p">' + esc(t[2]) + '</span></button>';
      }).join('') + '</div>' : '') +
      '<details class="ed-hist"><summary>' + J.icon('clock') + esc(PN.hist) + '</summary><div class="ed-hl"></div>' +
        '<div class="ed-hbar"><button type="button" class="link" data-a="hall">' + esc(PN.allVer) + '</button></div></details>' +
      '</div></div></div>');
    mainEl.appendChild(dock);
    var home = $('.ed-dhome', dock), homeOn = false;
    TABS.forEach(function (t) { t.els.forEach(function (el) { $('.ed-dbody', dock).appendChild(el); }); });
    var tabOf = function (el) { return TABS.filter(function (t) { return t.els.indexOf(el) > -1; })[0]; };
    var activeTab = function () { return TABS.filter(function (t) { return t.els.some(function (el) { return !el.hidden; }); })[0] || null; };
    var dockBtn = $('[data-a=dock]', v), syncing = false;
    function syncDock() {
      var cur = activeTab();
      if (cur) homeOn = false;
      var open = !!cur || homeOn;
      dock.hidden = !open; mainEl.classList.toggle('dock-open', open); home.hidden = !homeOn;
      $('[data-a=dock-home]', dock).hidden = !cur;
      $('.ed-dttl', dock).textContent = cur ? cur.label : PN.title;
      $$('[data-t]', dock).forEach(function (b) { b.classList.toggle('on', !!cur && b.dataset.t === cur.k); });
      var nc = CHK && CHK.count ? CHK.count() : 0, na = AI && AI.count ? AI.count() : 0;
      $$('[data-act]', dock).forEach(function (b) { var n = b.dataset.act === 'check' ? nc : b.dataset.act === 'legal' ? na : 0; $('i', b).textContent = n ? String(n) : ''; });
      // the button stays where it is (open or closed), so the buttons beside it never move (the owner, 2026-12-24)
      if (dockBtn) { dockBtn.classList.toggle('on', open); dockBtn.setAttribute('aria-pressed', open ? 'true' : 'false'); $('.ed-dockn', dockBtn).textContent = PN.title + (nc + na ? ' (' + (nc + na) + ')' : ''); }
      paintMarks();
    }
    function showTab(k) {
      var t = TABS.filter(function (x) { return x.k === k; })[0]; if (!t) return;
      syncing = true;
      TABS.forEach(function (x) { if (x !== t) x.els.forEach(function (el) { el.hidden = true; }); });
      t.open();
      syncing = false; syncDock();
    }
    function hideAll() { syncing = true; TABS.forEach(function (x) { x.els.forEach(function (el) { el.hidden = true; }); }); syncing = false; }
    function showHome() { hideAll(); homeOn = true; syncDock(); if ($('.ed-hist', dock).open) loadHist(); }
    function closeDock() { hideAll(); homeOn = false; syncDock(); }
    // a panel shown or hidden by its own code: the others step back; a panel's own x goes back to the panel's page
    if (G.MutationObserver) {
      var mo = new G.MutationObserver(function (list) {
        if (syncing) return;
        var shown = list.map(function (m) { return m.target; }).filter(function (el) { return !el.hidden; })[0];
        if (shown) { var mine = tabOf(shown); syncing = true; TABS.forEach(function (x) { if (x !== mine) x.els.forEach(function (el) { el.hidden = true; }); }); syncing = false; }
        else if (!activeTab() && !dock.hidden) homeOn = true;
        syncDock();
      });
      TABS.forEach(function (t) { t.els.forEach(function (el) { mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); }); });
    }
    $$('[data-t]', dock).forEach(function (b) { b.onclick = function () { showTab(b.dataset.t); }; });
    $('[data-a=dock-x]', dock).onclick = closeDock;
    $('[data-a=dock-home]', dock).onclick = showHome;
    if (dockBtn) dockBtn.onclick = function () { if (dock.hidden) showHome(); else closeDock(); };
    $$('[data-act]', dock).forEach(function (b) {
      b.onclick = function () {
        var a = ACTS.filter(function (x) { return x.k === b.dataset.act; })[0]; if (!a) return;
        showTab(a.tab);
        // the row's own part of the panel, once the panel has drawn
        if (a.part) setTimeout(function () { var el = $(a.part, dock); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 120);
      };
    });
    // the chat on top: the question goes to the side chat (editor-ask.js, 1 chat unit), about the selected words if any
    var pta = $('.ed-pchat textarea', dock);
    function pask() {
      var q = (pta.value || '').trim(); if (!q || !ASK) { if (pta) pta.focus(); return; }
      pta.value = '';
      syncing = true; TABS.forEach(function (x) { if (x.k !== 'ask') x.els.forEach(function (el) { el.hidden = true; }); }); syncing = false;
      ASK.ask(q).then(syncDock, syncDock);
    }
    if (pta) {
      $('[data-a=pask]', dock).onclick = function () { pask(); }; // never the click event as an argument
      pta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); pask(); } });
    }
    // the history: the saved versions (auto every 10 min, named, before an AI fix, before a restore), one tap to restore
    var hl = $('.ed-hl', dock);
    async function loadHist() {
      var x = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/versions');
      var list = x.ok ? (x.data.versions || []).slice(0, 6) : [];
      hl.innerHTML = list.length ? list.map(function (o) {
        var when = new Date(o.created_at), today = new Date().toDateString() === when.toDateString();
        return '<div class="ed-hrow"><span class="ed-ht">' + esc((today ? '' : J.fmtDate(o.created_at) + ' ') + when.toTimeString().slice(0, 5)) + '</span><span class="ed-hlab"></span>' +
          (canWrite ? '<button type="button" class="link" data-hr="' + o.number + '">' + esc(s('restore')) + '</button>' : '') + '</div>';
      }).join('') : '<p class="muted ed-hnone">' + esc(PN.noHist) + '</p>';
      list.forEach(function (o, i) { var el = $$('.ed-hlab', hl)[i]; if (el) el.textContent = o.label || ((s('kinds') || {})[o.kind] || o.kind); });
      $$('[data-hr]', hl).forEach(function (b) { b.onclick = async function () { if (await restoreVer(b.dataset.hr)) loadHist(); }; });
    }
    $('.ed-hist', dock).addEventListener('toggle', function () { if ($('.ed-hist', dock).open) loadHist(); });
    $('[data-a=hall]', dock).onclick = function () { $('[data-a=ver]', v).onclick(); };
    // an AI / check card can open the side chat on its own place (editor-ai.js, editor-check.js)
    J.editorAskAt = ASK ? function (quote) { showTab('ask'); ASK.open({ quote: String(quote || '').slice(0, 1500) }); } : null;

    /* F1c: every located finding of the "Tekshiruv" tab is marked in the text at once, in light blue; the place a
       card points to is the darker spot (J.editorSpot). The marks ride on the bundle's own range list (jaiSpots
       `find`, the one find-and-replace uses - the bundle is not rebuilt): while the find bar is open its hits are
       shown; when it closes, and whenever the findings, the text or the tab change, the marks are read again from
       the panels. Decorations only: never saved, never shared with co-editors, not in Word or print. A finding
       that was accepted, rejected or fixed is no longer in its panel's list, so its mark goes with it. */
    var markTimer = null;
    function paintMarks() {
      if (findOpen) return;
      var cur = activeTab(), on = !!cur && cur.k === 'check';
      var list = on ? [].concat(AI && AI.marks ? AI.marks() : [], CHK && CHK.marks ? CHK.marks() : []) : [];
      ed.commands.setFindRanges(list.slice(0, 300), -1);
    }
    function marksSoon() { clearTimeout(markTimer); markTimer = setTimeout(function () { if (document.body.contains(v)) syncDock(); }, 150); }
    dockChanged = marksSoon; findChanged = paintMarks;
    ed.on('update', function () { clearTimeout(markTimer); markTimer = setTimeout(function () { if (document.body.contains(v)) paintMarks(); }, 900); });
    if (G.matchMedia && G.matchMedia('(min-width: 1100px)').matches && TABS.length) showHome(); else syncDock();
    /* M1 (editor-draft.js): an empty document offers to write the draft from a request, typed or spoken */
    if (J.editorDraft) J.editorDraft(v, ed, { canWrite: canWrite, conf: CONF, docId: id,
      hide: function () { return HIDE.list.slice(0, 20); },
      flush: function () { return canWrite ? flush() : Promise.resolve(); },
      title: function () { return titleIn.value; }, untitled: s('untitled'),
      setTitle: function (t) { titleIn.value = String(t || '').slice(0, 200); J.setTitle(titleIn.value); titleDirty = true; status('saving'); schedule(); },
      check: { spell: CHK && CHK.spell, legal: AI && AI.legal },
      showCheck: function () { if (TABS.length && TABS[0].k === 'check') showTab('check'); } });
    /* toolbar by role: a reader keeps only the comment button (a commenter) or nothing */
    if (!canWrite) $$('[data-c]', bar).forEach(function (b) { if (b.dataset.c === 'find') return; if (b.dataset.c !== 'comment' || !canComment) b.hidden = true; });
    if (!canWrite) $$('.ed-sep', bar).forEach(function (x) { x.hidden = true; });
    if (role !== 'owner') { var dd = $('[data-a=del]', v); if (dd) { dd.innerHTML = J.icon('out') + esc(SH.leave); dd.dataset.a = 'leave'; } }
    var lv = $('[data-a=leave]', v);
    if (lv) lv.onclick = async function () {
      if (!(await J.confirm(SH.leaveQ, SH.leave))) return;
      var x = await J.api('/api/editor/docs/' + encodeURIComponent(id) + '/members/' + me, { method: 'DELETE' });
      if (!x.ok) { J.toast(J.errMsg(x.data)); return; }
      J.go('#/hujjatlarim?muharrir');
    };
    if (!canWrite) { var vb = $('[data-a=ver]', v); if (vb) vb.dataset.ro = '1'; }
    $('[data-a=share]', v).onclick = function () { shareModal(id, role, me); };
    ed.commands.focus('start');
  };

  /* ---------- izohlar (D2): yon panel; belgi matnning o'zida (<span data-comment>), izoh serverda ---------- */
  function comments(v, ed, docId, changed, can) {
    can = can || { canMark: true, canComment: true, canResolve: true, isOwner: true };
    var T = s('cm'), side = $('.ed-side', v), tab = 'open', threads = [], active = null, draft = null, me = (J.S.user && (J.S.user.adminId || J.S.user.id)) || null;
    var base = '/api/editor/docs/' + encodeURIComponent(docId) + '/comments';
    var style = document.createElement('style'); v.appendChild(style);
    function ranges(cid) {
      var out = [];
      ed.state.doc.descendants(function (node, pos) {
        if (node.isText && node.marks.some(function (m) { return m.type.name === 'comment' && m.attrs.id === cid; })) out.push({ from: pos, to: pos + node.nodeSize });
      });
      return out;
    }
    function unanchor(cid) {
      var type = ed.schema.marks.comment, tr = ed.state.tr;
      ranges(cid).forEach(function (r) { tr.removeMark(r.from, r.to, type.create({ id: cid })); });
      if (tr.docChanged) { ed.view.dispatch(tr); changed(); }
    }
    function paint() {
      // resolved threads lose their highlight; the active one is stronger
      style.textContent = threads.filter(function (t) { return t.resolved; }).map(function (t) { return '.ed-doc [data-comment="' + t.id + '"]{background:none;border-bottom:0}'; }).join('') +
        (active ? '.ed-doc [data-comment="' + active + '"]{background:#BFD4FB}' : '');
      var n = threads.filter(function (t) { return !t.resolved; }).length;
      $('.ed-cmn', v).textContent = T.title + (n ? ' (' + n + ')' : '');
    }
    function who(c) { return c.authorId && c.authorId === me && c.source !== 'word' ? T.me : (c.author || 'JuristAI'); }
    function when(d) { var x = new Date(d); return J.fmtDate(d) + ' ' + String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); }
    function draw() {
      paint();
      var list = threads.filter(function (t) { return tab === 'open' ? !t.resolved : t.resolved; });
      var nOpen = threads.filter(function (t) { return !t.resolved; }).length;
      side.innerHTML = '<div class="ed-sh"><b>' + esc(T.title) + '</b><button type="button" class="ed-x" data-a="close" aria-label="×">×</button></div>' +
        '<div class="seg ed-tabs"><button type="button" data-t="open" class="' + (tab === 'open' ? 'on' : '') + '">' + esc(T.open) + ' (' + nOpen + ')</button><button type="button" data-t="done" class="' + (tab === 'done' ? 'on' : '') + '">' + esc(T.done) + ' (' + (threads.length - nOpen) + ')</button></div>' +
        (can.canComment ? '<button type="button" class="pill sm ghost ed-add" data-a="add">+ ' + esc(T.add) + '</button>' : '') +
        (draft ? '<div class="ed-card ed-new"><p class="ed-q"></p><textarea class="inp" rows="3" placeholder="' + esc(T.ph) + '"></textarea><div class="ed-ca"><button type="button" class="pill sm" data-a="dsave">' + esc(T.save) + '</button><button type="button" class="pill sm ghost" data-a="dno">' + esc(T.cancel) + '</button></div></div>' : '') +
        '<div class="ed-cl">' + (list.length ? '' : '<p class="muted ed-empty">' + esc(tab === 'open' ? T.none : T.noneDone) + '</p>') + '</div><p class="muted ed-chint">' + esc(T.hint) + '</p>';
      if (draft) { $('.ed-new .ed-q', side).textContent = '«' + draft.quote + '»'; var ta = $('.ed-new textarea', side); setTimeout(function () { ta.focus(); }, 0); }
      var cl = $('.ed-cl', side);
      list.forEach(function (t) {
        var card = J.h('<div class="ed-card" data-c="' + esc(t.id) + '"></div>');
        var anchored = ranges(t.id).length > 0 || findQuote(t.quote).length > 0;
        card.innerHTML = head(t) + (t.quote ? '<p class="ed-q"></p>' : '') + (anchored || !t.quote ? '' : '<p class="ed-gone">' + esc(T.gone) + '</p>') + '<p class="ed-body"></p>' +
          '<div class="ed-rp"></div><div class="ed-ca">' + (can.canComment ? '<button type="button" class="link" data-a="reply">' + esc(T.reply) + '</button>' : '') +
          (can.canResolve ? '<button type="button" class="link" data-a="res">' + esc(t.resolved ? T.reopen : T.resolve) + '</button>' : '') +
          (t.authorId === me && t.source !== 'word' ? '<button type="button" class="link" data-a="edit">' + esc(T.edit) + '</button>' : '') +
          (can.isOwner || (t.authorId === me && t.source !== 'word') ? '<button type="button" class="link ed-dl2" data-a="del">' + esc(T.del) + '</button>' : '') + '</div>';
        if (t.quote) $('.ed-q', card).textContent = '«' + t.quote + '»';
        $('.ed-body', card).textContent = t.body;
        var rp = $('.ed-rp', card);
        t.replies.forEach(function (r) { var el = J.h('<div class="ed-reply">' + head(r) + '<p class="ed-body"></p></div>'); $('.ed-body', el).textContent = r.body; rp.appendChild(el); });
        card.classList.toggle('on', t.id === active);
        card.onclick = function (e) { if (e.target.closest('button, textarea')) return; focusThread(t.id, true); };
        var rb = $('[data-a=reply]', card); if (rb) rb.onclick = function () {
          if ($('textarea', card)) return;
          var box = J.h('<div class="ed-rbox"><textarea class="inp" rows="2" placeholder="' + esc(T.replyPh) + '"></textarea><div class="ed-ca"><button type="button" class="pill sm" data-a="rs">' + esc(T.save) + '</button><button type="button" class="pill sm ghost" data-a="rn">' + esc(T.cancel) + '</button></div></div>');
          card.appendChild(box); $('textarea', box).focus();
          $('[data-a=rn]', box).onclick = function () { box.remove(); };
          $('[data-a=rs]', box).onclick = async function () {
            var b = $('textarea', box).value.trim(); if (!b) return;
            var r = await J.api(base, { method: 'POST', body: { body: b, parentId: t.id } });
            if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
            load(t.id);
          };
        };
        var rsb = $('[data-a=res]', card); if (rsb) rsb.onclick = async function () {
          var r = await J.api(base + '/' + t.id, { method: 'PATCH', body: { resolved: !t.resolved } });
          if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
          load();
        };
        var eb = $('[data-a=edit]', card);
        if (eb) eb.onclick = function () {
          var body = $('.ed-body', card), ta2 = J.h('<textarea class="inp" rows="3"></textarea>'); ta2.value = t.body; body.replaceWith(ta2); ta2.focus();
          eb.textContent = T.save;
          eb.onclick = async function () { var r = await J.api(base + '/' + t.id, { method: 'PATCH', body: { body: ta2.value } }); if (!r.ok) { J.toast(J.errMsg(r.data)); return; } load(t.id); };
        };
        var db2 = $('[data-a=del]', card); if (db2) db2.onclick = async function () {
          if (!(await J.confirm(T.delQ, T.del))) return;
          var r = await J.api(base + '/' + t.id, { method: 'DELETE' });
          if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
          if (can.canMark) unanchor(t.id); if (active === t.id) active = null; load();
        };
        cl.appendChild(card);
      });
      $('[data-a=close]', side).onclick = function () { side.hidden = true; };
      $$('[data-t]', side).forEach(function (b) { b.onclick = function () { tab = b.dataset.t; draw(); }; });
      var ab = $('[data-a=add]', side); if (ab) ab.onclick = compose;
      if (draft) {
        $('[data-a=dno]', side).onclick = function () { draft = null; draw(); };
        $('[data-a=dsave]', side).onclick = async function () {
          var body = $('.ed-new textarea', side).value.trim(); if (!body) return;
          var d = draft, r = await J.api(base, { method: 'POST', body: { body: body, quote: d.quote } });
          if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
          // an editor marks the words with the new comment's id (the document then saves itself);
          // a commenter cannot change the text, so their comment is found by its words (findQuote)
          if (can.canMark && d.from != null) { ed.chain().setTextSelection({ from: d.from, to: d.to }).setMark('comment', { id: r.data.id }).run(); changed(); }
          draft = null; tab = 'open'; load(r.data.id);
        };
      }
    }
    function head(c) {
      var name = who(c);
      return '<div class="ed-ch"><span class="ed-av">' + esc(J.initials(name)) + '</span><span class="ed-who"><b>' + esc(name) + '</b>' + (c.source === 'word' ? ' <small class="ed-src">' + esc(T.word) + '</small>' : '') +
        '<small class="muted">' + esc(when(c.createdAt)) + '</small></span></div>';
    }
    /** A commenter's comment has no mark: its words are looked up in the text (the first place they stand). */
    function findQuote(q) {
      if (!q) return [];
      var text = '', map = [];
      ed.state.doc.descendants(function (node, pos) { if (node.isText) { for (var i = 0; i < node.text.length; i++) map.push(pos + i); text += node.text; } else if (node.isBlock && text && text[text.length - 1] !== ' ') { text += ' '; map.push(-1); } });
      var at = text.indexOf(q);
      if (at < 0 || map[at] < 0 || map[at + q.length - 1] < 0) return [];
      return [{ from: map[at], to: map[at + q.length - 1] + 1 }];
    }
    function focusThread(cid, scroll) {
      active = cid; paint();
      $$('.ed-card', side).forEach(function (c) { c.classList.toggle('on', c.dataset.c === cid); });
      var r = ranges(cid);
      if (!r.length) { var th = threads.filter(function (x) { return x.id === cid; })[0]; r = findQuote(th && th.quote); }
      if (scroll && r.length) {
        ed.chain().focus().setTextSelection({ from: r[0].from, to: r[r.length - 1].to }).run();
        var dom = ed.view.domAtPos(r[0].from); var el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    function compose() {
      var sel = ed.state.selection;
      if (sel.empty) {
        // a reader's page is not editable: the browser's own selection on the sheet gives the words
        var ds = G.getSelection && G.getSelection(), q = ds && ds.rangeCount && ed.view.dom.contains(ds.anchorNode) ? String(ds.toString()).trim() : '';
        if (!q) { J.toast(T.pick); return; }
        draft = { from: null, to: null, quote: q.slice(0, 500) };
        side.hidden = false; tab = 'open'; draw(); return;
      }
      draft = { from: sel.from, to: sel.to, quote: ed.state.doc.textBetween(sel.from, sel.to, ' ').slice(0, 500) };
      side.hidden = false; tab = 'open'; draw();
    }
    async function load(focus) {
      var r = await J.api(base);
      if (!r.ok) { if (r.status !== 503) J.toast(J.errMsg(r.data)); return; }
      threads = r.data.threads || [];
      load.done = true;
      draw();
      if (focus) { var c = $('.ed-card[data-c="' + focus + '"]', side); if (c) { c.classList.add('on'); c.scrollIntoView({ block: 'nearest' }); } active = focus; paint(); }
    }
    load();
    if (!can.canComment) { var tb = $('[data-c=comment]', v); if (tb) tb.hidden = true; }
    return {
      compose: compose,
      // F1b: the dock's "Izohlar" tab opens the panel
      open: function () { side.hidden = false; draw(); },
      reload: function () { load(); },
      /** U5b: an answer from "Shu joy haqida so'rash" as a comment - on the words asked about (an editor marks them;
          a commenter's comment is found by its words), or a comment with no place */
      addFrom: async function (range, quote, body) {
        if (!can.canComment) return false;
        var r = await J.api(base, { method: 'POST', body: { body: body, quote: quote || null } });
        if (!r.ok) { J.toast(J.errMsg(r.data)); return false; }
        if (can.canMark && range) { ed.chain().setTextSelection(range).setMark('comment', { id: r.data.id }).run(); changed(); }
        tab = 'open'; await load(r.data.id); return true;
      },
      // the cursor on commented words opens that comment in the panel
      follow: function () {
        var marks = ed.state.selection.$from.marks().filter(function (m) { return m.type.name === 'comment'; });
        if (!marks.length) return;
        var cid = marks[marks.length - 1].attrs.id;
        if (cid === active) return;
        var t = threads.filter(function (x) { return x.id === cid; })[0];
        if (!t) return;
        if (t.resolved !== (tab === 'done')) { tab = t.resolved ? 'done' : 'open'; }
        if (side.hidden) side.hidden = false;
        active = cid; draw(); focusThread(cid, false);
        var c = $('.ed-card[data-c="' + cid + '"]', side); if (c) c.scrollIntoView({ block: 'nearest' });
      }
    };
  }

  /* ---------- ulashish (D3): havola, ishtirokchilar ---------- */
  function shareModal(id, role, me) {
    var SH = s('sh'), owner = role === 'owner', base = '/api/editor/docs/' + encodeURIComponent(id);
    var m = J.modal({ html: '<h2>' + esc(owner ? SH.share : SH.people) + '</h2>' + (owner ? '<p class="muted ed-shl">' + esc(SH.lead) + '</p>' +
      '<div class="ed-shrow"><label class="muted">' + esc(SH.role) + '</label><select class="ed-sel" data-f="role">' + ['commenter', 'editor', 'viewer'].map(function (r) { return '<option value="' + r + '">' + esc(SH.roles[r]) + '</option>'; }).join('') + '</select>' +
      '<button class="pill sm" type="button" data-a="mk">' + esc(SH.link) + '</button></div><div class="ed-made" hidden></div><h4 class="ed-h4">' + esc(SH.links) + '</h4><div class="ed-inv"></div>' : '') +
      '<h4 class="ed-h4">' + esc(SH.people) + '</h4><div class="ed-mem"><div class="skel"></div></div>' });
    async function loadMembers() {
      var r = await J.api(base + '/members');
      var list = r.ok ? r.data.members || [] : [];
      var box = $('.ed-mem', m.body);
      box.innerHTML = list.length > 1 || !owner ? '' : '<p class="muted">' + esc(SH.none) + '</p>';
      list.forEach(function (p) {
        var row = J.h('<div class="mt-item ed-mrow"><span class="ed-av">' + esc(J.initials(p.name || '?')) + '</span><span class="ed-mn" style="flex:1;min-width:0"><b></b></span></div>');
        $('b', row).textContent = (p.name || '—') + (p.id === me ? ' (' + (s('cm').me) + ')' : '');
        if (owner && p.role !== 'owner') {
          var sel = J.h('<select class="ed-sel sm">' + ['editor', 'commenter', 'viewer'].map(function (r) { return '<option value="' + r + '"' + (r === p.role ? ' selected' : '') + '>' + esc(SH.roles[r]) + '</option>'; }).join('') + '</select>');
          sel.onchange = async function () { var x = await J.api(base + '/members/' + p.id, { method: 'PATCH', body: { role: sel.value } }); if (!x.ok) J.toast(J.errMsg(x.data)); };
          var rm = J.h('<button type="button" class="link ed-dl2">' + esc(SH.remove) + '</button>');
          rm.onclick = async function () { var x = await J.api(base + '/members/' + p.id, { method: 'DELETE' }); if (!x.ok) { J.toast(J.errMsg(x.data)); return; } loadMembers(); };
          row.appendChild(sel); row.appendChild(rm);
        } else {
          row.appendChild(J.h('<small class="muted">' + esc(SH.roles[p.role] || p.role) + '</small>'));
        }
        box.appendChild(row);
      });
    }
    async function loadInvites() {
      if (!owner) return;
      var r = await J.api(base + '/invites');
      var list = r.ok ? r.data.invites || [] : [];
      var box = $('.ed-inv', m.body);
      box.innerHTML = list.length ? '' : '<p class="muted">—</p>';
      list.forEach(function (i) {
        var row = J.h('<div class="mt-item"><span style="flex:1;min-width:0"><b></b><small class="muted" style="display:block"></small></span><button type="button" class="link ed-dl2">' + esc(SH.revoke) + '</button></div>');
        $('b', row).textContent = SH.roles[i.role] || i.role;
        $('small', row).textContent = SH.joined.replace('{n}', i.joined) + ' · ' + SH.until.replace('{d}', J.fmtDate(i.expires_at));
        $('button', row).onclick = async function () { var x = await J.api(base + '/invites/' + i.id, { method: 'DELETE' }); if (!x.ok) { J.toast(J.errMsg(x.data)); return; } loadInvites(); };
        box.appendChild(row);
      });
    }
    if (owner) $('[data-a=mk]', m.body).onclick = async function () {
      var x = await J.api(base + '/invites', { method: 'POST', body: { role: $('[data-f=role]', m.body).value } });
      if (!x.ok) { J.toast(J.errMsg(x.data)); return; }
      var url = location.origin + '/app/#/muharrir/taklif/' + x.data.token;
      var days = Math.max(1, Math.round((new Date(x.data.expiresAt) - Date.now()) / 864e5));
      var made = $('.ed-made', m.body); made.hidden = false;
      made.innerHTML = '<p class="ed-mtxt"></p><div class="ed-shrow"><input class="inp" readonly data-noalpha><button class="pill sm" type="button" data-a="cp">' + esc(SH.copy) + '</button></div>';
      $('.ed-mtxt', made).textContent = SH.made.replace('{d}', days);
      var inp = $('input', made); inp.value = url;
      $('[data-a=cp]', made).onclick = function () { inp.select(); (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { J.toast(SH.copied); }, function () { document.execCommand('copy'); J.toast(SH.copied); }); };
      loadInvites();
    };
    loadMembers(); loadInvites();
  }

  /* taklif havolasi: kim, qaysi hujjat, qanday huquq — faqat tugma bosilganda qo'shiladi */
  J.viewEditorInvite = async function (token) {
    var SH = s('sh');
    J.setTitle(SH.invTitle);
    var v = J.mount('<div class="wrap narrow"><div class="card ed-invc"><h2>' + esc(SH.invTitle) + '</h2><div class="ed-ib"><div class="skel"></div></div></div></div>');
    var box = $('.ed-ib', v);
    var r = await J.api('/api/editor/invites/' + encodeURIComponent(token));
    if (!r.ok) { box.innerHTML = '<p>' + esc(r.status === 410 ? SH.gone : J.errMsg(r.data)) + '</p>'; return; }
    var p = r.data;
    box.innerHTML = '<p class="ed-it"></p><button class="pill" type="button" data-a="go"></button>';
    $('.ed-it', box).textContent = SH.invText.replace('{o}', p.ownerName || '—').replace('{t}', p.title).replace('{r}', String(SH.roles[p.role] || p.role).toLowerCase());
    var go = $('[data-a=go]', box);
    go.textContent = p.already ? SH.open : SH.join;
    go.onclick = async function () {
      if (p.already) { J.go('#/muharrir/' + p.documentId); return; }
      go.disabled = true;
      var x = await J.api('/api/editor/invites/' + encodeURIComponent(token) + '/accept', { method: 'POST' });
      go.disabled = false;
      if (!x.ok) { J.toast(J.errMsg(x.data), 6000); return; }
      J.go('#/muharrir/' + x.data.documentId);
    };
  };

  J.route(/^\/muharrir\/taklif\/([A-Za-z0-9_-]{30,60})$/, function (token) { J.viewEditorInvite(token); });
  J.route(/^\/muharrir\/([0-9a-f-]{36})$/, function (id) { J.viewEditor(id); });
})(window);
