'use strict';

/**
 * Voice commands, level 2 - V1 (2026-10-29, owner; design
 * docs/design/ovozli-buyruqlar-2.md, accepted): one catalogue, read with no
 * AI, for the app's chat and the Ishlar command bar (and, from V5, the bot).
 *
 *   open     go to a page of the app (3.1) - nothing is written
 *   matter   the matter commands of src/matters/commands.js (3.2), unchanged:
 *            their own confirmations and "as heard" checks stay
 *   context  the open answer in the chat (3.3, V4): copy it, its Word file,
 *            attach the chat to a matter, open the attached document's analysis
 *            (the analysis' own cost confirmation stays) - chat only
 *   blocked  payments, deletion, sending to others (3.4): never run by voice;
 *            the card only offers to open the page where it is done by hand
 *
 *   find     (voice agent PR 1) a chat or document by its name, or the search
 *            window with the words - kind `open`; how the app looks - `context`
 *
 * Rules (design §2): `parse` only returns a command with a token, and only
 * `run(token)` acts (one use, 10 minutes, that account; in memory, one Node
 * process). Whether the page runs it at once or waits for [Bajarish] is the
 * register's word (src/voice/actions.js, since 2026-12-24). Anchored, short phrases only
 * (<= 300 chars), in both Latin alphabets (read in the old one) and Russian;
 * a legal question is not a command. In the chat only a spoken text is read
 * as a command (`voice: true`); a typed one stays a question (§9 answer 3).
 */

const matterCommands = require('../matters/commands');

const MAX_LEN = 300;
const TOKEN_TTL_MS = 10 * 60 * 1000;
const pending = new Map(); // token -> { adminId, cmd, at }
const done = new Map(); // token already run -> { adminId, held: codes, at }

const norm = s => require('../../public/js/uz-alphabet').toOld(String(s || ''))
  .toLocaleLowerCase('uz')
  .replace(/[ʻʼ‘’`´]/gu, "'")
  .replace(/[«»"“”„]/gu, '')
  .replace(/\s+/gu, ' ').trim()
  .replace(/[.!?]+$/u, '');

// "och", "oching", "ko'rsat" ... after a page's name (optional)
const OPEN = "(?:\\s+(?:sahifa(?:si|sini)?\\s+)?(?:och|oching|ochib\\s+ber|ko'rsat|ko'rsating|ga\\s+o't|o't))?";

/** 3.1: pages. route: the app's hash route; href: a page of the site. */
const PAGES = [
  { action: 'documents', route: '/hujjatlarim', label: { uz: 'Hujjatlarim', ru: 'Мои документы' },
    re: [new RegExp(`^(?:mening\\s+)?hujjatlarim(?:ni|ga)?${OPEN}$`, 'u'), /^(?:мои\s+документы|открой\s+мои\s+документы)$/u] },
  { action: 'matters', route: '/ishlar', label: { uz: 'Ishlarim', ru: 'Мои дела' },
    re: [new RegExp(`^(?:mening\\s+)?(?:barcha\\s+|ochiq\\s+)?ishlarim(?:ni|ga)?${OPEN}$`, 'u'), /^ishlar\s+ro'yxati$/u, /^(?:мои|все|открытые)\s+дела$/u, /^(?:покажи|открой)\s+(?:мои\s+)?дела$/u] },
  { action: 'analysis', route: '/tahlil', label: { uz: 'Hujjat tahlili', ru: 'Анализ документа' },
    re: [/^hujjat(?:ni)?\s+tahlil(?:i|ini)?(?:\s+(?:qil|qiling|qilish))?$/u, new RegExp(`^hujjat\\s+tahlili(?:ni|ga)?${OPEN}$`, 'u'), /^(?:анализ\s+документа|проанализировать\s+документ)$/u] },
  { action: 'draft_claim', route: '/tayyorlash?type=claim', label: { uz: 'Da’vo arizasi tayyorlash', ru: 'Подготовка иска' },
    re: [/^da'vo\s+ariza(?:si|sini)?\s+(?:tayyorla|tayyorlang|yoz|yozing|yozib\s+ber)$/u, /^(?:подготовь|составь)\s+иск(?:овое\s+заявление)?$/u] },
  { action: 'draft', route: '/tayyorlash', label: { uz: 'Hujjat tayyorlash', ru: 'Подготовка документа' },
    re: [/^(?:hujjat|ariza|shartnoma|ishonchnoma|tilxat|bayonnoma|buyruq\s+loyihasi)(?:ni)?\s+(?:tayyorla|tayyorlang|yoz|yozing|tuz|tuzing)$/u,
      new RegExp(`^hujjat\\s+tayyorlash(?:ni|ga)?${OPEN}$`, 'u'), /^(?:подготовь|составь)\s+(?:документ|договор|заявление|доверенность)$/u] },
  { action: 'tabular', route: '/jadval', label: { uz: 'Jadvalli tahlil', ru: 'Табличный анализ' },
    re: [new RegExp(`^jadvalli\\s+tahlil(?:ni|ga)?${OPEN}$`, 'u'), /^табличный\s+анализ$/u] },
  { action: 'playbook', route: '/playbook', label: { uz: 'Playbook', ru: 'Playbook' },
    re: [new RegExp(`^playbook(?:ni|ga)?${OPEN}$`, 'u'), /^shartnoma(?:ni)?\s+qoidalar(?:im)?\s+bo'yicha\s+tekshir(?:ing)?$/u, /^проверь\s+договор\s+по\s+правилам$/u] },
  { action: 'new_chat', route: '/', label: { uz: 'Yangi suhbat', ru: 'Новый чат' },
    re: [/^yangi\s+(?:suhbat|chat)(?:\s+(?:och|oching|boshla|boshlang))?$/u, /^(?:новый\s+(?:чат|разговор)|начни\s+новый\s+чат)$/u] },
  { action: 'last_chat', route: null, label: { uz: 'Oxirgi suhbat', ru: 'Последний чат' },
    re: [new RegExp(`^oxirgi\\s+(?:suhbat|chat)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:последний\s+чат|открой\s+последний\s+чат)$/u] },
  { action: 'chats', route: '/suhbatlar', label: { uz: 'Suhbatlarim', ru: 'Мои чаты' },
    re: [new RegExp(`^(?:suhbatlarim|suhbatlar\\s+tarixi)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:мои\s+чаты|история\s+чатов)$/u] },
  { action: 'recordings', route: '/yozuvlar', label: { uz: 'Ovozli yozuvlar', ru: 'Записи' },
    re: [new RegExp(`^(?:ovozli\\s+)?yozuvlarim(?:ni|ga)?${OPEN}$`, 'u'), /^мои\s+записи$/u] },
  { action: 'new_recording', route: '/yozuvlar/yangi', label: { uz: 'Yangi ovozli yozuv', ru: 'Новая запись' },
    re: [/^yangi\s+(?:ovozli\s+)?yozuv(?:\s+(?:och|boshla|boshlang))?$/u, /^новая\s+запись$/u] },
  { action: 'team', route: '/jamoa', label: { uz: 'Jamoa (Workspace)', ru: 'Команда (Workspace)' },
    re: [new RegExp(`^(?:jamoa|workspace)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:команда|workspace|открой\s+workspace)$/u] },
  { action: 'attorneys', route: '/advokatlar', label: { uz: 'Advokatlar', ru: 'Адвокаты' },
    re: [new RegExp(`^advokatlar(?:\\s+ro'yxati)?(?:ni|ga)?${OPEN}$`, 'u'), /^(?:адвокаты|список\s+адвокатов)$/u] },
  { action: 'limit', route: '/hisob', label: { uz: 'Limit va hisob', ru: 'Лимит и аккаунт' },
    re: [/^(?:limitim|limit)(?:\s+(?:qancha|qoldi|qancha\s+qoldi))?$/u, /^qancha\s+(?:limit|savol)\s+qoldi$/u, new RegExp(`^(?:hisobim|akkauntim)(?:ni|ga)?${OPEN}$`, 'u'),
      /^(?:мой\s+лимит|сколько\s+осталось|мой\s+аккаунт)$/u] },
  { action: 'plans', href: '/tariflar.html', label: { uz: 'Tariflar', ru: 'Тарифы' },
    re: [new RegExp(`^tariflar(?:ni|ga)?${OPEN}$`, 'u'), /^тарифы$/u] },
  { action: 'adaptive', route: '/moslashish', label: { uz: 'Moslashish', ru: 'Адаптация' },
    re: [new RegExp(`^(?:moslashish|sozlamalar(?:im)?)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:адаптация|настройки)$/u] },
  // voice agent PR 1: the pages that had no phrase. app: in the app only (in the bot a link alone helps nobody)
  { action: 'editor_docs', app: true, route: '/hujjatlarim?muharrir', label: { uz: 'Tahrirdagi hujjatlar', ru: 'Документы в редакторе' },
    re: [new RegExp(`^tahrirdagi(?:lar|\\s+hujjatlar(?:im)?)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?документы\s+в\s+редакторе$/u] },
  { action: 'results', app: true, route: '/hujjatlarim?natijalar', label: { uz: 'Natijalar', ru: 'Результаты' },
    re: [new RegExp(`^(?:mening\\s+)?natijalar(?:im)?(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?(?:мои\s+)?результаты$/u] },
  { action: 'firm_kb', app: true, route: '/firma', label: { uz: 'Firma bazasi', ru: 'База фирмы' },
    re: [new RegExp(`^firma(?:miz)?\\s+bazasi(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?баз[ау]\s+фирмы$/u] },
  { action: 'claim_agent', app: true, route: '/agent/dava', label: { uz: 'Da’vo arizasi agenti', ru: 'Агент искового заявления' },
    re: [new RegExp(`^da'vo\\s+ariza(?:si)?\\s+agenti(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?агент[а]?\s+иска$/u] },
  { action: 'contract_review', app: true, route: '/shartnoma', label: { uz: 'Shartnomani to‘liq tekshirish', ru: 'Полная проверка договора' },
    re: [/^shartnoma(?:ni)?\s+to'liq\s+tekshir(?:ing)?$/u, new RegExp(`^shartnoma(?:ni)?\\s+to'liq\\s+tekshir(?:ish|uv)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:полная\s+проверка\s+договора|проверь\s+договор\s+полностью)$/u] },
  { action: 'skills', app: true, route: '/konikmalar', label: { uz: 'Tayyor buyruqlar', ru: 'Готовые команды' },
    re: [new RegExp(`^tayyor\\s+buyruqlar(?:im)?(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?готовые\s+команды$/u] },
  { action: 'tools', app: true, route: '/asboblar', label: { uz: 'Asboblar', ru: 'Инструменты' },
    re: [new RegExp(`^asboblar(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?инструменты$/u] },
  { action: 'portal', app: true, route: '/portal', label: { uz: 'Yuristdagi ishlarim', ru: 'Мои дела у юриста' },
    re: [new RegExp(`^yurist(?:im)?dagi\\s+ishlarim(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?мои\s+дела\s+у\s+юриста$/u] },
  { action: 'home', app: true, route: '/', label: { uz: 'Bosh sahifa', ru: 'Главная' },
    re: [new RegExp(`^(?:bosh|asosiy)\\s+sahifa(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?главн(?:ая|ую)(?:\s+страниц[ау])?$/u] },
  // staff: not offered to others (command-routes.js); each page checks the account itself too
  { action: 'agenda', app: true, route: '/kun', label: { uz: 'Kun tartibi', ru: 'План дня' }, re: [] },
  { action: 'queue', app: true, staff: true, route: '/navbat', label: { uz: 'Murojaatlar navbati', ru: 'Очередь обращений' }, re: [] },
  { action: 'admin', app: true, staff: true, route: '/boshqaruv', label: { uz: 'Boshqaruv', ru: 'Управление' }, re: [] },
];

/**
 * A page asked for in other words (2026-12-26, owner: "navbatlar ro'yxatini och" -
 * "Такой команды нет"): polite and filling words, "ro'yxati", "sahifasi" and the
 * endings are taken off, and what is left must be a page's name in full. With
 * "och" / "открой" everywhere in the app; the bare name ("navbat") only for the
 * "Buyruq" button, where nothing but a command is said.
 */
const E = '(?:lar)?(?:im|imiz|i|si)?(?:ni|ga|dan)?';
const LOOSE = [
  ['queue', `(?:navbat(?:dagi)?|navbat(?:dagi)?\\s+murojaat|murojaat|murojaatlar\\s+navbat)${E}`, 'очеред[ьи]|(?:очеред[ьи]\\s+)?обращени[яйе]|обращения\\s+в\\s+очереди'],
  ['documents', `(?:hujjat|fayl)(?:lar${E}|ni)`, 'документ(?:ы|ов|ам)|файл(?:ы|ов)'],
  ['matters', `ishlar${E}`, 'дела|дел|делам'],
  ['chats', `(?:suhbat|chat)(?:lar)?${E}`, 'чат(?:ы|ов|ам)|переписк[ау]'],
  ['recordings', `(?:ovozli\\s+)?yozuvlar${E}`, 'запис(?:и|ей|ям)'],
  ['results', `natija${E}`, 'результат(?:ы|ов|ам)'],
  ['limit', `(?:hisob|akkaunt|profil)${E}`, 'аккаунт|профиль|(?:личный\\s+)?кабинет|лимит'],
  ['plans', `tarif${E}`, 'тариф(?:ы|ов|ам)'],
  ['team', `(?:jamoa|workspace)${E}`, 'команд[ау]'],
  ['attorneys', `(?:advokat|yurist)lar${E}`, '(?:адвокат|юрист)(?:ы|ов|ам)'],
  ['tools', `(?:asbob|vosita)${E}`, 'инструмент(?:ы|ов|ам)'],
  ['skills', `(?:tayyor\\s+buyruq|ko'nikma)${E}`, 'готовы[ех]\\s+команд[ы]?'],
  ['adaptive', `sozlama${E}`, 'настройк[иа]|настроек'],
  ['tabular', `(?:jadval|hujjatlarni\\s+solishtirish)${E}`, 'таблиц[аыу]|сравнени[ея]\\s+документов'],
  ['analysis', `(?:hujjat\\s+)?tahlil${E}`, 'анализ(?:\\s+документ(?:а|ов))?'],
  ['draft', `(?:hujjat\\s+)?tayyorlash(?:ni|ga)?`, 'подготовк[ау](?:\\s+документ(?:а|ов))?'],
  ['firm_kb', `(?:firma\\s+)?baza${E}`, 'баз[ау]'],
  ['home', '(?:bosh|asosiy)(?:ga)?', 'главн(?:ая|ую)'],
  ['admin', `(?:boshqaruv(?:\\s+panel)?|admin(?:\\s+panel)?|admin)${E}`, 'управлени[ея]|админк[ау]|админ-?панель'],
].map(([action, uz, ru]) => ({ action, re: new RegExp(`^(?:${uz}|${ru})$`, 'u') }));
const VERB_UZ = /\s+(?:och|oching|ochib\s+ber(?:ing)?|ko'rsat|ko'rsating|ko'rsatib\s+ber(?:ing)?|o't|o'ting|o'tkaz|kir|kiring|qayt|qayting)$/u;
const VERB_RU = /^(?:открой(?:те)?|открыть|покажи(?:те)?|показать|перейди(?:те)?|перейти|зайди|вернись)\s+(?:(?:в|на|к|ко)\s+)?/u;
const POLITE = /^(?:(?:iltimos|menga|endi|hozir|qani|пожалуйста|мне)[\s,]+)+|[\s,]+(?:iltimos|пожалуйста)$/gu;
/** { page, bare } - the page of PAGES a said text names, or null. */
function loosePage(t, { bare = false } = {}) {
  const asked = t.replace(POLITE, '').trim();
  const said = asked.replace(VERB_UZ, '').replace(VERB_RU, '');
  const verb = said !== asked;
  if (!verb && !bare) return null;
  const name = said.replace(/^(?:(?:mening|barcha|hamma|butun|мои|мой|мою|все|всех|моих)\s+)+/u, '')
    .replace(/^(?:список|раздел|страниц[ау])\s+/u, '')
    .replace(/\s+(?:ro'yxat|sahifa|bo'lim|oyna)(?:i|si)?(?:ni|ga)?$/u, '').trim();
  const hit = LOOSE.find(x => x.re.test(name));
  return hit ? { page: PAGES.find(p => p.action === hit.action), bare: !verb } : null;
}

/**
 * Voice agent PR 1: find by name (src/search/routes.js: names only, no AI).
 * One match opens; several, or none, open the search window with the words.
 */
const OPEN_IT = "(?:och|oching|ochib\\s+ber|ko'rsat|ko'rsating|top|toping)";
const FINDS = [
  { action: 'find_chat', kinds: ['chat'], fallback: '/suhbatlar', label: { uz: 'Suhbat', ru: 'Чат' },
    re: [new RegExp(`^(.{2,80}?)\\s+(?:haqidagi|to'g'risidagi|bo'yicha|nomli|degan)\\s+(?:suhbat|chat)(?:ni|ga)?\\s+${OPEN_IT}$`, 'u'),
      new RegExp(`^(.{2,80}?)\\s+suhbati(?:ni|ga)?\\s+${OPEN_IT}$`, 'u'), /^(?:открой|найди)\s+чат\s+(?:про\s+|об?\s+)?(.{2,80})$/u] },
  { action: 'find_editor', kinds: ['editor'], fallback: '/hujjatlarim?muharrir', label: { uz: 'Muharrirdagi hujjat', ru: 'Документ в редакторе' },
    re: [/^(.{2,80}?)(?:sini|ni)?\s+muharrirda\s+(?:och|oching|ochib\s+ber)$/u, /^открой\s+в\s+редакторе\s+(.{2,80})$/u] },
  { action: 'find_doc', kinds: ['doc', 'editor'], fallback: '/hujjatlarim', label: { uz: 'Hujjat', ru: 'Документ' },
    re: [new RegExp(`^(.{2,80}?)\\s+(?:haqidagi|nomli|degan)\\s+hujjat(?:ni|ga)?\\s+${OPEN_IT}$`, 'u'),
      new RegExp(`^(.{2,80}?)\\s+hujjati(?:ni|ga)?\\s+${OPEN_IT}$`, 'u'), /^(?:открой|найди)\s+документ\s+(.{2,80})$/u] },
  { action: 'find', kinds: null, fallback: '/', label: { uz: 'Qidirish', ru: 'Поиск' },
    re: [/^(.{2,80}?)\s+deb\s+(?:qidir|qidiring|izla|izlang)$/u, /^(?:qidir|izla)\s*[:,]\s*(.{2,80})$/u, /^(?:найди|поиск)\s*[:,]\s*(.{2,80})$/u] },
];
/** The "Buyruq" button only: "laylo kelishuvini och", "laylo hujjati" - whatever it is, by its name. */
const FIND_ANY = [new RegExp(`^(.{2,60}?)(?:(?:s?i)?ni)?\\s+(?:${OPEN_IT.slice(3, -1)}|topib\\s+ber(?:ing)?|qidir|qidiring|izla|izlang)$`, 'u'),
  /^(.{2,60}?)\s+(?:hujjat|fayl|suhbat|chat)i(?:ni)?$/u, /^(?:открой|открыть|найди|найти|покажи)\s+(.{2,60})$/u];
// "shu hujjatni muharrirda och", "javobni ...": what is on the screen, not a name
const NOT_A_NAME = /^(?:shu|bu|ushbu|hozirgi|oxirgi|yangi|natija|javob|hujjat|shartnoma|этот|это|последний|новый)(?:\s|$)/u;

/** 3.3 (V4): actions on the open chat - only in the chat, only spoken. */
const CONTEXT = [
  { action: 'copy_answer', label: { uz: 'Javobni nusxalash', ru: 'Скопировать ответ' },
    re: [/^(?:shu\s+)?javob(?:ni)?\s+(?:nusxala|nusxalang|nusxa\s+ol|nusxa\s+oling|kopiya\s+qil)$/u, /^(?:скопируй|копируй)\s+(?:этот\s+)?ответ$/u] },
  { action: 'word_answer', label: { uz: 'Javobni Word’ga yuklash', ru: 'Скачать ответ в Word' },
    re: [/^(?:shu\s+)?(?:javob(?:ni)?\s+)?word(?:ga|'ga)?\s+(?:yukla|yuklang|yuklab\s+ol|yuklab\s+ber|saqla|saqlang)$/u, /^(?:shu\s+)?javob(?:ni)?\s+(?:yukla|yuklang|yuklab\s+ol|yuklab\s+ber)$/u,
      /^(?:скачай|сохрани)\s+(?:этот\s+)?(?:ответ\s+)?(?:в\s+)?word$/u, /^скачай\s+(?:этот\s+)?ответ$/u] },
  { action: 'attach_matter', label: { uz: 'Suhbatni ishga biriktirish', ru: 'Прикрепить чат к делу' }, matter: true,
    re: [/^(?:shu\s+)?suhbat(?:ni)?\s+([^:]{2,120}?)\s+ishiga\s+(?:biriktir|biriktiring|qo'sh|qo'shing|saqla|saqlang)$/u,
      /^(?:shu\s+)?suhbat(?:ni)?\s+ish(?:ga|lar(?:im)?ga)\s+(?:biriktir|biriktiring|qo'sh|qo'shing|saqla|saqlang)$/u,
      /^(?:прикрепи|добавь|сохрани)\s+(?:этот\s+)?чат\s+(?:к\s+делу|в\s+дело)(?:\s+(.{2,120}))?$/u] },
  { action: 'analyze_doc', label: { uz: 'Shu hujjatni tahlil qilish', ru: 'Анализ этого документа' },
    re: [/^shu\s+hujjat(?:ni)?\s+(?:tahlil\s+qil|tahlil\s+qiling|tahlil\s+qilib\s+ber|tekshir|tekshiring)$/u, /^(?:проанализируй|проверь)\s+этот\s+документ$/u] },
];

/** Voice agent PR 1: how the app looks - done by the page (J.voiceUi), wherever it was said in the app. */
const UI = [
  { action: 'theme_dark', label: { uz: 'Tungi ko‘rinish', ru: 'Тёмная тема' },
    re: [/^(?:tungi|qorong'i|qora)\s+(?:rejim|ko'rinish)(?:ni|ga)?(?:\s+(?:yoq|yoqing|o't|o'tkaz|qo'y))?$/u, /^(?:включи\s+)?(?:т[её]мн(?:ая|ую)\s+тем[ау]|ночной\s+режим)$/u] },
  { action: 'theme_light', label: { uz: 'Yorug‘ ko‘rinish', ru: 'Светлая тема' },
    re: [/^(?:kunduzgi|yorug'|oq)\s+(?:rejim|ko'rinish)(?:ni|ga)?(?:\s+(?:yoq|yoqing|o't|o'tkaz|qo'y))?$/u, /^tungi\s+rejim(?:ni)?\s+o'chir(?:ing)?$/u, /^(?:включи\s+)?(?:светл(?:ая|ую)\s+тем[ау]|дневной\s+режим)$/u] },
];

/**
 * Moving about, said in passing (2026-12-25, owner: "“Orqaga qayt” buyrug'ini tanimadi").
 * Done by the page like the theme. leaves: the page is left or loaded again, so
 * a draft waits for [Bajarish] (public/app/command.js).
 */
const to = "(?:ga|cha(?:ga)?)?(?:\\s+(?:o't|o'ting|o'tkaz|o'tkazing|o'zgartir|o'zgartiring|almashtir|almashtiring|qil|qiling|qo'y))?";
const lang2 = (uz, ru) => [new RegExp(`^(?:til(?:ni)?\\s+)?${uz}(?:\\s+til(?:i|ini)?)?${to}$`, 'u'), new RegExp(`^(?:(?:переключи|смени|поменяй|сделай|включи)(?:\\s+язык)?(?:\\s+на)?\\s+)?(?:${ru})(?:\\s+язык)?$`, 'u')];
UI.push(
  { action: 'back', leaves: true, label: { uz: 'Orqaga', ru: 'Назад' },
    re: [/^(?:(?:bitta|bir)\s+)?(?:orqaga|ortga)(?:\s+(?:qayt|qayting|qaytar|qaytaring|yur|yuring|o't))?$/u, /^(?:oldingi|avvalgi)\s+sahifa(?:ga)?(?:\s+(?:qayt|qayting|o't|och|oching))?$/u, /^(?:вернись|вернуться|верни|иди)?\s*назад$/u, /^(?:вернись|(?:на\s+)?предыдущ(?:ая|ую)\s+страниц[ау])$/u] },
  { action: 'refresh', leaves: true, label: { uz: 'Sahifani yangilash', ru: 'Обновить страницу' },
    re: [/^sahifa(?:ni)?\s+(?:yangila|yangilang|qayta\s+yukla)$/u, /^(?:обнови|перезагрузи)\s+страницу$/u] },
  { action: 'lang_uz', leaves: true, label: { uz: 'O‘zbek tili', ru: 'Узбекский язык' }, re: lang2("o'zbek", 'узбекский|узбекском|по-узбекски') },
  { action: 'lang_ru', leaves: true, label: { uz: 'Rus tili', ru: 'Русский язык' }, re: lang2('rus', 'русский|русском|по-русски') },
  { action: 'lang_en', leaves: true, label: { uz: 'Ingliz tili', ru: 'Английский язык' }, re: lang2('ingliz', 'английский|английском|по-английски') },
  { action: 'scroll_down', label: { uz: 'Pastga', ru: 'Вниз' }, re: [/^(?:sahifa(?:ni)?\s+)?past(?:ga|roqqa)(?:\s+(?:tush|tushing|tushir|o't))?$/u, /^(?:листай\s+|прокрути\s+)?(?:вниз|ниже)$/u] },
  { action: 'scroll_up', label: { uz: 'Yuqoriga', ru: 'Вверх' }, re: [/^(?:sahifa(?:ni)?\s+)?(?:yuqori|tepa)(?:ga|roqqa)(?:\s+(?:chiq|chiqing|chiqar|o't))?$/u, /^(?:листай\s+|прокрути\s+)?(?:вверх|выше)$/u] },
  { action: 'search', label: { uz: 'Qidiruv', ru: 'Поиск' }, re: [new RegExp(`^qidir(?:uv|ish)(?:ni|ga)?${OPEN}$`, 'u'), /^(?:открой\s+)?поиск$/u] },
);

/** The documents' names (2026-12-26, owner): proposals to look over, nothing is renamed by speaking (public/app/names.js). */
UI.push({ action: 'names_tidy', label: { uz: 'Hujjat nomlarini tartiblash', ru: 'Упорядочить названия документов' },
  re: [/^(?:(?:mening|barcha|hamma)\s+)?(?:hujjat|fayl)(?:lar)?(?:im|imiz)?(?:ni|ning)?(?:\s+nom(?:lar)?(?:i|im|ini|ni|imni)?)?\s+(?:tartibga\s+(?:keltir|sol)(?:ing|ib\s+ber(?:ing)?)?|tartibla(?:ng)?|tozala(?:ng)?|to'g'irla(?:ng)?|to'g'rila(?:ng)?)$/u,
    /^nomlarni\s+tartib(?:ga\s+keltir|la)$/u, /^(?:приведи\s+в\s+порядок|упорядочи|исправь)\s+(?:названия|имена)(?:\s+(?:документов|файлов))?$/u, /^приведи\s+(?:названия|имена)\s+(?:документов\s+|файлов\s+)?в\s+порядок$/u] });

/** "Laylo hujjatini Kelishuv 2026 deb nomla": the document by its name, the new one with the person's own letters. */
const RENAME = [/^(.{2,80}?)\s+(?:hujjat|fayl)i?(?:ni|ning|ini|ining)?(?:\s+nom(?:i|ini|ni))?\s+(.{2,120}?)\s+(?:deb\s+(?:nomla(?:ng)?|ata(?:ng)?|o'zgartir(?:ing)?|yoz(?:ing)?|qo'y(?:ing)?)|ga\s+o'zgartir(?:ing)?)$/iu,
  /^(.{2,80}?)\s+(?:nomini|nomi)\s+(.{2,120}?)\s+deb\s+(?:o'zgartir(?:ing)?|nomla(?:ng)?|qo'y(?:ing)?)$/iu,
  /^(?:переименуй|назови)\s+(?:документ|файл)\s+(.{2,80}?)\s+(?:в|как)\s+(.{2,120})$/iu];
function renameCommand(raw, L) {
  const said = require('../../public/js/uz-alphabet').toOld(String(raw)).replace(/[ʻʼ‘’`´]/gu, "'").replace(/[«»"“”„]/gu, '').replace(/\s+/gu, ' ').trim().replace(/[.!?]+$/u, '');
  for (const re of RENAME) {
    const m = re.exec(said);
    if (!m || NOT_A_NAME.test(m[1].toLocaleLowerCase('uz'))) continue;
    const label = L === 'ru' ? 'Переименовать' : 'Nomini o‘zgartirish';
    return { kind: 'open', action: 'rename_doc', q: norm(m[1]), to: m[2].trim(), kinds: ['doc', 'editor'], route: '/hujjatlarim', href: null, label: `${label}: «${m[2].trim()}»`, name: m[2].trim(), lang: L };
  }
  return null;
}

/** 3.4: never by voice - the card offers the page where it is done by hand. */
const BLOCKED = [
  { action: 'delete_account', route: '/hisob', re: [/^(?:akkaunt(?:im)?|hisob(?:im)?)(?:ni)?\s+(?:o'chir|o'chiring|o'chirib\s+tashla)$/u, /^удали(?:ть)?\s+(?:мой\s+)?аккаунт$/u] },
  { action: 'delete_documents', route: '/hujjatlarim', re: [/^(?:barcha\s+)?(?:hujjat|hujjatlar|hujjatlarim)(?:ni)?\s+(?:o'chir|o'chiring|o'chirib\s+tashla)$/u, /^удали(?:ть)?\s+(?:все\s+)?(?:мои\s+)?документы$/u] },
  { action: 'delete_chats', route: '/suhbatlar', re: [/^(?:barcha\s+)?(?:suhbat|suhbatlar|suhbatlarim)(?:ni)?\s+(?:o'chir|o'chiring|o'chirib\s+tashla)$/u, /^удали(?:ть)?\s+(?:все\s+)?(?:чаты|чат)$/u] },
  { action: 'pay', href: '/tariflar.html', re: [/^(?:tarif|obuna|gold|silver|platinum)(?:ni)?\s+(?:sotib\s+ol|oling|ol|to'la|to'lang|ula|ulang)$/u, /^(?:to'lov\s+qil|pul\s+to'la)$/u, /^(?:купи(?:ть)?|оплати(?:ть)?)\s+(?:тариф|подписку)$/u] },
  { action: 'send', route: '/', re: [/^(?:telegram(?:im)?|advokat|yurist)(?:ga)?\s+yubor(?:ing)?$/u, /^(?:отправь|перешли)\s+(?:в\s+telegram|адвокату|юристу)$/u] },
];

/** The site path of an open / blocked command: the app's hash route, or a page (V5: Telegram links). */
function appPath(cmd) {
  if (!cmd) return null;
  if (cmd.href) return cmd.href;
  if (cmd.action === 'last_chat') return '/app/#/suhbatlar';
  return `/app/#${cmd.route || '/'}`;
}

const lang = text => (/[Ѐ-ӿ]/u.test(String(text || '')) ? 'ru' : 'uz');
const TEXTS = {
  uz: { open: l => `Ochish: ${l}`, blocked: "Bu amal ovoz bilan bajarilmaydi — sahifani ochaymi?", gone: "Buyruq eskirgan — qaytadan ayting." },
  ru: { open: l => `Открыть: ${l}`, blocked: 'Это действие голосом не выполняется — открыть страницу?', gone: 'Команда устарела — скажите ещё раз.' },
};

/**
 * The command a text is, or null. place: 'chat' | 'matters' | 'button' (the
 * "Buyruq" button of every page: said or typed there) | 'telegram';
 * in the chat only a spoken text counts (voice: true). In Telegram (V5) the
 * bot answers open and blocked commands with a link (`appPath`); matter
 * commands keep their own path there (src/matters/commands.js).
 */
function parse(text, opts = {}) {
  const cmd = parseLatin(text, opts);
  if (cmd || !/[\u0400-\u04FF]/u.test(String(text || ''))) return cmd;
  // Uzbek speech is often written down in Cyrillic when the page is Russian: read once more in Latin letters
  return parseLatin(require('../drafting/doc-layout').cyrToLat(String(text)), opts);
}
function parseLatin(text, { place = 'chat', voice = false } = {}) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > MAX_LEN) return null;
  if (place === 'chat' && !voice) return null;
  const t = norm(raw), L = lang(raw);
  for (const p of PAGES) {
    if (p.app && place === 'telegram') continue;
    if (p.re.some(re => re.test(t))) return { kind: 'open', action: p.action, route: p.route || null, href: p.href || null, label: TEXTS[L].open(p.label[L] || p.label.uz), name: p.label[L] || p.label.uz, lang: L };
  }
  if (place !== 'telegram') {
    for (const u of UI) {
      if (u.re.some(re => re.test(t))) return { kind: 'context', action: u.action, label: u.label[L] || u.label.uz, name: u.label[L] || u.label.uz, leaves: !!u.leaves, lang: L };
    }
  }
  if (place === 'chat' || place === 'button') {
    for (const c of CONTEXT) {
      for (const re of c.re) {
        const m = re.exec(t);
        if (!m) continue;
        const matter = c.matter && m[1] ? require('../../public/js/uz-alphabet').toOld(m[1]).trim() : null;
        const label = c.label[L] || c.label.uz;
        return { kind: 'context', action: c.action, matter, label: matter ? `${label}: «${matter}»` : label, lang: L };
      }
    }
  }
  for (const b of BLOCKED) {
    if (b.re.some(re => re.test(t))) return { kind: 'blocked', action: b.action, route: b.route || null, href: b.href || null, label: TEXTS[L].blocked, lang: L };
  }
  const m = matterCommands.parseCommand(raw);
  if (m) return { kind: 'matter', action: m.action, args: m, label: matterLabel(m, L), name: m.title || m.matter || '', lang: L };
  const plan = place !== 'telegram' ? renameCommand(raw, L) || agendaCommand(raw, L) : null;
  if (plan) return plan;
  const said = place !== 'telegram' ? loosePage(t, { bare: place === 'button' }) : null;
  if (said) {
    const p = said.page, name = p.label[L] || p.label.uz;
    return { kind: 'open', action: p.action, route: p.route || null, href: p.href || null, label: TEXTS[L].open(name), name, staff: !!p.staff, bare: said.bare, lang: L };
  }
  if (place !== 'telegram') {
    for (const f of FINDS) {
      for (const re of f.re) {
        const x = re.exec(t);
        const q = x && x[1].trim();
        if (!q || q.length < 2 || NOT_A_NAME.test(q)) continue;
        return { kind: 'open', action: f.action, q, kinds: f.kinds, route: f.fallback, href: null, label: `${f.label[L] || f.label.uz}: «${q}»`, name: q, lang: L };
      }
    }
  }
  if (place === 'button' && t.split(' ').length <= 7) {
    const f = FINDS.find(x => x.action === 'find');
    for (const re of FIND_ANY) {
      const q = (re.exec(t.replace(POLITE, '').trim()) || [])[1];
      if (!q || q.trim().length < 2 || NOT_A_NAME.test(q)) continue;
      return { kind: 'open', action: 'find', q: q.trim(), kinds: null, route: f.fallback, href: null, label: `${f.label[L] || f.label.uz}: «${q.trim()}»`, name: q.trim(), lang: L };
    }
  }
  return null;
}

/** The day's plan (agenda-commands.js): what there is opens as a page; a change comes back as a filled form. */
function agendaCommand(raw, L) {
  const agenda = require('./agenda-commands');
  const a = agenda.parseAgenda(raw);
  if (!a) return null;
  if (a.action === 'show') {
    const { today, addDays } = require('../agenda/agenda');
    const t = today(), months = L === 'ru' ? ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'] : ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const day = `${+a.date.slice(8)}${L === 'ru' ? ' ' : '-'}${months[a.date.slice(5, 7) - 1]}`;
    const near = a.date === t ? (L === 'ru' ? 'Сегодня' : 'Bugun') : a.date === addDays(t, 1) ? (L === 'ru' ? 'Завтра' : 'Ertaga') : '';
    const name = a.days > 1 ? (L === 'ru' ? 'План на неделю' : 'Haftalik ishlar') : (near ? `${near}, ${day}` : day);
    return { kind: 'open', action: 'agenda', route: `/kun?d=${a.date}${a.days > 1 ? `&n=${a.days}` : ''}${a.only ? `&k=${a.only}` : ''}`, href: null, label: TEXTS[L].open(name), name, lang: L };
  }
  // taken off by hand only: the day opens, the row is there
  if (a.action === 'drop') return { kind: 'blocked', action: 'delete_plan', route: `/kun?d=${a.date}`, href: null, label: TEXTS[L].blocked, lang: L };
  return { kind: 'agenda', action: a.action, args: a, label: agenda.TXT[L][a.action], name: a.title || a.name || '', lang: L };
}

/**
 * A name among the account's own things: { item } when exactly one fits,
 * else { find, many, items }: the words for the search window, and up to five
 * to choose from by number. Said words carry
 * endings the titles do not ("pudratchining"), so a miss is tried once more
 * by the words' beginnings.
 */
async function findByName(cmd, { adminId, db, search = null }) {
  if (String(process.env.SEARCH || '').toLowerCase() === 'off' || !(db || search)) return { route: cmd.route };
  const look = search || require('../search/routes').createSearch({ db }).search;
  const stem = cmd.q.split(' ').map(w => (w.length > 6 ? w.slice(0, 5) : w)).join(' ');
  for (const q of [...new Set([cmd.q, stem])]) {
    const all = (await look(adminId, q)).items;
    const items = cmd.kinds ? all.filter(x => cmd.kinds.includes(x.kind)) : all;
    if (items.length === 1) return { item: { kind: items[0].kind, id: items[0].id, title: items[0].title, meta: items[0].meta || null } };
    if (items.length) return { find: q, many: items.length, items: items.slice(0, 5).map(x => ({ kind: x.kind, id: x.id, title: x.title, meta: x.meta || null })) };
  }
  return { find: cmd.q, many: 0 };
}

function matterLabel(m, L) {
  const ru = L === 'ru';
  switch (m.action) {
    case 'list': return ru ? 'Открыть: Мои дела' : 'Ochish: Ishlarim';
    case 'create': return m.title ? (ru ? `Новое дело: «${m.title}»` : `Yangi ish: «${m.title}»`) : (ru ? 'Новое дело' : 'Yangi ish');
    case 'note': return ru ? `Заметка${m.matter ? ` в дело «${m.matter}»` : ''}: «${m.text}»` : `Yozuv${m.matter ? ` «${m.matter}» ishiga` : ''}: «${m.text}»`;
    case 'show': return ru ? `Открыть дело «${m.matter}»` : `«${m.matter}» ishini ochish`;
    case 'close': return ru ? `Закрыть дело «${m.matter}»` : `«${m.matter}» ishini yopish`;
    case 'reopen': return ru ? `Снова открыть дело «${m.matter}»` : `«${m.matter}» ishini qayta ochish`;
    default: return m.action;
  }
}

function sweep(now = Date.now()) {
  for (const m of [pending, done]) for (const [k, v] of m) if (now - v.at > TOKEN_TTL_MS) m.delete(k);
}

/** The codes of a command already run by this account, once (it was taken back, or was a question after all). */
function takeDone(token, adminId, now = Date.now()) {
  sweep(now);
  const d = done.get(String(token || ''));
  if (!d || d.adminId !== Number(adminId)) return null;
  done.delete(String(token));
  return d.held;
}

/** A parsed command kept for this account until it is run (or 10 minutes pass). */
function issue(cmd, adminId, now = Date.now(), { place = 'chat', via = 'voice' } = {}) {
  sweep(now);
  const token = require('crypto').randomBytes(16).toString('base64url');
  pending.set(token, { adminId: Number(adminId), cmd, place, via, at: now });
  return token;
}

/** What a token holds for this account, without using it (V5: the event of a run, a cancel, a question). */
function peek(token, adminId, now = Date.now()) {
  sweep(now);
  const p = pending.get(String(token || ''));
  return p && p.adminId === Number(adminId) ? { kind: p.cmd.kind, action: p.cmd.action, lang: p.cmd.lang, place: p.place, via: p.via } : null;
}

/** The card was cancelled or sent as a question: the token is dropped. */
function drop(token, adminId) {
  const p = pending.get(String(token || ''));
  if (p && p.adminId === Number(adminId)) pending.delete(String(token));
}

/**
 * Run a parsed command by its token. open: where to go; blocked: the page
 * only; matter: src/matters/commands.js as a spoken command (its writes are
 * shown as heard and wait for their own confirmation).
 */
async function run(token, { adminId, store = null, db = null, search = null, lastMatterId = null, matterId = null, context = null, now = Date.now() } = {}) {
  sweep(now);
  const p = pending.get(String(token || ''));
  if (!p || p.adminId !== Number(adminId)) return { ok: false, status: 410, error: 'gone', message: TEXTS.uz.gone };
  pending.delete(String(token));
  // kept as codes for 10 minutes more: "Orqaga" and "Savol sifatida yuborish" after a run are counted too
  done.set(String(token), { adminId: p.adminId, held: { kind: p.cmd.kind, action: p.cmd.action, lang: p.cmd.lang, place: p.place, via: p.via }, at: now });
  const { cmd } = p;
  if (cmd.kind === 'open' && cmd.q) return { ok: true, kind: 'open', action: cmd.action, route: null, href: null, ...(cmd.to ? { rename: cmd.to } : {}), ...(await findByName(cmd, { adminId, db, search })) };
  if (cmd.kind === 'open' || cmd.kind === 'blocked') {
    let route = cmd.route;
    if (cmd.action === 'last_chat' && db) {
      const r = (await db.query('SELECT id FROM ai_chat_sessions WHERE admin_id = $1 ORDER BY updated_at DESC LIMIT 1', [adminId])).rows[0];
      route = r ? `/c/${r.id}` : '/suhbatlar';
    }
    return { ok: true, kind: cmd.kind, action: cmd.action, route: route || null, href: cmd.href || null };
  }
  if (cmd.kind === 'context') {
    // copy, Word and the analysis are done by the page (it holds the answer and the document)
    if (cmd.action !== 'attach_matter') return { ok: true, kind: 'context', action: cmd.action };
    const chatId = Number(context && context.chatId);
    if (!store || !Number.isInteger(chatId) || chatId <= 0) return { ok: true, kind: 'context', action: 'attach_matter', needsPick: true };
    if (!cmd.matter) return { ok: true, kind: 'context', action: 'attach_matter', needsPick: true };
    const all = (await store.list(adminId)).filter(m => m.status === 'open');
    const r = matterCommands.resolveMatter(cmd.matter, all);
    if (r.none || r.many) return { ok: true, kind: 'context', action: 'attach_matter', needsPick: true, many: (r.many || []).map(m => ({ id: m.id, title: m.title })) };
    const item = await store.addItem(r.matter.id, adminId, { kind: 'chat', ref: chatId, title: String((context && context.title) || '').slice(0, 240) || undefined });
    if (!item) return { ok: true, kind: 'context', action: 'attach_matter', needsPick: true };
    return { ok: true, kind: 'context', action: 'attach_matter', matterId: r.matter.id, matterTitle: r.matter.title };
  }
  if (cmd.kind === 'agenda') return { ok: true, kind: 'agenda', ...(await require('./agenda-commands').runAgenda(cmd.args, { adminId, db, store, lang: cmd.lang })) };
  if (cmd.kind === 'matter') {
    if (!store) return { ok: false, status: 503, error: 'matters_unavailable' };
    // several matters under the said name: the page asks which, and runs the same command again for the one picked
    const args = matterId ? { ...cmd.args, matterId: String(matterId) } : cmd.args;
    const out = await matterCommands.runCommand(args, { adminId, store, lang: cmd.lang, lastId: lastMatterId, voice: true });
    const again = out && out.action === 'matter_ambiguous' ? { again: issue(cmd, adminId, now, { place: p.place, via: p.via }) } : {};
    return { ok: true, kind: 'matter', action: cmd.action, ...out, ...again };
  }
  return { ok: false, status: 400, error: 'unknown' };
}

module.exports = { PAGES, FINDS, UI, CONTEXT, BLOCKED, MAX_LEN, TOKEN_TTL_MS, parse, issue, peek, drop, takeDone, run, norm, appPath, _pending: pending };
