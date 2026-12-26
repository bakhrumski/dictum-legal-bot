'use strict';

/**
 * The day's plan by voice (2026-12-26, owner: "bugun nima ishlarim bor",
 * and the schedule kept in order by voice). No AI: a day and a time are read
 * out of the sentence, and what is left says what is wanted.
 *
 *   show  "bugun nima ishlarim bor", "ertangi sudlarim", "что у меня завтра"
 *   add   "ertaga soat 10 da Karimov ishi bo'yicha sud qo'sh"
 *   move  "bugungi uchrashuvni dushanbaga soat 3 ga ko'chir"
 *   done  "Karimov uchrashuvi bo'ldi deb belgila"
 *
 * `show` acts at once. add and move come back as a filled form (title, day,
 * time): the person looks at what was heard and presses [Saqlash], so a
 * misheard hour is never written by itself. done marks the one row that fits,
 * with [Qaytarish]. Removing is by hand only.
 */

const { today, addDays } = require('../agenda/agenda');

const AP = /[ʻʼ‘’`´]/gu;
const tidy = s => require('../../public/js/uz-alphabet').toOld(String(s || '')).replace(AP, "'").replace(/[«»"“”„]/gu, '').replace(/\s+/gu, ' ').trim().replace(/[.!?]+$/u, '');

const WEEK = [['yakshanba', 'воскресень[ея]'], ['dushanba', 'понедельник'], ['seshanba', 'вторник'], ['chorshanba', 'сред[ау]'], ['payshanba', 'четверг'], ['juma', 'пятниц[ау]'], ['shanba', 'суббот[ау]']];
const MONTHS = [['yanvar', 'январ[ья]'], ['fevral', 'феврал[ья]'], ['mart', 'марта?'], ['aprel', 'апрел[ья]'], ['may', 'ма[йя]'], ['iyun', 'июн[ья]'], ['iyul', 'июл[ья]'], ['avgust', 'августа?'],
  ['sentyabr|sentabr', 'сентябр[ья]'], ['oktyabr|oktabr', 'октябр[ья]'], ['noyabr', 'ноябр[ья]'], ['dekabr', 'декабр[ья]']];
const NUM = { bir: 1, ikki: 2, uch: 3, "to'rt": 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9, "o'n bir": 11, "o'n ikki": 12, "o'n": 10 };
const B = '(?<![\\p{L}\\p{N}\'])', Z = '(?![\\p{L}\\p{N}\'])';
// an Uzbek day keeps its ending as it was said: "-gi" names the thing that is there, "-ga" where it goes
const DAY_END = '(?:gi|ngi|dagi|ga|da|dan|ni)?';
const re = (src, f = 'iu') => new RegExp(`${B}(?:${src})${Z}`, f);

const dow = ymd => new Date(Date.parse(ymd)).getUTCDay();
function monthDay(d, m, y, now) {
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  const make = yy => { const x = new Date(Date.UTC(yy, m - 1, d)); return x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
  if (y) return make(y < 100 ? 2000 + y : y);
  const t = now.slice(0, 4) * 1, first = make(t);
  return first && first < now ? make(t + 1) : first;
}

/** The days said, in order: [{ date, days, at, len, from }]; from: the "-gi" form ("bugungi sud"). */
function daysIn(text, now) {
  const got = [];
  const put = (m, date, days = 1) => { if (date) got.push({ date, days, at: m.index, len: m[0].length, from: /(?:gi|ning)$/iu.test(m[0].replace(/\s+kun(?:i)?/iu, '')) || /(?:сегодняшн|завтрашн)/iu.test(m[0]) }); };
  const each = (src, fn) => { for (const m of text.matchAll(re(src, 'giu'))) fn(m); };
  each(`bugun${DAY_END}(?:\\s+kun(?:im)?${DAY_END})?|на\\s+сегодня|сегодня(?:шн\\S*)?`, m => put(m, now));
  each(`erta(?:ga|ngi|nggi|gi)(?:\\s+kun${DAY_END})?|на\\s+завтра|завтра(?:шн\\S*)?`, m => put(m, addDays(now, 1)));
  each(`indin(?:ga|gi)?|ertadan\\s+keyin|(?:на\\s+)?послезавтра`, m => put(m, addDays(now, 2)));
  const week = addDays(now, -((dow(now) + 6) % 7)); // this week's Monday
  each(`(?:(kelasi|keyingi)\\s+hafta(?:ning)?|следующ\\S+\\s+недел\\S+)(?!\\s+(?:${WEEK.map(w => w[0]).join('|')}))`, m => put(m, addDays(week, 7), 7));
  each(`(?:(?:shu|bu)\\s+)?hafta(?:da|gi|lik|ning)?|(?:(?:на|за)\\s+)?(?:эт\\S+\\s+)?недел[яюе]`, (m) => { if (!/(?:kelasi|keyingi|следующ\S+)\s+$/iu.test(text.slice(0, m.index))) put(m, now, 7); });
  WEEK.forEach(([uz, ru], i) => each(`(?:(?:kelasi|keyingi)\\s+(?:hafta(?:ning)?\\s+)?|shu\\s+)?${uz}(?:\\s+kun(?:i)?)?${DAY_END}|(?:(?:в|на)\\s+)?(?:следующ\\S+\\s+)?(?:${ru})`, (m) => {
    const next = /hafta|следующ/iu.test(m[0]);
    put(m, next ? addDays(week, 7 + ((i + 6) % 7)) : addDays(now, ((i - dow(now) + 7) % 7) || 7));
  }));
  MONTHS.forEach(([uz, ru], i) => {
    each(`(\\d{1,2})\\s*-?\\s*(?:${uz})(?:\\s+(20\\d\\d)(?:\\s*-?\\s*yil)?)?${DAY_END}|(\\d{1,2})\\s+(?:${ru})(?:\\s+(20\\d\\d))?(?:\\s+года)?`, m => put(m, monthDay(+(m[1] || m[3]), i + 1, +(m[2] || m[4]) || 0, now)));
  });
  each('(\\d{1,2})\\.(\\d{1,2})\\.(20\\d\\d|\\d\\d)', m => put(m, monthDay(+m[1], +m[2], +m[3], now)));
  // "payshanba" holds "shanba", "bu hafta" holds "hafta": the longest one said at a place stays
  got.sort((a, b) => a.at - b.at || b.len - a.len);
  return got.filter((x, i) => !got.some((y, k) => k !== i && y.at <= x.at && y.at + y.len >= x.at + x.len && (y.len > x.len || k < i)));
}

/** The time said: { time, at, len }, or null. "soat 3 da" for a working day is 15:00; "ertalab", "kechqurun" decide. */
function timeIn(text) {
  const words = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
  const m = re(`soat\\s+(\\d{1,2})\\s*[:.\\s-]\\s*([0-5]\\d)\\s*(?:da|ga|gacha|dan|larda)?`).exec(text)
    || re(`(?:в\\s+)?(\\d{1,2}):([0-5]\\d)\\s*(?:da|ga)?`).exec(text)
    || re(`soat\\s+(\\d{1,2}|${words})(?:\\s*-?\\s*(yarim)?(?:da|ga|larda)?|\\s+(yarim)(?:da|ga)?)`).exec(text)
    || re(`в\\s+(\\d{1,2})(?:[:.]([0-5]\\d))?(?:\\s+час(?:ов|а)?)?(?!\\s*(?:${MONTHS.map(x => x[1]).join('|')}))`).exec(text);
  if (!m) return null;
  let h = NUM[String(m[1]).toLowerCase()] || +m[1];
  let min = /yarim/iu.test(m[0]) ? 30 : (/^\d\d$/u.test(m[2] || '') ? +m[2] : 0);
  if (h > 23) return null;
  const all = [{ at: m.index, len: m[0].length }];
  const part = re('ertalab(?:ki)?|tongda|утра|kechqurun|kechki|oqshom|tushdan\\s+keyin|tushlikdan\\s+keyin|kunduzi|вечера|дня').exec(text);
  if (part) all.push({ at: part.index, len: part[0].length });
  const morning = part && /ertalab|tong|утра/iu.test(part[0]);
  if (h >= 1 && h <= 11 && part && !morning) h += 12; else if (h >= 1 && h <= 6 && !part) h += 12;
  return { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, cuts: all };
}

function cut(text, spans) {
  let s = text;
  for (const x of spans.slice().sort((a, b) => b.at - a.at)) s = s.slice(0, x.at) + ' ' + s.slice(x.at + x.len);
  return s.replace(/\s+/gu, ' ').trim();
}

const NOUN = {
  hearing: "sud(?:lar)?(?:\\s+(?:majlis|protsess|jarayon|ish)\\p{L}*)?(?:im|imiz|i)?(?:ni|ga|da)?|majlis(?:lar)?(?:im|i)?(?:ni)?|(?:судебн\\S+\\s+)?заседани\\S+|суд(?:ы|а|ов)?",
  meeting: "uchrashuv(?:lar)?(?:im|imiz|i)?(?:ni|ga)?|miting(?:lar)?(?:im|i)?(?:ni)?|встреч\\S*",
  deadline: "muddat(?:lar)?(?:im|i)?(?:ni)?|срок\\S*",
  task: "vazifa(?:lar)?(?:im|m|si)?(?:ni)?|topshiriq(?:lar)?(?:im|i)?(?:ni)?|eslatma(?:lar)?(?:m|im)?(?:ni)?|задач\\S*|напоминани\\S*",
};
const kindOf = t => Object.keys(NOUN).find(k => re(NOUN[k]).test(t)) || null;

const ADD = "qo'sh(?:ing|ib\\s+qo'y(?:ing)?)?|qo'y(?:ing|ib\\s+ber)?|belgila(?:ng|b\\s+qo'y(?:ing)?)?|yoz(?:ing|ib\\s+qo'y(?:ing)?)?|kirit(?:ing)?|rejalashtir(?:ing)?|eslat(?:ing|ib\\s+qo'y(?:ing)?)?|добавь(?:те)?|запиши(?:те)?|назначь(?:те)?|поставь(?:те)?|запланируй(?:те)?|напомни(?:те)?";
const MOVE = "ko'chir(?:ing|ib\\s+qo'y(?:ing)?)?|sur(?:ing|ib\\s+qo'y(?:ing)?)|qoldir(?:ing)?|o'tkaz(?:ing)?|перенеси(?:те)?|передвинь(?:те)?";
const DONE = "bajarildi|bajardim|tugadi|tugatdim|bo'ldi|bo'lib\\s+o'tdi|o'tdi|выполнен[оа]?|сделан[оа]?|готово|прошл[аои]";
const DROP = "o'chir(?:ing|ib\\s+tashla(?:ng)?)?|bekor\\s+qil(?:ing)?|удали(?:те)?|отмени(?:те)?";

// everything a "what do I have" sentence may be made of: one other word, and it is not this command
const ASK = new RegExp(`^(?:nima(?:lar|larim)?|qanday|qanaqa|qaysi|ish(?:lar|larim|im|larimiz|larimni|larni)?|bor(?:mi)?|men(?:da|ing)|qilish(?:im)?|kerak|ko'rsat(?:ing)?|och(?:ing)?|ayt(?:ing|ib)?|ber(?:ing)?|kun|tartib(?:i|im|ini|imni)?|reja(?:m|lar|larim|si|sini|mni)?|jadval(?:i|im|ini|imni|ni)?|taqvim(?:i|im|ni|imni)?|menga|uchun|va|что|какие|есть|у|меня|мо[иейё]|мне|покажи|открой|скажи|дела?|нужно|сделать|план(?:ы)?|расписание|календарь|на|день|запланировано|ли|и|${Object.values(NOUN).join('|')})$`, 'iu');
// and one of these must be in it, so that "bugun" alone, or "menga ber", is not one
const ABOUT = new RegExp(`${B}(?:nima(?:lar|larim)?|ish(?:lar\\p{L}*|im)|tartib\\p{L}*|reja\\p{L}*|jadval\\p{L}*|taqvim\\p{L}*|что|дела|план\\p{L}*|расписание|календарь|${Object.values(NOUN).join('|')})${Z}`, 'iu');
// with no day said it must be the plan itself: "kun tartibi", "ish jadvalim", "uchrashuvlarim"
const BARE = new RegExp(`^(?:(?:mening|мо[иейё])\\s+)?(?:(?:kun|ish)\\s+(?:tartib|jadval|reja)(?:i|im|ini|imni|si|sini|m|mni)?|jadval(?:im|imni|ni|i)?|taqvim(?:im|imni|ni)?|reja(?:m|larim|mni|larimni)|(?:sud(?:\\s+majlis)?|uchrashuv|muddat|vazifa)lar(?:im|imni|ni)?|расписание|календарь|план\\s+(?:на\\s+)?дня?|встречи|заседания|сроки|задачи)(?:\\s+(?:och|oching|ko'rsat|ko'rsating))?$`, 'iu');

/** { action, ... } for a command about the day's plan, or null. */
function parseAgenda(raw, { now = today() } = {}) {
  const text = tidy(raw);
  if (!text || text.length > 300) return null;
  const days = daysIn(text, now), clock = timeIn(text);
  const spans = days.map(d => ({ at: d.at, len: d.len })).concat(clock ? clock.cuts : []);
  const rest = cut(text, spans).replace(/^(?:iltimos|menga|endi|пожалуйста)\s*,?\s+/iu, '');
  const kind = kindOf(rest);
  const show = (d, only) => ({ action: 'show', date: d ? d.date : now, days: d ? d.days : 1, only: only || null });

  const verb = re(`(${DROP})`).exec(rest);
  if (verb && kind && (days.length || re(NOUN[kind]).test(rest)) && kind !== null && rest.split(' ').length <= 7) return { action: 'drop', date: (days[0] || {}).date || now };

  const mv = re(`(${MOVE})`).exec(rest);
  if (mv && (kind || days.length > 1) && (days.length || clock)) {
    const to = days.filter(d => !d.from).pop() || (days.length > 1 ? days[days.length - 1] : null);
    const src = days.find(d => d !== to) || null;
    return { action: 'move', kind, name: nameOf(cut(rest, [{ at: mv.index, len: mv[0].length }])), fromDate: src ? src.date : null, date: to && to.days === 1 ? to.date : null, time: clock ? clock.time : null };
  }

  const dn = re(`(${DONE})`).exec(rest);
  // the word ends what was said: "muddat tugadi, nima qilaman" is a question
  if (dn && kind && !clock && /^(?:\s+deb\s+belgila(?:ng|b\s+qo'y)?)?$/iu.test(rest.slice(dn.index + dn[0].length)) && !/\?$/u.test(String(raw).trim()) && rest.split(' ').length <= 8) {
    return { action: 'done', kind, name: nameOf(rest.slice(0, dn.index)), fromDate: days[0] ? days[0].date : null };
  }

  const ad = re(`(${ADD})`).exec(rest);
  const says = /(?:^|\s)bor$/iu.test(rest) && clock && kind; // "ertaga soat 10 da sud bor": told, not asked
  if ((ad || says) && days.length && days[0].days === 1) {
    const what = ad ? cut(rest, [{ at: ad.index, len: ad[0].length }]) : rest.replace(/\s+bor$/iu, '');
    const reminds = ad && /^(?:eslat|напомни)/iu.test(ad[0]);
    if (!kind && !reminds) return null;
    const title = titleOf(what, reminds);
    if (title.length < 2) return null;
    return { action: 'add', kind: kind || 'task', title, matter: matterOf(what), date: days[0].date, time: clock ? clock.time : null };
  }

  if (!clock && !ad && !mv) {
    if (!days.length && BARE.test(rest)) return show({ date: now, days: /lar(?:im|imni|ni)?(?:\s|$)|встречи|заседания|сроки|задачи/iu.test(rest) ? 7 : 1 }, /^(?:mening\s+)?(?:sud|uchrashuv|muddat|vazifa|встречи|заседания|сроки|задачи)/iu.test(rest) ? kind : null);
    if (days.length === 1 && rest && rest.replace(/[?,]/gu, ' ').trim().split(/\s+/u).every(w => ASK.test(w)) && ABOUT.test(rest)) return show(days[0], kind);
  }
  return null;
}

/** "Karimov ishi bo'yicha sud" -> "Karimov": the matter it belongs to, if one is said. */
function matterOf(t) { const m = /^(.{2,80}?)\s+ishi(?:ga|ni|ning|da)?(?:\s+(?:bo'yicha|yuzasidan|uchun))?(?=\s|$)/iu.exec(t) || /по\s+делу\s+(.{2,80}?)$/iu.exec(t); return m ? m[1].trim() : null; }
function titleOf(t, reminds) {
  let s = t.replace(/\s+(?:deb|ni)$/iu, '').replace(/^(?:kun\s+tartibi(?:ga|mga)?|jadval(?:ga|imga)?|в\s+(?:план|календарь|расписание))\s+/iu, '').replace(/\s+(?:kun\s+tartibi(?:ga|mga)?|jadval(?:ga|imga)?)$/iu, '');
  if (reminds) s = s.replace(/(ish)(?:im|ni|imni|\s+kerakligini)?$/iu, '$1').replace(/^(?:что\s+)?/iu, '');
  s = s.replace(new RegExp(`(${NOUN.meeting}|${NOUN.hearing}|${NOUN.deadline})$`, 'iu'), m => m.replace(/ni$/iu, ''));
  s = s.replace(/^(?:vazifa|topshiriq|eslatma|задачу|напоминание)\s*[:,]?\s+(?=\S)/iu, '').replace(/^встречу/iu, 'встреча').replace(/\s+/gu, ' ').trim();
  return s ? s[0].toLocaleUpperCase('uz') + s.slice(1) : '';
}
/** The words that tell one row from another: kinds, "bilan" and endings aside. */
function nameOf(t) {
  let s = String(t || '');
  for (const k of Object.keys(NOUN)) s = s.replace(re(NOUN[k], 'giu'), ' ');
  return s.replace(re("ishi(?:ni|ga|ning|da)?|bo'yicha|bilan(?:gi)?|deb|belgila(?:ng)?|vaqti(?:ni)?|с|со|по|делу|на|kuni(?:ga)?", 'giu'), ' ').replace(/\s+/gu, ' ').trim();
}

/** The rows a said thing may be: by its kind, its day and the beginnings of its words. */
function matchRows(cmd, rows) {
  const A = require('../../public/js/uz-alphabet');
  const words = A.fold(cmd.name || '').split(' ').filter(w => w.length > 1).map(w => (w.length > 5 ? w.slice(0, 5) : w));
  return rows.filter(r => r.source === 'agenda' && (!cmd.kind || r.kind === cmd.kind) && (!cmd.fromDate || r.date === cmd.fromDate)
    && words.every(w => A.fold(`${r.title} ${r.matterTitle || ''}`).includes(w)));
}

const TXT = {
  uz: { add: 'Kun tartibiga qo‘shish', move: 'Ko‘chirish', done: 'Bajarildi deb belgilash', none: 'Kun tartibida bunday yozuv topilmadi.' },
  ru: { add: 'Добавить в план дня', move: 'Перенести', done: 'Отметить выполненным', none: 'В плане дня такой записи нет.' },
};

/**
 * Nothing is written here. add: the form filled with what was heard; move and
 * done: the row meant with its new day and time, or the rows to choose from.
 */
async function runAgenda(cmd, { adminId, db, store = null, agenda = null, lang = 'uz', now = today() } = {}) {
  const T = TXT[lang] || TXT.uz;
  if (cmd.action === 'add') {
    let matter = null;
    if (cmd.matter && store) {
      const r = require('../matters/commands').resolveMatter(cmd.matter, (await store.list(adminId)).filter(m => m.status === 'open'));
      matter = r.matter || null;
    }
    return { action: 'add', title: T.add, item: { title: cmd.title, kind: cmd.kind, date: cmd.date, time: cmd.time, matterId: matter ? matter.id : null, matterTitle: matter ? matter.title : null } };
  }
  const plan = agenda || require('../agenda/agenda').createAgenda({ db });
  const back = cmd.action === 'done' ? 30 : 7;
  const rows = matchRows(cmd, await plan.between(adminId, addDays(now, -back), addDays(now, 120), { open: true }));
  if (!rows.length) return { action: cmd.action, none: true, reply: T.none };
  const to = r => (cmd.action === 'move' ? { ...r, date: cmd.date || r.date, time: cmd.time || r.time, was: { date: r.date, time: r.time } } : { ...r, done: true });
  return { action: cmd.action, title: T[cmd.action], items: rows.slice(0, 5).map(to), many: rows.length };
}

module.exports = { parseAgenda, runAgenda, daysIn, timeIn, matchRows, TXT };
