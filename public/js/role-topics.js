/* The home page's "Davom ettirish" for the person's field (the owner 2026-12-24: "user tepada role ni tanlaganda
 * pastdagi davom ettirish har bir role ga/userga moslashishi kerak").
 *
 * A chat has no field of its own, so its title is read against the field's words (Uzbek in both alphabets and
 * Russian; folded as the search folds them: lower case, no apostrophes, 2026 letters to the old ones). Documents,
 * matters and results are the person's own work and always stay. Fuqaro, Yurist and Firma see every chat: their
 * questions cover every field. No network, no AI.
 */
(function (root) {
  'use strict';
  var A = root.JAIAlphabet || (typeof require === 'function' ? require('./uz-alphabet') : null);
  function fold(s) { return A && A.fold ? A.fold(String(s || '')) : String(s || '').toLowerCase(); }

  // stems match anywhere in the title; '=' marks a whole word only (short ones, and "stir", which is inside "istirohat")
  var WORDS = {
    acct: ['soliq', '=qqs', '=nds', 'buxgalter', 'bugalter', 'hisobot', 'hisob-kitob', 'balans', 'deklaratsiya', 'aksiz', 'faktura',
      'ish haqi', 'oylik', 'kassa', '=inn', '=stir', 'moliya', 'audit', 'amortizatsiya', 'dividend', 'foyda', 'daromad', 'xarajat',
      'byudjet', '=inps', 'pensiya badal', 'ijtimoiy soliq', 'chegirma', 'aylanma', 'schyot', 'schet',
      'налог', '=ндс', 'бухгалтер', 'отчет', 'отчёт', 'баланс', 'деклараци', 'акциз', 'фактур', 'зарплат', 'касс', 'аудит',
      'дивиденд', 'прибыл', 'доход', 'расход', 'бюджет', '=инн', 'амортизац', 'вычет', 'оборот'],
    hr: ['mehnat', 'xodim', 'ishga qabul', 'ishdan boshat', 'ishdan chiq', 'tatil', 'buyruq', 'lavozim', 'shtat', 'ish vaqti',
      'ish haqi', 'oylik', 'kasallik', 'dekret', 'bola parvarish', 'intizom', 'mehnat daftarcha', 'attestatsiya', 'smena',
      'qisqartir', 'kadr', 'ishchi', 'xizmat safari',
      'трудов', 'сотрудник', 'работник', 'отпуск', 'увольнен', 'прием на работу', 'приём на работу', 'приказ', 'должност',
      'штат', 'больничн', 'декрет', 'дисциплин', 'зарплат', 'кадр', 'командировк', 'сокращени', 'рабочее время'],
    biz: ['shartnoma', 'mchj', 'yatt', 'tadbirkor', 'litsenziya', 'ruxsatnoma', 'soliq', '=qqs', 'tovar', 'eksport', 'import',
      'bojxona', 'ijara', 'kredit', 'investitsiya', 'ustav', 'tasischi', 'ulush', 'bankrot', 'tender', 'davlat xarid', 'kontragent',
      'firma', 'korxona', 'biznes', 'savdo', 'hisob-faktura', 'dividend', 'direktor', 'qarzdor', 'franshiza',
      'договор', '=ооо', 'лиценз', 'разрешени', 'налог', '=ндс', 'таможн', 'экспорт', 'импорт', 'аренд', 'кредит', 'инвест',
      'устав', 'учредител', 'доля', 'банкрот', 'тендер', 'закуп', 'предприним', 'бизнес', 'компани', 'директор', 'должник'],
  };
  var FOLDED = {};
  Object.keys(WORDS).forEach(function (r) { FOLDED[r] = WORDS[r].map(function (w) { return w.charAt(0) === '=' ? { w: fold(w.slice(1)), whole: true } : { w: fold(w) }; }); });

  /** does the field filter at all? (Fuqaro, Yurist, Firma and no field: every chat stays) */
  function filters(role) { return !!FOLDED[role]; }

  /** is a chat titled `title` about the field `role`? */
  function matches(role, title) {
    var list = FOLDED[role];
    if (!list) return true;
    var t = fold(title), words = t.split(/[^0-9a-zа-яёқўғҳ-]+/u).filter(Boolean);
    for (var i = 0; i < list.length; i++) {
      var k = list[i];
      if (k.whole ? words.indexOf(k.w) > -1 : t.indexOf(k.w) > -1) return true;
    }
    return false;
  }

  /** the list for the field: documents, matters and results stay; chats only when they are about the field */
  function pick(role, items) {
    if (!filters(role)) return items.slice();
    return items.filter(function (x) { return x.kind !== 'chat' || matches(role, x.title); });
  }

  var api = { filters: filters, matches: matches, pick: pick, WORDS: WORDS };
  root.JAIRoleTopics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
