'use strict';
/* A set of sample documents for the free rule check (public/js/doc-check.js), the owner 2026-12-22: "Tekshiruv faqatgina
   men yuklagan fayl bo'yicha bo'lmasligi kerak, har qanday hujjat uchun bo'lishi kerak". Each document: its paragraphs
   (`blocks`), optional table cells (`info`: per block { table, col }) and the findings it must give (`expect`: kind and
   block; an empty list means a correct document with no finding). Invented names and figures only. */

const T = (rows) => { // a table: rows of cells -> blocks + info
  const blocks = [], info = [];
  rows.forEach(r => r.forEach((c, col) => { blocks.push(c); info.push({ table: 1, col }); }));
  return { blocks, info };
};
const join = (...parts) => {
  const blocks = [], info = [];
  parts.forEach(p => { if (typeof p === 'string') { blocks.push(p); info.push(null); } else { blocks.push(...p.blocks); info.push(...p.info); } });
  return { blocks, info };
};

module.exports = [
  { name: 'oldi-sotdi shartnomasi (uz, lotin)', ...join(
    'OLDI-SOTDI SHARTNOMASI',
    'Toshkent shahri, 2026-yil 15-dekabr',
    '«Alfa Savdo» MChJ (keyingi o‘rinlarda «Sotuvchi») va «Beta Qurilish» MChJ (keyingi o‘rinlarda «Xaridor») quyidagilar haqida shartnoma tuzdilar.',
    '1. SHARTNOMA PREDMETI',
    '1.1. Sotuvchi Xaridorga tovarni topshiradi, Xaridor esa uni qabul qilib, haqini to‘laydi.',
    '1.2. Tovarning nomi, miqdori va narxi ushbu shartnomaning 1-ilovasida ko‘rsatiladi.',
    '2. SHARTNOMA NARXI',
    '2.1. Shartnoma narxi 125 000 000 (bir yuz yigirma besh million) so‘mni tashkil etadi.',
    '2.2. Xaridor to‘lovni tovar topshirilgan kundan boshlab 10 (o‘n) bank kuni ichida amalga oshiradi.',
    '3. TOMONLARNING JAVOBGARLIGI',
    '3.1. Sotuvchi tovarni o‘z vaqtida topshirmasa, Xaridorga har bir kechiktirilgan kun uchun 0,5 foiz miqdorida penya to‘laydi.',
    '3.2. Penyaning umumiy miqdori kechiktirilgan tovar narxining 50 (ellik) foizidan oshmasligi kerak.'), expect: [] },

  { name: 'ijara shartnomasi (uz) - raqamlash xatosi', ...join(
    'IJARA SHARTNOMASI',
    '1. Ijaraga beruvchi binoni Ijarachiga vaqtincha foydalanishga beradi.',
    '2. Ijara muddati 11 (o‘n bir) oy.',
    '4. Ijara haqi har oyning 5-sanasigacha to‘lanadi.',
    '5. Shartnoma imzolangan kundan kuchga kiradi.'), expect: [['numbering', 3]] },

  { name: 'ikki tilli jadval (uz | ru), sizning holatingiz', ...join(
    T([
      ['1. UMUMIY QOIDALAR', '1. ОБЩИЕ ПОЛОЖЕНИЯ'],
      ['1.1. Investor ulushi 30 foiz.', '1.1. Доля Инвестора 30 процентов.'],
      ['2. SHARTNOMA PREDMETI', '2. ПРЕДМЕТ ДОГОВОРА'],
      ['2.1. Ustav kapitali 1 111 111,11 (bir million bir yuz o‘n bir ming bir yuz o‘n bir so‘m va o‘n bir tiyin) so‘m.', '2.1. Уставный капитал составляет 1 111 111,11 сум.'],
      ['3. YAKUNIY QOIDALAR', '3. ЗАКЛЮЧИТЕЛЬНЫЕ ПОЛОЖЕНИЯ'],
    ])), expect: [] },

  { name: 'ikki tilli, ketma-ket bandlar (uz lotin + ru)', ...join(
    '1. Ushbu nizom Jamg‘arma faoliyatini tartibga soladi.',
    '1. Настоящее положение регулирует деятельность Фонда.',
    '2. Jamg‘arma yuridik shaxs hisoblanadi.',
    '2. Фонд является юридическим лицом.',
    '3. Jamg‘arma mustaqil balansga ega.',
    '3. Фонд имеет самостоятельный баланс.'), expect: [] },

  { name: 'ikki tilli, ketma-ket bandlar (uz + en, ikkalasi lotin)', ...join(
    '1. Investor kompaniya ulushini sotib oladi.',
    '1. The Investor acquires a share in the Company.',
    '2. Ulush narxi 50 000 AQSh dollari.',
    '2. The price of the share is USD 50,000.',
    '3. Shartnoma O‘zbekiston qonunchiligiga bo‘ysunadi.',
    '3. This Agreement is governed by the laws of Uzbekistan.'), expect: [] },

  { name: 'ikki tilli jadval (uz | en)', ...join(T([
    ['1. Definitions', '1. Ta’riflar'],
    ['1.1. "Company" means LLC Gamma.', '1.1. «Kompaniya» — «Gamma» MChJ.'],
    ['2. Investment', '2. Investitsiya'],
    ['2.1. The Investor pays USD 100,000.00 (one hundred thousand US dollars).', '2.1. Investor 100 000,00 (bir yuz ming) AQSh dollari to‘laydi.'],
  ])), expect: [] },

  { name: 'uch tilli jadval (uz | ru | en)', ...join(T([
    ['1. Predmet', '1. Предмет', '1. Subject'],
    ['2. Narx', '2. Цена', '2. Price'],
    ['3. Muddat', '3. Срок', '3. Term'],
  ])), expect: [] },

  { name: 'ko‘p bosqichli raqamlash', ...join(
    '1. Umumiy qoidalar',
    '1.1. Ushbu qoidalar barcha xodimlarga taalluqli.',
    '1.1.1. Yangi xodimlar ular bilan imzo qo‘yib tanishadi.',
    '1.1.2. Qoidalar har yili qayta ko‘riladi.',
    '1.2. Qoidalar buyruq bilan tasdiqlanadi.',
    '2. Ish vaqti',
    '2.1. Ish kuni soat 9:00 da boshlanadi.',
    '3. Yakuniy qoidalar'), expect: [] },

  { name: 'harfli va rim raqamli bandlar', ...join(
    'I. UMUMIY QISM',
    'a) birinchi holat;',
    'b) ikkinchi holat;',
    'c) uchinchi holat.',
    'II. MAXSUS QISM',
    '1) arizani ko‘rib chiqish;',
    '2) qaror qabul qilish;',
    '3) qarorni ijro etish.'), expect: [] },

  { name: 'qavsli raqamlash - uzilish', ...join(
    '1) birinchi;', '2) ikkinchi;', '3) uchinchi;', '5) beshinchi.'), expect: [['numbering', 3]] },

  { name: 'ikki ro‘yxat bitta hujjatda (qayta 1 dan)', ...join(
    'Talablar:', '1. Pasport nusxasi.', '2. Ariza.', '3. Ma’lumotnoma.',
    'Muddatlar:', '1. Ko‘rib chiqish — 10 kun.', '2. Javob berish — 5 kun.'), expect: [] },

  { name: 'summa: so‘m oldin, valyutalar', ...join(
    'Shartnoma narxi so‘mda 45 000 000 (qirq besh million) ni tashkil etadi.',
    'Kredit miqdori 2 500 000 (ikki million besh yuz ming) AQSh dollari.',
    'Jarima 1 500 000,50 (bir million besh yuz ming so‘m ellik tiyin).',
    'Avans 30 (o‘ttiz) foiz, qolgan 70 (yetmish) foizi keyin to‘lanadi.'), expect: [] },

  { name: 'summa: ruscha so‘z bilan', ...join(
    'Цена договора составляет 12 500 000 (двенадцать миллионов пятьсот тысяч) сумов.',
    'Аванс 30 (тридцать) процентов.'), expect: [] },

  { name: 'summa xatosi (raqam va so‘z farq qiladi)', ...join(
    'Shartnoma narxi 7 300 000 (yetti million uch yuz) so‘m.',
    'Avans 2 000 000 (ikki million) so‘m.'), expect: [['amount_words', 0]] },

  { name: 'summa: tiyin xatosi', ...join(
    'To‘lov 1 000,50 (bir ming so‘m va ellik bir tiyin).'), expect: [['amount_words', 0]] },

  { name: 'summa: nuqtali minglik va kasr', ...join(
    'Narx 1.250.000,00 (bir million ikki yuz ellik ming) so‘m.',
    'Stavka 12,5 foiz.'), expect: [] },

  { name: 'ta’riflangan atama: ruscha kelishiklar va sarlavhalar', ...join(
    'Общество с ограниченной ответственностью «Дельта» (далее — «Общество»).',
    '1. ПРАВА ОБЩЕСТВА',
    '1.1. Общество вправе распоряжаться своим имуществом.',
    '1.2. Участники Общества не отвечают по его обязательствам.',
    '1.3. Имущество Общества принадлежит ему на праве собственности.'), expect: [] },

  { name: 'ta’riflangan atama: haqiqiy xato (kichik harf)', ...join(
    '«Omega» MChJ (keyingi o‘rinlarda «Pudratchi»).',
    'Pudratchi ishni o‘z vaqtida bajaradi.',
    'Ish natijasini pudratchi topshiradi.'), expect: [['term_case', 2]] },

  { name: 'ta’riflangan atama: inglizcha "hereinafter"', ...join(
    'LLC Sigma (hereinafter the "Seller") and LLC Tau (hereinafter the "Buyer").',
    'The Seller shall deliver the Goods.',
    'The Buyer shall pay within 10 days.'), expect: [] },

  { name: 'ta’riflangan atama: qo‘shma so‘zlar', ...join(
    '«Zeta» MChJ (keyingi o‘rinlarda «Investor»).',
    'Ko-investor Investor ulushini sotib olish huquqiga ega.',
    'Hamkor-investor va Investor kelishuv tuzadi.'), expect: [] },

  { name: 'sana formatlari (bir xil)', ...join(
    'Shartnoma 15.12.2026 da tuzildi.',
    'To‘lov 25.12.2026 gacha amalga oshiriladi.',
    'Muddat 31.12.2027 da tugaydi.'), expect: [] },

  { name: 'sana formatlari aralash', ...join(
    'Shartnoma 15.12.2026 da tuzildi.',
    'To‘lov 25.12.2026 gacha amalga oshiriladi.',
    'Muddat 2027-12-31 da tugaydi.'), expect: [['date_format', 2]] },

  { name: 'buyruq (uz)', ...join(
    'BUYRUQ',
    '№ 45-sonli, 2026-yil 20-dekabr',
    'Xodimlar mehnat intizomini mustahkamlash maqsadida BUYURAMAN:',
    '1. Ish vaqti hisobini yuritish tartibi tasdiqlansin (1-ilova).',
    '2. Bo‘lim boshliqlari mazkur buyruq ijrosini ta’minlasin.',
    '3. Buyruq ijrosini nazorat qilish o‘zimda qoladi.'), expect: [] },

  { name: 'da’vo arizasi (uz)', ...join(
    'Toshkent shahar iqtisodiy sudiga',
    'Da’vogar: «Kappa» MChJ',
    'Javobgar: «Lambda» MChJ',
    'Da’vo summasi: 85 400 000 (sakson besh million to‘rt yuz ming) so‘m',
    'DA’VO ARIZASI',
    'Javobgar 2026-yil 1-sentyabrdagi 12-sonli shartnoma bo‘yicha qarzini to‘lamadi.',
    'Yuqoridagilarga asosan, FK 333, 334-moddalariga muvofiq SO‘RAYMAN:',
    '1. Javobgardan 85 400 000 so‘m asosiy qarz undirilsin.',
    '2. Sud xarajatlari javobgar zimmasiga yuklansin.'), expect: [] },

  { name: 'ishonchnoma (uz kirill)', ...join(
    'ИШОНЧНОМА',
    'Мен, Каримов Анвар, ушбу ишончнома билан Раҳимов Botirга вакиллик қилишни ишониб топшираман.',
    '1. Ишончнома 1 (бир) йил муддатга берилади.',
    '2. Вакил ишончномани бошқа шахсга бериш ҳуқуқига эга эмас.'), expect: [['mixed_script', 1]] },

  { name: 'ariza (uz kirill + ru ketma-ket)', ...join(
    '1. Илтимос, мени ишга қабул қилишингизни сўрайман.',
    '1. Прошу принять меня на работу.',
    '2. Ҳужжатлар илова қилинади.',
    '2. Документы прилагаются.'), expect: [] },

  { name: 'qo‘shtirnoq va qavslar to‘g‘ri', ...join(
    '«Alfa» MChJ («Sotuvchi») va "Beta" LLC ("Buyer").',
    'Shartlar (1, 2 va 3-bandlar) o‘zgarishsiz qoladi.',
    'a) birinchi; b) ikkinchi.'), expect: [] },

  { name: 'qavs yopilmagan', ...join(
    'Narx (QQS bilan 120 000 so‘m.'), expect: [['unpaired', 0]] },

  { name: 'takroriy so‘z (haqiqiy xato)', ...join(
    'Xaridor tovarni tovarni qabul qiladi.'), expect: [['repeat_word', 0]] },

  { name: 'ingliz tilida shartnoma', ...join(
    'SHARE PURCHASE AGREEMENT',
    '1. DEFINITIONS',
    '1.1. "Shares" means 100% of the charter capital of LLC Omicron.',
    '2. PURCHASE PRICE',
    '2.1. The Purchase Price is USD 1,250,000.00 (one million two hundred fifty thousand US dollars).',
    '3. CLOSING',
    '3.1. Closing shall take place on 31.01.2027.'), expect: [] },
  { name: 'ta’riflangan atama: o‘zbekcha qo‘shimchalar', ...join(
    '«Nu» MChJ (keyingi o‘rinlarda «Sotuvchi») va «Xi» MChJ (keyingi o‘rinlarda «Xaridor»).',
    'Sotuvchiga to‘lov Xaridor tomonidan amalga oshiriladi.',
    'Xaridorning majburiyatlari 3-bo‘limda ko‘rsatilgan.',
    'Tomonlar kelishmovchiliklarni muzokara yo‘li bilan hal qiladi.'), expect: [] },

  { name: 'ruscha ichma-ich qo‘shtirnoqlar', ...join(
    'ООО «Компания „Восток“» (далее — «Продавец»).',
    'Продавец обязуется передать товар «как есть».'), expect: [] },

  { name: 'kirill matnda lotin brendlar va qisqartmalar', ...join(
    'СП ООО «UzAuto Motors» поставляет автомобили Cobalt и Damas.',
    'Оплата производится в USD через систему SWIFT.',
    'Подключение к Wi-Fi и VPN обеспечивает IT-отдел.'), expect: [] },

  { name: 'sanalar: sarlavhada so‘z bilan, matnda nuqta bilan', ...join(
    'Toshkent shahri, 2026-yil 15-dekabr',
    'To‘lov 25.12.2026 gacha amalga oshiriladi.',
    'Muddat 31.12.2027 da tugaydi.',
    'Hisobot 10.01.2027 gacha topshiriladi.'), expect: [] },

  { name: 'o‘zbekcha takroriy shakllar', ...join(
    'Mahsulot katta-katta partiyalarda yetkaziladi.',
    'Ishlar asta-sekin bajariladi.',
    'Har bir band bir-biriga bog‘liq.'), expect: [] },

  { name: 'inglizcha: (i), (ii) va apostrof', ...join(
    'The Seller\'s obligations include: (i) delivery; (ii) installation; and (iii) training.',
    'The Buyer\'s rights are set out in Clause 5.'), expect: [] },

  { name: 'raqamlangan bandlar orasida izoh paragraflar', ...join(
    '1. Birinchi talab.',
    'Bu talab barcha bo‘limlarga taalluqli.',
    '2. Ikkinchi talab.',
    '(Izoh: 2022-yildan beri amalda.)',
    '3. Uchinchi talab.'), expect: [] },

  { name: 'jadvalda satr raqamlari (№ ustuni)', ...join(T([
    ['№', 'Mahsulot', 'Narxi'],
    ['1.', 'Stol', '500 000'],
    ['2.', 'Stul', '200 000'],
    ['3.', 'Shkaf', '900 000'],
  ])), expect: [] },

  { name: 'summa: so‘z bilan, oxirida «so‘m» qavs ichida', ...join(
    'Ish haqi 4 500 000 (to‘rt million besh yuz ming so‘m) miqdorida belgilanadi.',
    'Mukofot 750 000 (yetti yuz ellik ming) so‘m.'), expect: [] },

  { name: 'yangi lotin alifbosida hujjat (bir xil)', ...join(
    'Şartnoma Toşkent şahrida tuzildi.',
    'Sotuvçi tovarni topşiradi.',
    'Xaridor haqini töleydi.'), expect: [] },
  { name: 'lotin so‘z ichida kirill harf (haqiqiy xato)', ...join(
    'Shartnoma Тoshkent shahrida tuzildi.'), expect: [['mixed_script', 0]] },

  { name: 'eski va yangi lotin aralash (haqiqiy xato)', ...join(
    'Shartnoma Toshkent shahrida tuzildi.',
    'Sotuvchi tovarni topshiradi va hujjatlarni beradi.',
    'Xaridor haqini to‘laydi va tovarni qabul qiladi.',
    'Şartnoma imzolangan kundan kuchga kiradi.'), expect: [['alphabet_mix', 3]] },

  { name: 'ikki tilli ketma-ket, bitta tilda uzilish (haqiqiy xato)', ...join(
    '1. Birinchi band.', '1. First clause.',
    '2. Ikkinchi band.', '2. Second clause.',
    '4. To‘rtinchi band.', '3. Third clause.'), expect: [['numbering', 4]] },
];
