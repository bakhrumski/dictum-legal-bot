/**
 * The editor's error messages in the person's language (2026-12-14 audit, item 19).
 *
 * The editor's server answers with Uzbek messages ("Hujjat bo'sh.", "Fayl tanlanmadi." …). The page shows
 * a reply's `message` as it is (core.js J.errMsg), so a person who reads the site in Russian saw Uzbek.
 * The page now says its language in every request (core.js J.api: header X-Lang). For "ru" this
 * middleware puts the Russian text in place of a known Uzbek message before the reply leaves; anything it
 * does not know is left as it was, so no message is ever lost. Uzbek stays the default.
 *
 * Mounted on /api/editor and /api/draft/ai-generate (src/api/server.js). It changes only `message` (and an
 * `error` that is a sentence rather than a code); the codes the page acts on stay the same.
 */
'use strict';

const RU = new Map([
  ["Tekshiriladigan matn yo'q: qolgan xatboshilar AI'ga yuborilmaydi (rekvizitlar yoki juda uzun xatboshi).", 'Нечего проверять: остальные абзацы не отправляются в ИИ (реквизиты или слишком длинный абзац).'],
  ["Hujjat hajmi o'zgardi — narx yangilandi. Yangi narxni ko'rib, yana bosing.", 'Объём документа изменился — цена обновлена. Посмотрите новую цену и нажмите ещё раз.'],
  // access / store / sharing / comments / hide list
  ["Bu hujjatda bunga ruxsatingiz yo'q.", 'В этом документе у вас нет на это права.'],
  ["Hujjat juda katta (2 MB dan ortiq).", 'Документ слишком большой (больше 2 МБ).'],
  ["Hujjat boshqa oynada o'zgartirilgan.", 'Документ изменён в другом окне.'],
  ["Havola eskirgan yoki bekor qilingan. Hujjat egasidan yangisini so'rang.", 'Ссылка устарела или отменена. Попросите у владельца документа новую.'],
  ["Izoh bo'sh.", 'Комментарий пустой.'],
  ["Faqat o'z izohingizni tahrirlaysiz.", 'Можно изменить только свой комментарий.'],
  ['Javob emas, izohning o‘zi hal qilinadi.', 'Решённым отмечается сам комментарий, а не ответ.'],
  ["Faqat o'z izohingizni o'chirasiz.", 'Можно удалить только свой комментарий.'],
  ["So'zni ro'yxatdan faqat hujjat egasi olib tashlaydi.", 'Убрать слово из списка может только владелец документа.'],
  // routes
  ['Fayl 20 MB dan katta.', 'Файл больше 20 МБ.'],
  ['Fayl tanlanmadi.', 'Файл не выбран.'],
  ['Word (.docx), PDF yoki .txt fayl kerak.', 'Нужен файл Word (.docx), PDF или .txt.'],
  ["Word (.docx), PDF yoki .txt fayl kerak. Eski .doc faylni Word'da .docx qilib saqlang.", 'Нужен файл Word (.docx), PDF или .txt. Старый файл .doc сохраните в Word как .docx.'],
  ["Bu faylda matn qatlami yo'q (skan). Avval «Hujjatlarim»da OCR qiling, keyin muharrirda oching.", 'В этом файле нет текстового слоя (скан). Сначала распознайте его в «Hujjatlarim», затем откройте в редакторе.'],
  ["Faylni o'qib bo'lmadi — u buzilgan bo'lishi mumkin.", 'Не удалось прочитать файл — возможно, он повреждён.'],
  ['Jonli aloqa uzildi — sahifani yangilang.', 'Живая связь прервалась — обновите страницу.'],
  ['on: true yoki false.', 'on: true или false.'],
  ['add yoki remove kerak.', 'Нужно add или remove.'],
  ['Hujjat PDF uchun juda katta. Word (.docx) sifatida yuklab oling yoki chop etish oynasidan saqlang.', 'Документ слишком большой для PDF. Скачайте его как Word (.docx) или сохраните через окно печати.'],
  ["Hozir PDF tayyorlanmoqda, birozdan keyin qayta urinib ko'ring.", 'Сейчас готовится PDF, попробуйте чуть позже.'],
  ["PDF tayyorlab bo'lmadi. Word (.docx) sifatida yuklab oling yoki chop etish oynasidan saqlang.", 'Не удалось подготовить PDF. Скачайте документ как Word (.docx) или сохраните через окно печати.'],
  // AI analysis, spelling, side chat
  ["Tahlil bajarilmadi — birlik qaytarildi. Qayta urinib ko'ring.", 'Анализ не выполнен — единица возвращена. Попробуйте ещё раз.'],
  ["Hujjat bo'sh — tahlil qilinadigan matn yo'q.", 'Документ пуст — анализировать нечего.'],
  ["Maxfiylik qoidalarini qo'llab bo'lmadi — hujjat yuborilmadi, birlik qaytarildi.", 'Не удалось применить правила конфиденциальности — документ не отправлен, единица возвращена.'],
  ["AI javobini o'qib bo'lmadi — birlik qaytarildi. Qayta urinib ko'ring.", 'Не удалось прочитать ответ ИИ — единица возвращена. Попробуйте ещё раз.'],
  ["Normalarni tekshirib bo'lmadi. Topilmalar o'zgarmadi.", 'Не удалось проверить нормы. Находки не изменились.'],
  ['Bugun juda ko‘p fikr yubordingiz - ertaga davom eting.', 'Сегодня вы отправили слишком много отзывов — продолжите завтра.'],
  ['Fikrni yuborib bo‘lmadi.', 'Не удалось отправить отзыв.'],
  ["Savolni tayyorlab bo'lmadi — hech narsa yuborilmadi.", 'Не удалось подготовить вопрос — ничего не отправлено.'],
  ['Imlo tekshiruvi bajarilmadi — birlik qaytarildi.', 'Проверка орфографии не выполнена — единица возвращена.'],
  // the AI second look at the free check's findings (check-review.js)
  ["Maxfiy hujjat: AI'ga yuborilmaydi.", 'Конфиденциальный документ: в ИИ не отправляется.'],
  ["Ko'rib chiqiladigan topilma yo'q (matn saqlangandan keyin o'zgargan bo'lishi mumkin).", 'Нечего перепроверять (текст мог измениться после сохранения).'],
  ["Bugungi AI qayta ko'rish chegarasi tugadi. Ertaga yana ishlaydi.", 'Дневной лимит перепроверки ИИ исчерпан. Завтра снова заработает.'],
  ["Maxfiylik qoidalarini qo'llab bo'lmadi — hech narsa yuborilmadi.", 'Не удалось применить правила конфиденциальности — ничего не отправлено.'],
  ["AI javobini o'qib bo'lmadi. Qayta urinib ko'ring.", 'Не удалось прочитать ответ ИИ. Попробуйте ещё раз.'],
  ["AI qayta ko'rish bajarilmadi.", 'Перепроверка ИИ не выполнена.'],
  ["Hujjat bo'sh.", 'Документ пуст.'],
  // the draft card (POST /api/draft/ai-generate)
  ["Hujjat turi va ma'lumotlar kerak", 'Нужны вид документа и сведения'],
  ["Maxfiylik qoidalarini qo'llab bo'lmadi — so'rov yuborilmadi, birlik qaytarildi.", 'Не удалось применить правила конфиденциальности — запрос не отправлен, единица возвращена.'],
  ["Hujjat yaratib bo'lmadi — qayta urinib ko'ring", 'Не удалось составить документ — попробуйте ещё раз'],
]);

// messages with a number in them
const PATTERNS = [
  [/^Bitta hujjatda ko'pi bilan (\d+) ta izoh\.$/u, 'В одном документе не больше $1 комментариев.'],
  [/^Bitta hujjatda ko'pi bilan (\d+) kishi\.$/u, 'В одном документе не больше $1 человек.'],
  [/^Ko'pi bilan (\d+) ta so'z\.$/u, 'Не больше $1 слов.'],
  [/^Ko'pi bilan (\d+) ta hujjat\. Keraksizini o'chiring\.$/u, 'Не больше $1 документов. Удалите ненужные.'],
  [/^Imlo tekshiruvi bir marta ([\d\s\u00a0\u202f]+) belgigacha\. Hujjat qisqartirilmaydi — bo'limlab tekshiring\.$/u,
    'Проверка орфографии — до $1 знаков за раз. Документ не обрезается — проверяйте по разделам.'],
];

/** The page's language from the request: "ru" or "uz" (the default). */
function langOf(req) {
  const h = String((req && req.get && req.get('X-Lang')) || '').trim().toLowerCase();
  return h === 'ru' ? 'ru' : 'uz';
}

/** A known Uzbek message in Russian; anything else as it was. */
function translate(msg, lang) {
  if (lang !== 'ru' || typeof msg !== 'string' || !msg) return msg;
  if (RU.has(msg)) return RU.get(msg);
  for (const [re, ru] of PATTERNS) if (re.test(msg)) return msg.replace(re, ru);
  return msg;
}

function middleware(req, res, next) {
  if (langOf(req) !== 'ru') return next();
  const json = res.json.bind(res);
  res.json = function (body) {
    if (body && typeof body === 'object' && !Array.isArray(body) && res.statusCode >= 400) {
      const out = { ...body };
      if (typeof out.message === 'string') out.message = translate(out.message, 'ru');
      // an `error` that is a sentence (the draft route) rather than a code
      if (typeof out.error === 'string' && /\s/u.test(out.error)) out.error = translate(out.error, 'ru');
      return json(out);
    }
    return json(body);
  };
  next();
}

module.exports = { middleware, translate, langOf, RU, PATTERNS };
