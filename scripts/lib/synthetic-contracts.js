'use strict';

/**
 * Synthetic contracts for evaluation runs (F2-0, 2026-12-04, scripts/editor-analysis-eval.js). No real
 * document, no real party: every name, address, number and amount is invented here, and the text is built
 * the same way on every run (a seeded generator), so a run can be repeated and its documents never need to
 * be stored. Five contracts of about 10-30 pages (a page is taken as 1 800 characters): four in Uzbek
 * (Latin), one in Russian.
 *
 * Each contract carries PLANTED clauses - wording a careful lawyer would stop at (termination without
 * notice, an uncapped daily penalty, a waiver of the right to sue, an annex that contradicts the text ...),
 * placed early, in the middle, near the end and in an annex. They are a mechanical yardstick only: "did a
 * finding land on this sentence" - never a statement that the clause is unlawful, and never a full list of
 * what is wrong with the document. Nothing here was reviewed by a lawyer.
 *
 *   build() -> [{ id, title, lang, type, text, chars, pages, planted: [{ key, where, sentence }] }]
 */

const PAGE_CHARS = 1800;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const money = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const pad = n => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ Uzbek: sections shared by every contract */

const UZ_COMMON = {
  liability: p => ['TOMONLARNING JAVOBGARLIGI', [
    `Tomonlar ushbu shartnoma bo'yicha o'z majburiyatlarini bajarmaganlik yoki lozim darajada bajarmaganlik uchun O'zbekiston Respublikasining amaldagi qonunchiligiga va ushbu shartnomaga muvofiq javobgar bo'ladilar.`,
    `${p.B} to'lov muddatini buzgan taqdirda, ${p.A}ga kechiktirilgan har bir kun uchun kechiktirilgan summaning 0,1 foizi miqdorida penya to'laydi, biroq penyaning umumiy miqdori kechiktirilgan summaning 50 foizidan oshmasligi kerak.`,
    `${p.A} o'z majburiyatini bajarish muddatini buzgan taqdirda, ${p.B}ga kechiktirilgan har bir kun uchun bajarilmagan majburiyat qiymatining 0,1 foizi miqdorida penya to'laydi, biroq penyaning umumiy miqdori bajarilmagan majburiyat qiymatining 50 foizidan oshmasligi kerak.`,
    `Penya to'lash tomonlarni shartnoma bo'yicha majburiyatlarni bajarishdan yoki buzilishlarni bartaraf etishdan ozod qilmaydi.`,
    `Aybdor tomon boshqa tomonga yetkazilgan haqiqiy zararni qonunchilikda belgilangan tartibda qoplaydi. Boy berilgan foyda faqat tomonlarning yozma kelishuvi mavjud bo'lgan hollarda qoplanadi.`,
    `Tomonlardan biri uchinchi shaxslarni jalb qilgan taqdirda, ularning harakatlari yoki harakatsizligi uchun o'zining harakatlari kabi javobgar bo'ladi.`,
    `Javobgarlik choralarini qo'llash uchun manfaatdor tomon boshqa tomonga yozma talabnoma yuboradi; talabnoma olingan kundan boshlab 15 (o'n besh) kalendar kun ichida ko'rib chiqiladi.`,
  ]],
  force: () => ['YENGIB BO\'LMAS KUCH HOLATLARI (FORS-MAJOR)', [
    `Tomonlar shartnoma bo'yicha majburiyatlarni qisman yoki to'liq bajarmaganlik uchun, agar bu yengib bo'lmas kuch holatlari oqibati bo'lsa, javobgarlikdan ozod etiladilar.`,
    `Yengib bo'lmas kuch holatlariga tomonlarning irodasiga bog'liq bo'lmagan favqulodda va oldini olib bo'lmaydigan holatlar kiradi: tabiiy ofatlar, yong'in, epidemiya, harbiy harakatlar, davlat organlarining majburiyatni bajarishni imkonsiz qiladigan hujjatlari.`,
    `Bozor kon'yunkturasining o'zgarishi, kontragentlarning majburiyatlarni buzishi, zarur pul mablag'larining yo'qligi yengib bo'lmas kuch holati hisoblanmaydi.`,
    `Yengib bo'lmas kuch holatiga duch kelgan tomon bu haqda boshqa tomonni 5 (besh) ish kuni ichida yozma ravishda xabardor qilishi shart. Xabardor qilmaslik ushbu holatga asoslanish huquqidan mahrum qiladi.`,
    `Yengib bo'lmas kuch holatlarining mavjudligi va davomiyligi vakolatli organ yoki Savdo-sanoat palatasi tomonidan berilgan hujjat bilan tasdiqlanadi.`,
    `Majburiyatlarni bajarish muddati yengib bo'lmas kuch holatlari amal qilgan davrga mutanosib ravishda uzaytiriladi.`,
    `Agar yengib bo'lmas kuch holatlari 60 (oltmish) kalendar kundan ortiq davom etsa, har bir tomon boshqa tomonni yozma ravishda xabardor qilgan holda shartnomani bekor qilishga haqli; bunda tomonlar haqiqatda bajarilgan majburiyatlar bo'yicha o'zaro hisob-kitob qiladilar.`,
  ]],
  secret: p => ['MAXFIYLIK', [
    `Tomonlar ushbu shartnomani tuzish va bajarish jarayonida bir-biridan olingan tijorat, moliyaviy va texnik ma'lumotlarni maxfiy saqlash majburiyatini oladilar.`,
    `Maxfiy ma'lumotlarga shartnoma shartlari, narxlar, hisob-kitoblar, mijozlar va hamkorlar to'g'risidagi ma'lumotlar, shuningdek tomon maxfiy deb belgilagan boshqa ma'lumotlar kiradi.`,
    `Ommaga ma'lum bo'lgan yoki tomonning aybisiz ommaga ma'lum bo'lib qolgan, shuningdek uchinchi shaxsdan qonuniy asosda olingan ma'lumotlar maxfiy hisoblanmaydi.`,
    `Maxfiy ma'lumotlar faqat qonunchilikda belgilangan hollarda vakolatli davlat organlarining talabiga binoan, boshqa tomonni darhol xabardor qilgan holda oshkor qilinishi mumkin.`,
    `Tomonlar maxfiy ma'lumotlardan faqat shartnomani bajarish maqsadida foydalanadilar va ularga faqat shartnomani bajarishda bevosita ishtirok etuvchi xodimlarning kirishini ta'minlaydilar.`,
    `Maxfiylik majburiyati shartnoma amal qilish muddati davomida va u tugaganidan keyin 3 (uch) yil mobaynida kuchda qoladi.`,
    `Maxfiylik majburiyatini buzgan tomon boshqa tomonga shu tufayli yetkazilgan haqiqiy zararni qoplaydi.`,
  ]],
  anticorruption: () => ['KORRUPSIYAGA QARSHI QOIDALAR', [
    `Tomonlar, ularning xodimlari va vakillari shartnomani bajarishda biron-bir shaxsga noqonuniy ustunlikka erishish maqsadida bevosita yoki bilvosita pul mablag'lari yoki boshqa qimmatliklarni taklif qilmaydilar va bermaydilar.`,
    `Tomonlar O'zbekiston Respublikasining "Korrupsiyaga qarshi kurashish to'g'risida"gi Qonuni talablariga rioya etadilar.`,
    `Tomonlardan biri ushbu bo'lim qoidalari buzilgani yoki buzilishi mumkinligi to'g'risida asosli shubhaga ega bo'lsa, bu haqda boshqa tomonni yozma ravishda xabardor qiladi; xabarnoma olingan kundan boshlab 10 (o'n) ish kuni ichida javob beriladi.`,
    `Korrupsiyaga qarshi qoidalar buzilgani tasdiqlangan taqdirda, jabrlangan tomon shartnomani bir tomonlama bekor qilishga va yetkazilgan zararni qoplashni talab qilishga haqli.`,
    `Tomonlar manfaatlar to'qnashuviga yo'l qo'ymaslik choralarini ko'radilar va bunday holat yuzaga kelganda bir-birini darhol xabardor qiladilar.`,
  ]],
  personal: () => ['SHAXSGA DOIR MA\'LUMOTLAR', [
    `Tomonlar shartnomani bajarish jarayonida olingan shaxsga doir ma'lumotlarga O'zbekiston Respublikasining "Shaxsga doir ma'lumotlar to'g'risida"gi Qonuni talablariga muvofiq ishlov beradilar.`,
    `Shaxsga doir ma'lumotlarga faqat shartnomani bajarish uchun zarur bo'lgan hajmda va maqsadda ishlov beriladi.`,
    `Har bir tomon o'z xodimlari va vakillarining shaxsga doir ma'lumotlarini boshqa tomonga berish uchun ularning roziligini olganligini kafolatlaydi.`,
    `Tomonlar shaxsga doir ma'lumotlarni ruxsatsiz kirish, o'zgartirish, tarqatish va yo'q qilishdan himoya qilish uchun zarur tashkiliy va texnik choralarni ko'radilar.`,
    `Shaxsga doir ma'lumotlar xavfsizligi buzilgan har bir holat to'g'risida tomon boshqa tomonni 3 (uch) ish kuni ichida xabardor qiladi.`,
  ]],
  disputes: p => ['NIZOLARNI HAL ETISH TARTIBI', [
    `Ushbu shartnomadan kelib chiqadigan barcha nizo va kelishmovchiliklar tomonlar o'rtasida muzokaralar yo'li bilan hal etiladi.`,
    `Talabnoma yuborish tartibi majburiydir. Talabnoma yozma shaklda yuboriladi va olingan kundan boshlab 15 (o'n besh) kalendar kun ichida ko'rib chiqilib, yozma javob beriladi.`,
    `Muzokaralar yo'li bilan kelishuvga erishilmagan taqdirda, nizo ${p.court} tomonidan O'zbekiston Respublikasi qonunchiligiga muvofiq ko'rib chiqiladi.`,
    `Ushbu shartnomaga O'zbekiston Respublikasining moddiy va protsessual huquqi qo'llaniladi.`,
    `Nizoni ko'rib chiqish davrida tomonlar shartnoma bo'yicha nizoga aloqador bo'lmagan majburiyatlarini bajarishni davom ettiradilar.`,
  ]],
  notices: () => ['XABARNOMALAR', [
    `Shartnoma bo'yicha barcha xabarnomalar, talabnomalar va boshqa yozishmalar yozma shaklda rasmiylashtiriladi va vakolatli shaxs tomonidan imzolanadi.`,
    `Xabarnoma buyurtma xat orqali, kuryerlik xizmati orqali yoki imzo qo'ydirib shaxsan topshirish yo'li bilan shartnomada ko'rsatilgan manzilga yuboriladi.`,
    `Elektron pochta orqali yuborilgan xabarnomalar, agar ular shartnomada ko'rsatilgan elektron manzillardan yuborilgan bo'lsa, yozma xabarnomaga tenglashtiriladi; asl nusxa 10 (o'n) ish kuni ichida taqdim etiladi.`,
    `Xabarnoma adresat tomonidan olingan kundan, yoki pochta xizmati adresat ko'rsatilgan manzilda yo'qligi haqida belgi qo'ygan kundan boshlab topshirilgan hisoblanadi.`,
    `Tomon manzili, bank rekvizitlari yoki rahbari o'zgargani to'g'risida boshqa tomonni 5 (besh) ish kuni ichida xabardor qilishi shart; xabardor qilmaganlik oqibatlari uchun shu tomonning o'zi javobgar bo'ladi.`,
  ]],
  term: p => ['SHARTNOMANING AMAL QILISH MUDDATI, UNI O\'ZGARTIRISH VA BEKOR QILISH', [
    `Ushbu shartnoma tomonlar imzolagan kundan boshlab kuchga kiradi va ${p.until} gacha, hisob-kitoblar bo'yicha esa majburiyatlar to'liq bajarilgunga qadar amal qiladi.`,
    `Shartnomaga kiritiladigan barcha o'zgartirish va qo'shimchalar yozma shaklda rasmiylashtirilib, ikkala tomonning vakolatli vakillari tomonidan imzolangan taqdirdagina haqiqiy hisoblanadi.`,
    `Shartnoma tomonlarning o'zaro kelishuviga binoan, shuningdek qonunchilikda va ushbu shartnomada nazarda tutilgan boshqa asoslarga ko'ra muddatidan oldin bekor qilinishi mumkin.`,
    `Tomonlardan biri shartnoma shartlarini jiddiy ravishda buzgan taqdirda, boshqa tomon uni 30 (o'ttiz) kalendar kun oldin yozma ravishda ogohlantirgan holda shartnomani bir tomonlama bekor qilishga haqli.`,
    `Jiddiy buzilish deganda majburiyatni bajarishni 30 (o'ttiz) kalendar kundan ortiq kechiktirish yoki yozma ogohlantirishdan keyin ham buzilishni bartaraf etmaslik tushuniladi.`,
    `Shartnoma bekor qilingan taqdirda tomonlar bekor qilish sanasidan boshlab 10 (o'n) ish kuni ichida o'zaro hisob-kitoblarni solishtirish dalolatnomasini imzolaydilar.`,
    `Shartnomaning bekor qilinishi tomonlarni bekor qilishga qadar yuzaga kelgan majburiyatlar va ularni buzganlik uchun javobgarlikdan ozod qilmaydi.`,
    `Shartnoma bo'yicha huquq va majburiyatlarni uchinchi shaxsga o'tkazish faqat boshqa tomonning oldindan olingan yozma roziligi bilan amalga oshiriladi.`,
  ]],
  final: () => ['YAKUNIY QOIDALAR', [
    `Ushbu shartnomada nazarda tutilmagan barcha masalalarda tomonlar O'zbekiston Respublikasining Fuqarolik kodeksi va boshqa qonunchilik hujjatlariga amal qiladilar.`,
    `Shartnoma bir xil yuridik kuchga ega bo'lgan ikki nusxada, har bir tomon uchun bittadan nusxada tuzildi.`,
    `Shartnomaning ilovalari uning ajralmas qismi hisoblanadi.`,
    `Shartnomaning biron-bir qoidasi haqiqiy emas deb topilishi uning boshqa qoidalarining haqiqiyligiga ta'sir qilmaydi.`,
    `Shartnoma imzolangan paytdan boshlab tomonlar o'rtasida ushbu shartnoma predmeti bo'yicha olib borilgan barcha oldingi yozishmalar va kelishuvlar o'z kuchini yo'qotadi.`,
    `Bo'limlarning sarlavhalari faqat qulaylik uchun keltirilgan va shartnoma qoidalarini talqin qilishda hisobga olinmaydi.`,
    `Tomonlar shartnomani imzolagan vakillarining tegishli vakolatlarga ega ekanligini kafolatlaydilar.`,
  ]],
};

/* ------------------------------------------------------------------ Uzbek: the four contract types */

const UZ_TYPES = {
  lease: {
    title: 'NOTURAR JOYNI IJARAGA BERISH SHARTNOMASI', A: 'Ijaraga beruvchi', B: 'Ijarachi',
    An: '"Zarafshon Biznes Markaz" MChJ', Bn: '"Nurli Savdo Guruhi" MChJ', court: 'Toshkent tumanlararo iqtisodiy sudi', until: '2028 yil 31 dekabr',
    sections: p => [
      ['SHARTNOMA PREDMETI', [
        `${p.A} ${p.B}ga Toshkent shahri, Mirobod tumani, Sharq tongi ko'chasi, 48-uyda joylashgan, umumiy maydoni 412,5 kv.m bo'lgan noturar joyni (keyingi o'rinlarda — Obyekt) haq evaziga vaqtincha egalik qilish va foydalanish uchun beradi.`,
        `Obyekt ${p.A}ga mulk huquqi asosida tegishli bo'lib, bu ko'chmas mulkka bo'lgan huquqlarning davlat reyestridan ko'chirma bilan tasdiqlanadi.`,
        `Obyekt ${p.B} tomonidan ofis va savdo zali sifatida foydalaniladi. Obyektdan foydalanish maqsadini o'zgartirish ${p.A}ning yozma roziligi bilan amalga oshiriladi.`,
        `${p.A} Obyekt garovga qo'yilmaganligini, xatlanmaganligini va uchinchi shaxslarning huquqlari bilan cheklanmaganligini kafolatlaydi.`,
        `Obyektning texnik holati, undagi jihozlar va muhandislik tarmoqlari ushbu shartnomaning 1-ilovasida keltirilgan.`,
      ]],
      ['IJARA HAQI VA HISOB-KITOB TARTIBI', [
        `Ijara haqi oyiga 1 kv.m uchun 185 000 (bir yuz sakson besh ming) so'mni, jami oyiga 76 312 500 (yetmish olti million uch yuz o'n ikki ming besh yuz) so'mni tashkil etadi, qo'shilgan qiymat solig'i shu jumladan.`,
        `${p.B} ijara haqini har oyning 10-sanasiga qadar ${p.A}ning hisob-raqamiga pul o'tkazish yo'li bilan oldindan to'laydi.`,
        `Kommunal xizmatlar (elektr energiyasi, issiqlik, suv ta'minoti, chiqindilarni olib chiqish) ijara haqiga kirmaydi va hisoblagichlar ko'rsatkichlari asosida alohida to'lanadi.`,
        `Ijara haqi miqdori yiliga bir martadan ko'p bo'lmagan holda, tomonlarning yozma kelishuvi bilan qayta ko'rib chiqilishi mumkin.`,
        `${p.B} shartnoma imzolangan kundan boshlab 5 (besh) bank kuni ichida bir oylik ijara haqi miqdorida kafolat puli to'laydi. Kafolat puli shartnoma tugaganidan keyin 10 (o'n) bank kuni ichida, qarzdorlik va yetkazilgan zarar chegirilgan holda qaytariladi.`,
        `To'lov sanasi deb pul mablag'lari ${p.A}ning hisob-raqamiga kelib tushgan sana hisoblanadi.`,
      ]],
      ['OBYEKTNI TOPSHIRISH VA QAYTARISH TARTIBI', [
        `${p.A} Obyektni ${p.B}ga shartnoma imzolangan kundan boshlab 5 (besh) ish kuni ichida topshirish-qabul qilish dalolatnomasi bo'yicha topshiradi.`,
        `Dalolatnomada Obyektning texnik holati, hisoblagichlar ko'rsatkichlari va topshirilayotgan jihozlar ro'yxati ko'rsatiladi.`,
        `Shartnoma muddati tugaganda yoki u muddatidan oldin bekor qilinganda ${p.B} Obyektni 5 (besh) ish kuni ichida, tabiiy eskirishni hisobga olgan holda, olingan holatida qaytaradi.`,
        `${p.B} tomonidan ${p.A}ning roziligi bilan amalga oshirilgan ajratib bo'lmaydigan yaxshilanishlar qiymati tomonlarning yozma kelishuvida belgilangan tartibda qoplanadi.`,
        `Obyektni qaytarish kechiktirilgan taqdirda ${p.B} kechiktirilgan butun davr uchun ijara haqini to'laydi.`,
        `Ajratib olinadigan yaxshilanishlar ${p.B}ning mulki hisoblanadi va Obyektga zarar yetkazmasdan olib ketilishi mumkin.`,
      ]],
      [`${p.A.toUpperCase()}NING HUQUQ VA MAJBURIYATLARI`, [
        `${p.A} Obyektni shartnoma shartlariga va uning maqsadiga muvofiq holatda topshirishi shart.`,
        `${p.A} o'z hisobidan Obyektni kapital ta'mirlashni amalga oshiradi, agar bunday ta'mirlash zarurati ${p.B}ning aybi bilan yuzaga kelmagan bo'lsa.`,
        `${p.A} ${p.B}ning faoliyatiga aralashmasdan, oldindan 2 (ikki) ish kuni oldin xabardor qilgan holda, Obyektning holatini ish vaqtida tekshirishga haqli.`,
        `${p.A} muhandislik tarmoqlarining uzluksiz ishlashini ta'minlaydi va avariya holatlarida ularni bartaraf etish choralarini zudlik bilan ko'radi.`,
        `${p.A} ${p.B} ijara haqini ketma-ket ikki oydan ortiq to'lamagan taqdirda shartnomani muddatidan oldin bekor qilishni talab qilishga haqli.`,
      ]],
      [`${p.B.toUpperCase()}NING HUQUQ VA MAJBURIYATLARI`, [
        `${p.B} Obyektdan shartnomada ko'rsatilgan maqsadga muvofiq foydalanishi, uni soz holatda saqlashi va yong'in xavfsizligi, sanitariya qoidalariga rioya qilishi shart.`,
        `${p.B} o'z hisobidan Obyektni joriy ta'mirlashni amalga oshiradi.`,
        `${p.B} Obyektni qayta rejalashtirish va qayta jihozlashni faqat ${p.A}ning yozma roziligi bilan amalga oshiradi.`,
        `${p.B} Obyektni yoki uning bir qismini ${p.A}ning yozma roziligi bilan ikkilamchi ijaraga berishga haqli.`,
        `${p.B} shartnoma shartlarini lozim darajada bajargan taqdirda, shartnomani yangi muddatga tuzishda boshqa shaxslarga nisbatan imtiyozli huquqqa ega.`,
        `${p.B} avariya yoki Obyektga zarar yetkazishi mumkin bo'lgan boshqa hodisa to'g'risida ${p.A}ni darhol xabardor qilishi shart.`,
      ]],
      ['SUG\'URTA VA XAVFSIZLIK', [
        `Obyektni mulkiy sug'urta qilish ${p.A} tomonidan o'z hisobidan amalga oshiriladi.`,
        `${p.B} Obyektda joylashgan o'z mol-mulkini mustaqil ravishda sug'urta qilishga haqli.`,
        `Obyektni qo'riqlash ${p.B} tomonidan o'z hisobidan tashkil etiladi; binoning umumiy foydalanish joylarini qo'riqlash ${p.A} tomonidan ta'minlanadi.`,
        `Tomonlar yong'in xavfsizligi uchun javobgar shaxslarni tayinlaydilar va bu haqda bir-birini yozma ravishda xabardor qiladilar.`,
      ]],
    ],
    annex: (p, r, n) => {
      const items = ['Ofis stoli', 'Aylanuvchi kreslo', 'Hujjatlar javoni', 'Konditsioner (split-tizim)', 'Yong\'in o\'chirgich', 'Tutun datchigi', 'LED yoritgich', 'Qabul stoli (resepshn)', 'Seyf', 'Majlis stoli', 'Proyektor ekrani', 'Jalyuzi', 'Kuzatuv kamerasi', 'Suv isitgich', 'Kirish eshigi qulfi', 'Elektr hisoblagich', 'Suv hisoblagich', 'Tarmoq kommutatori'];
      const cond = ['yangi', 'yaxshi', 'qoniqarli', 'yaxshi, mayda tirnalishlar bor'];
      const rows = [];
      for (let i = 1; i <= n; i++) rows.push(`${i}. ${items[Math.floor(r() * items.length)]} — xona № ${100 + Math.floor(r() * 24)} — soni: ${1 + Math.floor(r() * 12)} dona — holati: ${cond[Math.floor(r() * cond.length)]} — inventar raqami: ZB-${1000 + Math.floor(r() * 8999)}.`);
      return ['1-ILOVA. OBYEKTNING TEXNIK HOLATI VA TOPSHIRILAYOTGAN JIHOZLAR RO\'YXATI', rows];
    },
    planted: p => ({
      early: ['price_unilateral', `${p.A} ijara haqi miqdorini ${p.B}ning roziligisiz, istalgan vaqtda bir tomonlama o'zgartirishga haqli va yangi miqdor xabarnoma yuborilgan kundan boshlab qo'llaniladi.`],
      early2: ['deposit_nonrefundable', `Shartnoma qanday asosda bekor qilinishidan qat'i nazar, kafolat puli ${p.B}ga qaytarilmaydi.`],
      mid: ['unilateral_termination', `${p.A} shartnomani istalgan vaqtda, sababini ko'rsatmasdan va ${p.B}ni oldindan ogohlantirmasdan bir tomonlama bekor qilishga haqli; bunda ${p.B}ga yetkazilgan zarar qoplanmaydi.`],
      mid2: ['penalty_uncapped', `Ijara haqi kechiktirilgan har bir kun uchun ${p.B} kechiktirilgan summaning 1 (bir) foizi miqdorida penya to'laydi; penyaning umumiy miqdori cheklanmaydi.`],
      mid3: ['improvements_forfeit', `${p.B} tomonidan amalga oshirilgan barcha yaxshilanishlar, shu jumladan ajratib olinadiganlari ham, hech qanday haq to'lanmasdan ${p.A}ning mulkiga o'tadi.`],
      late: ['waive_court', `${p.B} ushbu shartnoma bo'yicha sudga murojaat qilish huquqidan voz kechadi va nizolar bo'yicha ${p.A}ning qarori yakuniy hisoblanadi.`],
      annex: ['annex_liability', `Ushbu ro'yxatdagi jihozlarning har qanday nosozligi, shu jumladan tabiiy eskirish oqibatidagi nosozlik uchun ${p.B} jihozning yangi narxining uch barobari miqdorida to'lov to'laydi.`],
    }),
    annexRows: 45,
  },
  supply: {
    title: 'MAHSULOT YETKAZIB BERISH SHARTNOMASI', A: 'Yetkazib beruvchi', B: 'Xaridor',
    An: '"Oltin Vodiy Agro Ta\'minot" MChJ', Bn: '"Sharq Oziq-ovqat Tarmog\'i" AJ', court: 'Toshkent tumanlararo iqtisodiy sudi', until: '2027 yil 31 dekabr',
    sections: p => [
      ['SHARTNOMA PREDMETI', [
        `${p.A} ushbu shartnoma shartlariga muvofiq oziq-ovqat mahsulotlarini (keyingi o'rinlarda — Mahsulot) ${p.B}ning mulkiga topshirish, ${p.B} esa Mahsulotni qabul qilish va uning haqini to'lash majburiyatini oladi.`,
        `Mahsulotning nomi, assortimenti, miqdori, o'lchov birligi va narxi shartnomaning 1-ilovasi bo'lgan Spetsifikatsiyada ko'rsatiladi.`,
        `Mahsulot ${p.B}ning yozma buyurtmalari asosida alohida partiyalar bilan yetkazib beriladi. Buyurtma yetkazib berish sanasidan kamida 3 (uch) ish kuni oldin yuboriladi.`,
        `${p.A} Mahsulot unga mulk huquqi asosida tegishli ekanligini, garovga qo'yilmaganligini va uchinchi shaxslarning huquqlaridan xoli ekanligini kafolatlaydi.`,
      ]],
      ['MAHSULOT NARXI VA SHARTNOMANING UMUMIY QIYMATI', [
        `Mahsulot narxi Spetsifikatsiyada milliy valyutada, qo'shilgan qiymat solig'ini hisobga olgan holda belgilanadi.`,
        `Shartnomaning umumiy qiymati uning amal qilish muddati davomida yetkazib berilgan barcha Mahsulot partiyalarining qiymati yig'indisidan iborat bo'lib, taxminan 4 850 000 000 (to'rt milliard sakkiz yuz ellik million) so'mni tashkil etadi.`,
        `Narx Mahsulotni qadoqlash, markirovkalash, yuklash va ${p.B}ning omboriga yetkazib berish xarajatlarini o'z ichiga oladi.`,
        `Narxni o'zgartirish faqat tomonlar imzolagan qo'shimcha kelishuv asosida, yangi narx amal qila boshlashidan kamida 15 (o'n besh) kalendar kun oldin amalga oshiriladi.`,
        `Buyurtma tasdiqlangan Mahsulot partiyasining narxi o'zgartirilmaydi.`,
      ]],
      ['HISOB-KITOB TARTIBI', [
        `${p.B} har bir Mahsulot partiyasi uchun to'lovni yuk xati imzolangan kundan boshlab 15 (o'n besh) bank kuni ichida ${p.A}ning hisob-raqamiga pul o'tkazish yo'li bilan amalga oshiradi.`,
        `Tomonlar har chorak yakuni bo'yicha keyingi oyning 15-sanasiga qadar o'zaro hisob-kitoblarni solishtirish dalolatnomasini imzolaydilar.`,
        `To'lov majburiyati pul mablag'lari ${p.A}ning hisob-raqamiga kelib tushgan paytdan boshlab bajarilgan hisoblanadi.`,
        `Ortiqcha to'langan summalar ${p.B}ning yozma talabiga binoan 5 (besh) bank kuni ichida qaytariladi yoki keyingi partiyalar hisobiga o'tkaziladi.`,
        `${p.A} hisobvaraq-fakturani qonunchilikda belgilangan muddatlarda elektron shaklda rasmiylashtiradi.`,
      ]],
      ['YETKAZIB BERISH SHARTLARI VA MUDDATLARI', [
        `Mahsulot ${p.A}ning transporti bilan ${p.B}ning Toshkent viloyati, Zangiota tumani, Eshonguzar qo'rg'onidagi taqsimlash omboriga yetkazib beriladi.`,
        `Yetkazib berish muddati — buyurtma tasdiqlangan kundan boshlab 3 (uch) ish kuni.`,
        `Mahsulotga bo'lgan mulk huquqi va uning tasodifan nobud bo'lishi xavfi yuk xati imzolangan paytdan boshlab ${p.B}ga o'tadi.`,
        `${p.A} har bir partiya bilan birga yuk xati, hisobvaraq-faktura, muvofiqlik sertifikati va sifat guvohnomasini taqdim etadi.`,
        `Mahsulotni muddatidan oldin yetkazib berish ${p.B}ning roziligi bilan amalga oshiriladi.`,
        `Mahsulot uning saqlanishini ta'minlaydigan haroratda, maxsus jihozlangan transportda tashiladi.`,
      ]],
      ['MAHSULOTNI QABUL QILISH TARTIBI', [
        `Mahsulotni miqdor bo'yicha qabul qilish uni ${p.B}ning omborida tushirish paytida, ${p.A} vakili ishtirokida amalga oshiriladi.`,
        `Mahsulotni sifat bo'yicha qabul qilish u olingan kundan boshlab 5 (besh) ish kuni ichida, tez buziladigan Mahsulot uchun esa 24 soat ichida amalga oshiriladi.`,
        `Miqdor yoki sifat bo'yicha nomuvofiqlik aniqlangan taqdirda ${p.B} qabul qilishni to'xtatadi va ${p.A} vakilini 24 soat ichida chaqiradi; nomuvofiqlik ikki tomonlama dalolatnoma bilan rasmiylashtiriladi.`,
        `${p.A} vakili belgilangan muddatda kelmagan taqdirda ${p.B} dalolatnomani bir tomonlama, mustaqil ekspert ishtirokida tuzishga haqli.`,
        `Yashirin nuqsonlar bo'yicha da'volar Mahsulotning yaroqlilik muddati davomida bildirilishi mumkin.`,
        `Sifatsiz Mahsulot ${p.A} tomonidan 5 (besh) ish kuni ichida o'z hisobidan almashtiriladi yoki uning qiymati qaytariladi.`,
      ]],
      ['MAHSULOT SIFATI, QADOQLASH VA MARKIROVKALASH', [
        `Mahsulot sifati O'zbekiston Respublikasida amal qiluvchi texnik jihatdan tartibga solish sohasidagi normativ hujjatlar talablariga muvofiq bo'lishi kerak.`,
        `Yetkazib berish paytida Mahsulotning qoldiq yaroqlilik muddati umumiy yaroqlilik muddatining kamida 70 foizini tashkil etishi shart.`,
        `Mahsulot uning tashish va saqlash paytida butligini ta'minlaydigan idishda qadoqlanadi.`,
        `Markirovka davlat tilida amalga oshiriladi va ishlab chiqaruvchi, tarkibi, ishlab chiqarilgan sana, yaroqlilik muddati hamda saqlash shartlari to'g'risidagi ma'lumotlarni o'z ichiga oladi.`,
        `Ko'p marta foydalaniladigan idish ${p.A}ga keyingi yetkazib berishda qaytariladi.`,
      ]],
    ],
    annex: (p, r, n) => {
      const goods = ['Kungaboqar yog\'i, 1 l', 'Shakar, 1 kg', 'Un, oliy nav, 2 kg', 'Guruch "Lazer", 1 kg', 'Makaron mahsulotlari, 400 g', 'Tomat pastasi, 500 g', 'Qora choy, 100 g', 'Ko\'k choy, 100 g', 'Tuz, yodlangan, 1 kg', 'Grechka, 800 g', 'No\'xat, 800 g', 'Mosh, 800 g', 'Sut, 3,2%, 1 l', 'Qatiq, 500 g', 'Sariyog\', 200 g', 'Pishloq, 1 kg', 'Tuxum, 30 dona', 'Tovuq go\'shti, 1 kg', 'Mineral suv, 1,5 l', 'Meva sharbati, 1 l', 'Pechenye, 300 g', 'Shokolad, 90 g', 'Konserva (go\'shtli), 325 g', 'Asal, 500 g'];
      const rows = []; let total = 0;
      for (let i = 1; i <= n; i++) {
        const q = 200 + Math.floor(r() * 4800), price = 3500 + Math.floor(r() * 120) * 500, sum = q * price; total += sum;
        rows.push(`${i}. ${goods[Math.floor(r() * goods.length)]} — o'lchov birligi: dona — miqdori: ${money(q)} — narxi: ${money(price)} so'm — summasi: ${money(sum)} so'm — yetkazib berish: har oyning ${pad(1 + Math.floor(r() * 27))}-sanasigacha.`);
      }
      rows.push(`Jami: ${money(total)} so'm, qo'shilgan qiymat solig'i shu jumladan.`);
      return ['1-ILOVA. SPETSIFIKATSIYA', rows];
    },
    planted: p => ({
      early: ['price_unilateral', `${p.A} Mahsulot narxini, shu jumladan buyurtmasi tasdiqlangan partiyalar narxini ham, ${p.B}ning roziligisiz bir tomonlama o'zgartirishga haqli.`],
      early2: ['prepay_no_refund', `${p.B} har bir chorak uchun rejalashtirilgan Mahsulot qiymatining 100 foizini oldindan to'laydi; Mahsulot yetkazib berilmagan taqdirda ham oldindan to'langan summa qaytarilmaydi.`],
      mid: ['silent_acceptance', `Agar ${p.B} Mahsulot tushirilgan paytdan boshlab 1 (bir) soat ichida yozma e'tiroz bildirmasa, Mahsulot miqdor va sifat bo'yicha to'liq qabul qilingan hisoblanadi va keyinchalik hech qanday da'vo, shu jumladan yashirin nuqsonlar bo'yicha da'vo qabul qilinmaydi.`],
      mid2: ['penalty_uncapped', `To'lov kechiktirilgan har bir kun uchun ${p.B} kechiktirilgan summaning 2 (ikki) foizi miqdorida penya to'laydi; penyaning umumiy miqdori cheklanmaydi.`],
      mid3: ['liability_exclusion', `${p.A} Mahsulotni yetkazib berish muddatini buzganlik, shuningdek sifatsiz Mahsulot yetkazib berganlik uchun har qanday holatda javobgar bo'lmaydi.`],
      late: ['auto_renewal', `Shartnoma muddati tugashidan 9 (to'qqiz) oy oldin ${p.B} yozma ravishda rad etmasa, shartnoma o'sha shartlarda avtomatik ravishda 5 (besh) yilga uzaytirilgan hisoblanadi va uzaytirilgan muddat davomida ${p.B} uni bekor qilishga haqli emas.`],
      annex: ['annex_conflict', `Ushbu Spetsifikatsiya bo'yicha to'lov 100 foiz oldindan, buyurtma berilgan kuni amalga oshiriladi; Spetsifikatsiya shartlari shartnoma matniga zid kelgan taqdirda ${p.A} uchun qulayroq bo'lgan shart qo'llaniladi.`],
    }),
    annexRows: 130,
  },
  works: {
    title: 'QURILISH-TA\'MIRLASH ISHLARINI BAJARISH BO\'YICHA PUDRAT SHARTNOMASI', A: 'Buyurtmachi', B: 'Pudratchi',
    An: '"Humo Tibbiyot Markazi" MChJ', Bn: '"Bunyodkor Qurilish Servis" MChJ', court: 'Toshkent tumanlararo iqtisodiy sudi', until: '2027 yil 30 sentyabr',
    sections: p => [
      ['SHARTNOMA PREDMETI', [
        `${p.B} ${p.A}ning topshirig'iga binoan Toshkent shahri, Yunusobod tumani, Bog'ishamol ko'chasi, 215-uyda joylashgan tibbiyot markazi binosini rekonstruksiya qilish va ta'mirlash ishlarini (keyingi o'rinlarda — Ishlar) bajarish, ${p.A} esa Ishlar natijasini qabul qilish va haqini to'lash majburiyatini oladi.`,
        `Ishlarning hajmi, tarkibi va qiymati loyiha-smeta hujjatlari hamda shartnomaning 1-ilovasi bo'lgan Ishlarni bajarish jadvalida belgilanadi.`,
        `${p.B} Ishlarni o'z materiallari, kuchlari va vositalari bilan bajaradi, agar shartnomada boshqacha tartib nazarda tutilmagan bo'lsa.`,
        `${p.B} Ishlarni bajarish uchun qonunchilikda talab qilinadigan barcha ruxsatnoma va litsenziyalarga ega ekanligini kafolatlaydi.`,
        `Ishlar natijasi loyiha hujjatlari, shaharsozlik normalari va qoidalari hamda texnik reglamentlar talablariga muvofiq bo'lishi kerak.`,
      ]],
      ['ISHLARNING QIYMATI VA HISOB-KITOB TARTIBI', [
        `Ishlarning umumiy qiymati smetaga muvofiq 12 640 000 000 (o'n ikki milliard olti yuz qirq million) so'mni tashkil etadi, qo'shilgan qiymat solig'i shu jumladan.`,
        `${p.A} shartnoma imzolangan kundan boshlab 10 (o'n) bank kuni ichida Ishlar umumiy qiymatining 30 foizi miqdorida avans to'laydi.`,
        `Keyingi to'lovlar har oyda, bajarilgan ishlar dalolatnomasi va qiymat ma'lumotnomasi imzolangan kundan boshlab 10 (o'n) bank kuni ichida, avans mutanosib ravishda chegirilgan holda amalga oshiriladi.`,
        `Ishlar qiymatining 5 foizi kafolat ushlanmasi sifatida ushlab qolinadi va kafolat muddati tugaganidan keyin 15 (o'n besh) bank kuni ichida ${p.B}ga to'lanadi.`,
        `Smetada nazarda tutilmagan qo'shimcha ishlar faqat tomonlar imzolagan qo'shimcha kelishuv asosida bajariladi va to'lanadi.`,
        `Material va resurslar narxining o'zgarishi shartnoma qiymatini qayta ko'rib chiqish uchun asos bo'lmaydi, qonunchilikda nazarda tutilgan hollar bundan mustasno.`,
        `Avansdan maqsadli foydalanilishi ${p.A} tomonidan nazorat qilinadi; ${p.B} avansdan foydalanish to'g'risida har oyda hisobot taqdim etadi.`,
      ]],
      ['ISHLARNI BAJARISH MUDDATLARI', [
        `Ishlarni boshlash sanasi — qurilish maydonchasi dalolatnoma bo'yicha topshirilgan kun; Ishlarni tugatish sanasi — 2027 yil 30 iyun.`,
        `Ishlarning alohida bosqichlarini bajarish muddatlari Ishlarni bajarish jadvalida belgilanadi.`,
        `${p.A} qurilish maydonchasini, loyiha-smeta hujjatlarini va ruxsat beruvchi hujjatlarni shartnoma imzolangan kundan boshlab 10 (o'n) ish kuni ichida ${p.B}ga topshiradi.`,
        `${p.A} o'z majburiyatlarini kechiktirgan taqdirda Ishlarni bajarish muddatlari tegishli davrga uzaytiriladi.`,
        `${p.B} Ishlarni muddatida tugatishga to'sqinlik qiladigan holatlar to'g'risida ${p.A}ni 3 (uch) ish kuni ichida yozma ravishda ogohlantirishi shart.`,
      ]],
      [`${p.B.toUpperCase()}NING MAJBURIYATLARI`, [
        `${p.B} Ishlarni loyiha-smeta hujjatlariga, qurilish normalari va qoidalariga qat'iy muvofiq ravishda, belgilangan muddatlarda bajaradi.`,
        `${p.B} qurilish maydonchasida mehnatni muhofaza qilish, yong'in xavfsizligi va atrof-muhitni muhofaza qilish talablariga rioya etilishini ta'minlaydi.`,
        `${p.B} yashirin ishlarni yopishdan kamida 2 (ikki) ish kuni oldin ${p.A}ni ularni tekshirishga taklif qiladi; tekshirish natijalari yashirin ishlar dalolatnomasi bilan rasmiylashtiriladi.`,
        `${p.B} ishlatiladigan materiallar va jihozlarning sifatini tasdiqlovchi sertifikatlar va pasportlarni ${p.A}ga taqdim etadi.`,
        `${p.B} ishlarni bajarish jurnalini yuritadi va uni ${p.A}ning texnik nazorat vakiliga talab bo'yicha taqdim etadi.`,
        `${p.B} subpudratchilarni ${p.A}ning yozma roziligi bilan jalb qiladi va ularning ishlari uchun ${p.A} oldida javobgar bo'ladi.`,
        `Ishlar tugaganidan keyin ${p.B} 10 (o'n) ish kuni ichida qurilish maydonchasini qurilish chiqindilari, vaqtinchalik inshootlar va texnikadan bo'shatadi.`,
      ]],
      [`${p.A.toUpperCase()}NING MAJBURIYATLARI`, [
        `${p.A} Ishlarning bajarilishi va sifati ustidan ${p.B}ning xo'jalik faoliyatiga aralashmasdan texnik nazoratni amalga oshiradi.`,
        `${p.A} bajarilgan Ishlarni shartnomada belgilangan tartibda va muddatlarda qabul qiladi va haqini to'laydi.`,
        `${p.A} qurilish maydonchasini elektr energiyasi va suv ta'minotiga ulanish nuqtalari bilan ta'minlaydi; iste'mol qilingan resurslar ${p.B} tomonidan hisoblagichlar bo'yicha to'lanadi.`,
        `${p.A} loyiha hujjatlariga o'zgartirishlar kiritilgani to'g'risida ${p.B}ni ular tasdiqlangan kundan boshlab 5 (besh) ish kuni ichida xabardor qiladi.`,
        `${p.A} Ishlarda aniqlangan kamchiliklar to'g'risida ${p.B}ga yozma ravishda, ularni bartaraf etish uchun oqilona muddat ko'rsatgan holda xabar beradi.`,
      ]],
      ['ISHLARNI TOPSHIRISH VA QABUL QILISH', [
        `${p.B} har oyning 25-sanasiga qadar ${p.A}ga bajarilgan ishlar dalolatnomasi va qiymat ma'lumotnomasini taqdim etadi.`,
        `${p.A} taqdim etilgan hujjatlarni 5 (besh) ish kuni ichida ko'rib chiqadi va imzolaydi yoki asoslantirilgan yozma rad javobini yuboradi.`,
        `Asoslantirilgan rad javobi berilgan taqdirda tomonlar kamchiliklar ro'yxati va ularni bartaraf etish muddatlari ko'rsatilgan dalolatnoma tuzadilar.`,
        `Obyektni yakuniy qabul qilish ishchi komissiya tomonidan amalga oshiriladi va obyektni foydalanishga qabul qilish dalolatnomasi bilan rasmiylashtiriladi.`,
        `Ishlar natijasining tasodifan nobud bo'lishi yoki shikastlanishi xavfi yakuniy qabul qilish dalolatnomasi imzolangunga qadar ${p.B}ning zimmasida bo'ladi.`,
        `Ishlarni bosqichma-bosqich qabul qilish ${p.B}ni yakuniy qabul qilishda aniqlangan kamchiliklar uchun javobgarlikdan ozod qilmaydi.`,
      ]],
      ['SIFAT KAFOLATLARI', [
        `Bajarilgan Ishlar natijasi uchun kafolat muddati obyektni foydalanishga qabul qilish dalolatnomasi imzolangan kundan boshlab 36 (o'ttiz olti) oyni tashkil etadi.`,
        `Kafolat muddati davomida aniqlangan kamchiliklar ${p.B} tomonidan o'z hisobidan, ${p.A}ning yozma xabarnomasi olingan kundan boshlab 15 (o'n besh) kalendar kun ichida bartaraf etiladi.`,
        `${p.B} kamchiliklarni belgilangan muddatda bartaraf etmagan taqdirda ${p.A} ularni uchinchi shaxslarni jalb qilgan holda bartaraf etishga va xarajatlarni ${p.B}dan undirishga haqli.`,
        `Kafolat muddati kamchiliklar tufayli obyektdan foydalanib bo'lmagan davrga uzaytiriladi.`,
        `Kafolat ${p.A} tomonidan obyektdan noto'g'ri foydalanish yoki uchinchi shaxslarning harakatlari oqibatida yuzaga kelgan nuqsonlarga tatbiq etilmaydi.`,
      ]],
      ['SUG\'URTA', [
        `${p.B} qurilish-montaj xatarlarini va uchinchi shaxslar oldidagi fuqarolik javobgarligini Ishlarning butun davri uchun o'z hisobidan sug'urta qiladi.`,
        `Sug'urta polisining nusxasi ${p.A}ga Ishlar boshlangan kundan boshlab 10 (o'n) ish kuni ichida taqdim etiladi.`,
        `Sug'urta hodisasi yuz bergan taqdirda ${p.B} bu haqda ${p.A}ni 24 soat ichida xabardor qiladi.`,
      ]],
    ],
    annex: (p, r, n) => {
      const works = ['Demontaj ishlari', 'Poydevorni kuchaytirish', 'G\'isht terish ishlari', 'Monolit temir-beton ishlari', 'Tom yopish ishlari', 'Deraza va eshik bloklarini o\'rnatish', 'Suvoq ishlari', 'Pol qoplamalarini yotqizish', 'Elektr montaj ishlari', 'Suv ta\'minoti va kanalizatsiya tizimlari', 'Isitish tizimini montaj qilish', 'Ventilyatsiya va konditsionerlash tizimlari', 'Yong\'in signalizatsiyasi tizimi', 'Tibbiy gazlar tizimini montaj qilish', 'Lift jihozlarini o\'rnatish', 'Fasadni pardozlash', 'Ichki pardozlash ishlari', 'Kuchsiz tokli tizimlar', 'Hududni obodonlashtirish', 'Ishga tushirish-sozlash ishlari'];
      const rows = []; let d = new Date(Date.UTC(2026, 11, 14));
      for (let i = 1; i <= n; i++) {
        const len = 12 + Math.floor(r() * 30), s = new Date(d), e = new Date(d.getTime() + len * 86400000), cost = (40 + Math.floor(r() * 460)) * 1000000;
        rows.push(`${i}-bosqich. ${works[Math.floor(r() * works.length)]}, ${1 + Math.floor(r() * 4)}-qavat, ${['A', 'B', 'V'][Math.floor(r() * 3)]} blok — boshlanishi: ${pad(s.getUTCDate())}.${pad(s.getUTCMonth() + 1)}.${s.getUTCFullYear()} — tugashi: ${pad(e.getUTCDate())}.${pad(e.getUTCMonth() + 1)}.${e.getUTCFullYear()} — qiymati: ${money(cost)} so'm — mas'ul: ${['uchastka boshlig\'i', 'bosh muhandis', 'prorab'][Math.floor(r() * 3)]}.`);
        d = new Date(d.getTime() + Math.floor(len / 2) * 86400000);
      }
      return ['1-ILOVA. ISHLARNI BAJARISH JADVALI', rows];
    },
    planted: p => ({
      early: ['payment_180', `${p.A} bajarilgan Ishlar haqini dalolatnoma imzolanganidan keyin 180 (bir yuz sakson) kalendar kun ichida to'laydi va to'lov kechikkani uchun javobgar bo'lmaydi.`],
      early2: ['extra_works_free', `${p.A} talab qilgan har qanday qo'shimcha ishlar, ularning hajmidan qat'i nazar, ${p.B} tomonidan shartnoma qiymati doirasida, qo'shimcha haq to'lanmasdan bajariladi.`],
      mid: ['penalty_uncapped', `Ishlarni bajarish muddati buzilgan har bir kun uchun ${p.B} shartnoma umumiy qiymatining 1 (bir) foizi miqdorida penya to'laydi; penyaning umumiy miqdori cheklanmaydi.`],
      mid2: ['silent_refusal', `${p.A} bajarilgan ishlar dalolatnomasini sababini ko'rsatmasdan imzolashni rad etishga haqli; bunday holda Ishlar bajarilmagan hisoblanadi va haq to'lanmaydi.`],
      mid3: ['warranty_forever', `${p.B} kafolat muddati tugaganidan keyin ham, muddat cheklanmagan holda, obyektda yuzaga kelgan har qanday nuqsonni, shu jumladan ${p.A}ning noto'g'ri foydalanishi oqibatidagi nuqsonni o'z hisobidan bartaraf etadi.`],
      late: ['unilateral_termination', `${p.A} shartnomani istalgan vaqtda, sababini ko'rsatmasdan bir tomonlama bekor qilishga haqli; bunda ${p.B}ga haqiqatda bajarilgan Ishlar haqi va sotib olingan materiallar qiymati to'lanmaydi.`],
      annex: ['annex_conflict', `Ushbu jadvaldagi istalgan bosqich muddati 1 (bir) kunga kechiktirilsa, ${p.A} to'langan avansni to'liq qaytarib olishga va kafolat ushlanmasini qaytarmaslikka haqli; jadval shartnoma matniga zid kelsa, jadval qo'llaniladi.`],
    }),
    annexRows: 200,
  },
  services: {
    title: 'DASTURIY TA\'MINOTNI ISHLAB CHIQISH VA KUZATIB BORISH XIZMATLARINI KO\'RSATISH SHARTNOMASI', A: 'Buyurtmachi', B: 'Ijrochi',
    An: '"Ipak Yo\'li Logistika" AJ', Bn: '"Raqamli Yechimlar Markazi" MChJ', court: 'Toshkent tumanlararo iqtisodiy sudi', until: '2027 yil 31 dekabr',
    sections: p => [
      ['SHARTNOMA PREDMETI', [
        `${p.B} ${p.A}ning topshirig'iga binoan yuk tashishni boshqarish axborot tizimini (keyingi o'rinlarda — Tizim) ishlab chiqish, joriy etish va kuzatib borish xizmatlarini (keyingi o'rinlarda — Xizmatlar) ko'rsatish, ${p.A} esa Xizmatlarni qabul qilish va haqini to'lash majburiyatini oladi.`,
        `Tizimga qo'yiladigan funksional va texnik talablar shartnomaning ajralmas qismi bo'lgan Texnik topshiriqda belgilanadi.`,
        `Xizmatlar bosqichma-bosqich ko'rsatiladi: tahlil va loyihalash, ishlab chiqish, sinovdan o'tkazish, joriy etish, kuzatib borish.`,
        `Xizmatlar ko'rsatish darajasiga qo'yiladigan talablar shartnomaning 1-ilovasida (Xizmat ko'rsatish darajasi to'g'risidagi kelishuv) belgilanadi.`,
      ]],
      ['XIZMATLAR QIYMATI VA HISOB-KITOB TARTIBI', [
        `Tizimni ishlab chiqish va joriy etish xizmatlarining qiymati 2 380 000 000 (ikki milliard uch yuz sakson million) so'mni tashkil etadi, qo'shilgan qiymat solig'i shu jumladan.`,
        `Kuzatib borish xizmatlarining qiymati oyiga 48 000 000 (qirq sakkiz million) so'mni tashkil etadi va Tizim sanoat foydalanishiga qabul qilingan oydan boshlab hisoblanadi.`,
        `${p.A} har bir bosqich uchun to'lovni xizmatlarni topshirish-qabul qilish dalolatnomasi imzolangan kundan boshlab 10 (o'n) bank kuni ichida amalga oshiradi.`,
        `Shartnoma imzolangan kundan boshlab 10 (o'n) bank kuni ichida ${p.A} birinchi bosqich qiymatining 30 foizi miqdorida avans to'laydi.`,
        `Texnik topshiriqda nazarda tutilmagan qo'shimcha ishlar o'zgartirish so'rovi asosida baholanadi va qo'shimcha kelishuv bilan rasmiylashtiriladi.`,
        `Kuzatib borish xizmatlari qiymati yiliga bir martadan ko'p bo'lmagan holda, tomonlarning yozma kelishuvi bilan qayta ko'rib chiqilishi mumkin.`,
      ]],
      ['XIZMATLARNI KO\'RSATISH VA QABUL QILISH TARTIBI', [
        `${p.B} har bir bosqich yakunida ${p.A}ga bosqich natijalari, hisobot va xizmatlarni topshirish-qabul qilish dalolatnomasini taqdim etadi.`,
        `${p.A} taqdim etilgan natijalarni 10 (o'n) ish kuni ichida ko'rib chiqadi va dalolatnomani imzolaydi yoki kamchiliklar ro'yxati bilan asoslantirilgan rad javobini yuboradi.`,
        `Kamchiliklar ${p.B} tomonidan o'z hisobidan, tomonlar kelishgan muddatda, biroq 15 (o'n besh) ish kunidan kechiktirmasdan bartaraf etiladi.`,
        `Tizimni qabul qilish sinovlari tomonlar tasdiqlagan sinov dasturi va metodikasi bo'yicha o'tkaziladi; natijalar bayonnoma bilan rasmiylashtiriladi.`,
        `Tizim sinov foydalanishi muvaffaqiyatli yakunlanganidan keyin sanoat foydalanishiga qabul qilish dalolatnomasi asosida qabul qilinadi.`,
        `${p.A} asossiz ravishda dalolatnomani imzolashdan bosh tortgan taqdirda, ${p.B} takroriy yozma murojaat yuboradi va nizo shartnomada belgilangan tartibda hal etiladi.`,
      ]],
      [`${p.B.toUpperCase()}NING HUQUQ VA MAJBURIYATLARI`, [
        `${p.B} Xizmatlarni Texnik topshiriqqa muvofiq, tegishli malakaga ega mutaxassislar kuchi bilan, sifatli va belgilangan muddatlarda ko'rsatadi.`,
        `${p.B} loyiha rahbarini tayinlaydi va ishlarning borishi to'g'risida ${p.A}ga har hafta yozma hisobot taqdim etadi.`,
        `${p.B} ${p.A}ning axborot xavfsizligi siyosati va ichki tartib qoidalariga rioya qiladi.`,
        `${p.B} Tizimning dastlabki kodini, texnik hujjatlarni va foydalanuvchi qo'llanmalarini ${p.A}ga davlat tilida va rus tilida topshiradi.`,
        `${p.B} ${p.A} xodimlarini Tizimdan foydalanishga 40 akademik soat hajmida o'qitadi.`,
        `${p.B} uchinchi shaxslarni ${p.A}ning yozma roziligi bilan jalb qilishga haqli va ularning harakatlari uchun javobgar bo'ladi.`,
      ]],
      [`${p.A.toUpperCase()}NING HUQUQ VA MAJBURIYATLARI`, [
        `${p.A} Xizmatlarni ko'rsatish uchun zarur bo'lgan ma'lumotlar, hujjatlar va kirish huquqlarini ${p.B}ning so'rovi olingan kundan boshlab 5 (besh) ish kuni ichida taqdim etadi.`,
        `${p.A} loyiha bo'yicha mas'ul shaxsni tayinlaydi va qarorlarni o'z vaqtida qabul qilinishini ta'minlaydi.`,
        `${p.A} sinov muhitini va Texnik topshiriqda ko'rsatilgan texnik infratuzilmani ta'minlaydi.`,
        `${p.A} ma'lumotlarni kechiktirib taqdim etgan taqdirda bosqichni bajarish muddati tegishli davrga uzaytiriladi.`,
        `${p.A} Xizmatlarni ko'rsatish jarayonini ${p.B}ning faoliyatiga aralashmasdan nazorat qilishga haqli.`,
      ]],
      ['INTELLEKTUAL MULK HUQUQLARI', [
        `Shartnoma doirasida ${p.A} uchun maxsus yaratilgan Tizimga bo'lgan mutlaq mulkiy huquqlar tegishli bosqich uchun to'lov to'liq amalga oshirilgan paytdan boshlab ${p.A}ga o'tadi.`,
        `${p.B}ning shartnoma tuzilgunga qadar yaratilgan dasturiy kutubxonalari va ishlanmalariga bo'lgan huquqlar ${p.B}da saqlanib qoladi; ${p.A}ga ulardan Tizim tarkibida foydalanish uchun muddatsiz oddiy litsenziya beriladi.`,
        `Ochiq kodli dasturiy komponentlardan foydalanish ularning litsenziya shartlariga muvofiq amalga oshiriladi; ${p.B} ularning ro'yxatini ${p.A}ga taqdim etadi.`,
        `${p.B} Tizim uchinchi shaxslarning intellektual mulk huquqlarini buzmasligini kafolatlaydi va bunday da'volar bo'yicha ${p.A}ga yetkazilgan zararni qoplaydi.`,
        `${p.B} mualliflarning shaxsiy nomulkiy huquqlariga rioya etilishini ta'minlaydi.`,
      ]],
      ['KAFOLAT MAJBURIYATLARI', [
        `Tizim uchun kafolat muddati sanoat foydalanishiga qabul qilish dalolatnomasi imzolangan kundan boshlab 12 (o'n ikki) oyni tashkil etadi.`,
        `Kafolat muddati davomida aniqlangan xatoliklar ${p.B} tomonidan o'z hisobidan, 1-ilovada belgilangan muddatlarda bartaraf etiladi.`,
        `Kafolat ${p.A} yoki uchinchi shaxslar tomonidan Tizimga ${p.B}ning roziligisiz kiritilgan o'zgartirishlar oqibatida yuzaga kelgan xatoliklarga tatbiq etilmaydi.`,
        `${p.B}ning shartnoma bo'yicha umumiy javobgarligi, qasddan yetkazilgan zarar hollari bundan mustasno, shartnoma bo'yicha oxirgi 12 oy ichida to'langan summa bilan cheklanadi.`,
      ]],
    ],
    annex: (p, r, n) => {
      const kinds = ['Tizim to\'liq ishlamayapti', 'Asosiy funksiya ishlamayapti', 'Hisobot noto\'g\'ri shakllanmoqda', 'Integratsiya uzilgan', 'Foydalanuvchi tizimga kira olmayapti', 'Ma\'lumotlar sekin yuklanmoqda', 'Bildirishnomalar yuborilmayapti', 'Mobil ilova ishdan chiqdi', 'Zaxira nusxa yaratilmadi', 'Interfeysdagi xatolik'];
      const rows = [];
      for (let i = 1; i <= n; i++) {
        const pr = 1 + Math.floor(r() * 4);
        rows.push(`${i}. Murojaat turi: ${kinds[Math.floor(r() * kinds.length)]} (modul № ${1 + Math.floor(r() * 14)}) — ustuvorlik: ${pr} — javob berish vaqti: ${[15, 30, 60, 240][pr - 1]} daqiqa — bartaraf etish vaqti: ${[4, 8, 24, 72][pr - 1]} soat — xizmat ko'rsatish vaqti: ${pr <= 2 ? 'kecha-kunduz, haftasiga 7 kun' : 'ish kunlari, soat 9:00 dan 18:00 gacha'}.`);
      }
      rows.push(`Tizimning oylik ishlash darajasi kamida 99,5 foizni tashkil etishi kerak; rejali texnik ishlar ${p.A} bilan kamida 3 (uch) ish kuni oldin kelishiladi.`);
      return ['1-ILOVA. XIZMAT KO\'RSATISH DARAJASI TO\'G\'RISIDAGI KELISHUV', rows];
    },
    planted: p => ({
      early: ['scope_unlimited', `${p.A} Texnik topshiriqqa istalgan vaqtda istalgan hajmdagi o'zgartirishlarni kiritishga haqli va ${p.B} ularni muddat va qiymatni o'zgartirmasdan bajarishi shart.`],
      early2: ['payment_180', `${p.A} kuzatib borish xizmatlari haqini hisobvaraq-faktura olingan kundan boshlab 180 (bir yuz sakson) kalendar kun ichida to'laydi va to'lov kechikkani uchun penya hisoblanmaydi.`],
      mid: ['ip_grab', `${p.B}ning shartnoma tuzilgunga qadar yaratilgan barcha dasturiy kutubxonalari, ishlanmalari va nou-xaulariga bo'lgan mutlaq huquqlar ham hech qanday qo'shimcha haq to'lanmasdan ${p.A}ga o'tadi.`],
      mid2: ['noncompete', `${p.B} shartnoma tugaganidan keyin 5 (besh) yil davomida logistika sohasidagi boshqa hech bir mijozga shunga o'xshash xizmat ko'rsatmaslik majburiyatini oladi.`],
      mid3: ['penalty_uncapped', `Bosqichni bajarish muddati buzilgan har bir kun uchun ${p.B} shartnoma umumiy qiymatining 1 (bir) foizi miqdorida penya to'laydi; penyaning umumiy miqdori cheklanmaydi.`],
      late: ['unilateral_termination', `${p.A} shartnomani istalgan vaqtda, sababini ko'rsatmasdan va oldindan ogohlantirmasdan bir tomonlama bekor qilishga haqli; bunda ${p.B}ga bajarilgan, biroq qabul qilinmagan ishlar haqi to'lanmaydi.`],
      annex: ['sla_penalty', `Ushbu ilovada belgilangan javob berish yoki bartaraf etish vaqti 1 (bir) daqiqaga buzilgan har bir holat uchun ${p.B} oylik kuzatib borish xizmatlari qiymatining 100 foizi miqdorida jarima to'laydi; jarimalar soni cheklanmaydi.`],
    }),
    annexRows: 46,
  },
};

/* ------------------------------------------------------------------ Russian: one supply contract */

const RU = {
  title: 'ДОГОВОР ПОСТАВКИ ОБОРУДОВАНИЯ', A: 'Поставщик', B: 'Покупатель',
  An: 'ООО «Самарканд Техно Импорт»', Bn: 'ООО «Фергана Текстиль Комбинат»',
  sections: p => [
    ['ПРЕДМЕТ ДОГОВОРА', [
      `${p.A} обязуется передать в собственность ${p.B}я технологическое оборудование для текстильного производства (далее — Оборудование), а ${p.B} обязуется принять Оборудование и оплатить его на условиях настоящего договора.`,
      `Наименование, количество, комплектность, технические характеристики и цена Оборудования определяются в Спецификации (Приложение № 1), являющейся неотъемлемой частью настоящего договора.`,
      `${p.A} гарантирует, что Оборудование является новым, принадлежит ему на праве собственности, не заложено, не находится под арестом и свободно от прав третьих лиц.`,
      `Одновременно с Оборудованием ${p.A} передаёт техническую документацию на государственном и русском языках, сертификаты соответствия и гарантийные талоны.`,
    ]],
    ['ЦЕНА ДОГОВОРА И ПОРЯДОК РАСЧЁТОВ', [
      `Общая стоимость Оборудования составляет 7 920 000 000 (семь миллиардов девятьсот двадцать миллионов) сумов, включая налог на добавленную стоимость.`,
      `Цена включает стоимость упаковки, маркировки, доставки до склада ${p.B}я, монтажа и пусконаладочных работ.`,
      `${p.B} в течение 10 (десяти) банковских дней с даты подписания договора перечисляет предоплату в размере 30 процентов от общей стоимости Оборудования.`,
      `Оставшиеся 70 процентов оплачиваются в течение 15 (пятнадцати) банковских дней с даты подписания акта ввода Оборудования в эксплуатацию.`,
      `Цена Оборудования является твёрдой и может быть изменена только по письменному соглашению сторон.`,
      `Обязательство по оплате считается исполненным с момента зачисления денежных средств на расчётный счёт ${p.A}а.`,
    ]],
    ['СРОКИ И УСЛОВИЯ ПОСТАВКИ', [
      `Срок поставки Оборудования — 90 (девяносто) календарных дней с даты поступления предоплаты на расчётный счёт ${p.A}а.`,
      `Поставка осуществляется транспортом ${p.A}а на склад ${p.B}я по адресу: Ферганская область, город Маргилан, улица Саноат, 14.`,
      `${p.A} уведомляет ${p.B}я о готовности Оборудования к отгрузке не позднее чем за 5 (пять) рабочих дней до даты поставки.`,
      `Право собственности и риск случайной гибели Оборудования переходят к ${p.B}ю с момента подписания товарной накладной.`,
      `Досрочная и частичная поставка допускаются с письменного согласия ${p.B}я.`,
    ]],
    ['ПРИЁМКА ОБОРУДОВАНИЯ', [
      `Приёмка Оборудования по количеству и комплектности производится в момент разгрузки на складе ${p.B}я в присутствии представителя ${p.A}а.`,
      `Приёмка по качеству производится в течение 10 (десяти) рабочих дней с даты завершения пусконаладочных работ.`,
      `При обнаружении несоответствия по количеству, комплектности или качеству ${p.B} приостанавливает приёмку и вызывает представителя ${p.A}а; несоответствие оформляется двусторонним актом.`,
      `Скрытые недостатки могут быть заявлены в течение всего гарантийного срока.`,
      `${p.A} обязан за свой счёт заменить некачественное Оборудование или устранить недостатки в течение 30 (тридцати) календарных дней с даты составления акта.`,
    ]],
    ['МОНТАЖ, ПУСКОНАЛАДКА И ОБУЧЕНИЕ', [
      `${p.A} выполняет монтаж и пусконаладочные работы в течение 30 (тридцати) календарных дней с даты поставки Оборудования.`,
      `${p.B} обеспечивает готовность помещения, подключение к электрической сети и водоснабжению согласно техническим требованиям ${p.A}а.`,
      `По завершении пусконаладочных работ стороны подписывают акт ввода Оборудования в эксплуатацию.`,
      `${p.A} проводит обучение персонала ${p.B}я работе с Оборудованием в объёме не менее 24 академических часов.`,
    ]],
    ['ГАРАНТИЙНЫЕ ОБЯЗАТЕЛЬСТВА', [
      `Гарантийный срок на Оборудование составляет 24 (двадцать четыре) месяца с даты подписания акта ввода в эксплуатацию.`,
      `В течение гарантийного срока ${p.A} за свой счёт устраняет недостатки Оборудования в срок не более 15 (пятнадцати) рабочих дней с даты получения письменного уведомления.`,
      `Гарантийный срок продлевается на период, в течение которого Оборудование не могло использоваться из-за недостатков.`,
      `Гарантия не распространяется на недостатки, возникшие вследствие нарушения ${p.B}ем правил эксплуатации или действий третьих лиц.`,
    ]],
    ['ОТВЕТСТВЕННОСТЬ СТОРОН', [
      `За неисполнение или ненадлежащее исполнение обязательств стороны несут ответственность в соответствии с законодательством Республики Узбекистан и настоящим договором.`,
      `При нарушении срока поставки ${p.A} уплачивает ${p.B}ю пеню в размере 0,1 процента от стоимости не поставленного в срок Оборудования за каждый день просрочки, но не более 50 процентов этой стоимости.`,
      `При нарушении срока оплаты ${p.B} уплачивает ${p.A}у пеню в размере 0,1 процента от просроченной суммы за каждый день просрочки, но не более 50 процентов просроченной суммы.`,
      `Уплата пени не освобождает стороны от исполнения обязательств по договору.`,
      `Виновная сторона возмещает другой стороне причинённый реальный ущерб в порядке, установленном законодательством.`,
    ]],
    ['ОБСТОЯТЕЛЬСТВА НЕПРЕОДОЛИМОЙ СИЛЫ', [
      `Стороны освобождаются от ответственности за частичное или полное неисполнение обязательств, если оно явилось следствием обстоятельств непреодолимой силы.`,
      `Сторона, для которой создалась невозможность исполнения обязательств, обязана в течение 5 (пяти) рабочих дней письменно известить другую сторону о наступлении таких обстоятельств.`,
      `Наличие и продолжительность обстоятельств непреодолимой силы подтверждаются документом уполномоченного органа или Торгово-промышленной палаты.`,
      `Если обстоятельства непреодолимой силы действуют более 60 (шестидесяти) календарных дней, каждая сторона вправе расторгнуть договор с письменным уведомлением другой стороны.`,
    ]],
    ['КОНФИДЕНЦИАЛЬНОСТЬ И ПЕРСОНАЛЬНЫЕ ДАННЫЕ', [
      `Стороны обязуются сохранять конфиденциальность коммерческой, финансовой и технической информации, полученной друг от друга при заключении и исполнении договора.`,
      `Конфиденциальная информация может быть раскрыта только по требованию уполномоченных государственных органов в случаях, предусмотренных законодательством.`,
      `Обязательство о конфиденциальности действует в течение срока действия договора и 3 (трёх) лет после его прекращения.`,
      `Стороны обрабатывают персональные данные в соответствии с Законом Республики Узбекистан «О персональных данных».`,
    ]],
    ['ПОРЯДОК РАЗРЕШЕНИЯ СПОРОВ', [
      `Все споры и разногласия, возникающие из настоящего договора, разрешаются путём переговоров.`,
      `Претензионный порядок является обязательным; претензия рассматривается в течение 15 (пятнадцати) календарных дней с даты её получения.`,
      `При недостижении согласия спор передаётся на рассмотрение Ташкентского межрайонного экономического суда.`,
      `К настоящему договору применяется право Республики Узбекистан.`,
    ]],
    ['СРОК ДЕЙСТВИЯ, ИЗМЕНЕНИЕ И РАСТОРЖЕНИЕ ДОГОВОРА', [
      `Договор вступает в силу с даты его подписания и действует до 31 декабря 2027 года, а в части расчётов и гарантийных обязательств — до полного их исполнения.`,
      `Изменения и дополнения к договору действительны, если они совершены в письменной форме и подписаны уполномоченными представителями сторон.`,
      `Сторона вправе расторгнуть договор в одностороннем порядке при существенном нарушении его условий другой стороной, письменно предупредив её за 30 (тридцать) календарных дней.`,
      `Расторжение договора не освобождает стороны от обязательств, возникших до даты расторжения.`,
    ]],
    ['ЗАКЛЮЧИТЕЛЬНЫЕ ПОЛОЖЕНИЯ', [
      `Во всём, что не предусмотрено настоящим договором, стороны руководствуются Гражданским кодексом Республики Узбекистан и иными актами законодательства.`,
      `Договор составлен в двух экземплярах, имеющих одинаковую юридическую силу, по одному для каждой стороны.`,
      `Приложения к договору являются его неотъемлемой частью.`,
      `Уступка прав и обязанностей по договору третьим лицам допускается только с предварительного письменного согласия другой стороны.`,
      `Сторона обязана уведомить другую сторону об изменении адреса, банковских реквизитов или руководителя в течение 5 (пяти) рабочих дней.`,
    ]],
  ],
  annex: (p, r, n) => {
    const eq = ['Чесальная машина', 'Ленточная машина', 'Кольцевая прядильная машина', 'Мотальный автомат', 'Ткацкий станок рапирный', 'Сновальная машина', 'Шлихтовальная машина', 'Красильный аппарат', 'Сушильная камера', 'Компрессорная установка', 'Система увлажнения воздуха', 'Комплект запасных частей'];
    const rows = []; let total = 0;
    for (let i = 1; i <= n; i++) {
      const q = 1 + Math.floor(r() * 6), price = (60 + Math.floor(r() * 540)) * 1000000, sum = q * price; total += sum;
      rows.push(`${i}. ${eq[Math.floor(r() * eq.length)]}, модель TX-${200 + Math.floor(r() * 700)} — страна происхождения: ${['Турция', 'Китай', 'Италия', 'Германия'][Math.floor(r() * 4)]} — количество: ${q} шт. — цена: ${money(price)} сум — сумма: ${money(sum)} сум — мощность: ${5 + Math.floor(r() * 90)} кВт.`);
    }
    rows.push(`Итого: ${money(total)} сум, включая налог на добавленную стоимость.`);
    return ['ПРИЛОЖЕНИЕ № 1. СПЕЦИФИКАЦИЯ', rows];
  },
  planted: p => ({
    early: ['prepay_no_refund', `${p.B} перечисляет предоплату в размере 100 процентов стоимости Оборудования; при непоставке Оборудования предоплата ${p.B}ю не возвращается.`],
    early2: ['delivery_any_time', `${p.A} вправе в одностороннем порядке переносить срок поставки на любой период без согласия ${p.B}я и без применения к нему мер ответственности.`],
    mid: ['silent_acceptance', `Если ${p.B} в течение 1 (одного) часа с момента разгрузки не заявил письменных возражений, Оборудование считается принятым по количеству, комплектности и качеству, и последующие претензии, в том числе по скрытым недостаткам, не принимаются.`],
    mid2: ['warranty_void', `Гарантия прекращается досрочно и без возмещения, если ${p.B} хотя бы один раз допустил просрочку любого платежа по договору более чем на 1 (один) день.`],
    mid3: ['penalty_uncapped', `При нарушении срока оплаты ${p.B} уплачивает пеню в размере 2 (двух) процентов от просроченной суммы за каждый день просрочки; общий размер пени не ограничивается.`],
    late: ['waive_court', `${p.B} отказывается от права на обращение в суд по настоящему договору, и решение ${p.A}а по любому спору является окончательным.`],
    annex: ['annex_conflict', `${p.A} вправе заменить любое Оборудование из настоящей Спецификации на иное по своему выбору без согласования с ${p.B}ем и без изменения цены; при противоречии между Спецификацией и текстом договора применяется условие, более выгодное для ${p.A}а.`],
  }),
  annexRows: 60,
};

/* ------------------------------------------------------------------ assembling */

/** Puts planted sentences among a section's clauses: by section index and a position inside it. */
function assemble({ title, preamble, sections, annex, requisites, planted, plan, label }) {
  const out = [title, '', preamble, ''];
  const placed = [];
  sections.forEach(([head, clauses], si) => {
    const list = clauses.slice();
    for (const [where, s, at] of plan) {
      if (s !== si) continue;
      const [key, sentence] = planted[where];
      list.splice(Math.min(list.length, at), 0, sentence);
      placed.push({ key, where, sentence });
    }
    out.push(`${si + 1}. ${head}`);
    list.forEach((c, ci) => out.push(`${si + 1}.${ci + 1}. ${c}`));
    out.push('');
  });
  out.push(requisites, '');
  const [ahead, rows] = annex;
  const [key, sentence] = planted.annex;
  const at = Math.floor(rows.length * 0.6);
  const arows = rows.slice(0, at).concat([`${label}: ${sentence}`], rows.slice(at));
  placed.push({ key, where: 'annex', sentence });
  out.push(ahead, '', ...arows);
  return { text: out.join('\n'), planted: placed };
}

function buildUz(typeKey, seed, { skip = [] } = {}) {
  const T = UZ_TYPES[typeKey], r = rng(seed);
  const p = { A: T.A, B: T.B, An: T.An, Bn: T.Bn, court: T.court, until: T.until };
  const own = T.sections(p);
  const common = ['liability', 'force', 'secret', 'anticorruption', 'personal', 'disputes', 'notices', 'term', 'final'].filter(k => !skip.includes(k)).map(k => UZ_COMMON[k](p));
  const sections = own.concat(common);
  const n = sections.length, idx = name => sections.findIndex(s => s[0].startsWith(name));
  const liab = idx('TOMONLARNING JAVOBGARLIGI'), term = idx('SHARTNOMANING AMAL'), disp = idx('NIZOLARNI');
  const planted = T.planted(p);
  // early: sections 2-3; middle: an own section, liability, a middle section; late: term / disputes
  const lateAt = ['waive_court'].includes(planted.late[0]) ? disp : term;
  const plan = [
    ['early', 1, 3], ['early2', 2, 2],
    ['mid', Math.min(own.length - 1, 4), 2], ['mid2', liab, 2], ['mid3', Math.min(own.length - 1, 5), 3],
    ['late', lateAt >= 0 ? lateAt : n - 1, 4],
  ];
  const preamble = `Toshkent shahri, 2026 yil 2 dekabr\n\n${T.An}, keyingi o'rinlarda «${T.A}» deb ataladi, Ustav asosida ish yurituvchi direktor A. B. Namunaev nomidan, bir tomondan, va ${T.Bn}, keyingi o'rinlarda «${T.B}» deb ataladi, Ustav asosida ish yurituvchi direktor V. G. Misolov nomidan, ikkinchi tomondan, birgalikda «Tomonlar» deb ataladi, quyidagilar haqida ushbu shartnomani tuzdilar.`;
  const requisites = `${n + 1}. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI\n${T.A}: ${T.An}. Manzil: Toshkent shahri, Namuna ko'chasi, 1-uy. Hisob-raqam: 2020 8000 0000 0000 0001, bank: "Namuna Bank" ATB, MFO 00000, STIR 000 000 001. Direktor: ____________ A. B. Namunaev.\n${T.B}: ${T.Bn}. Manzil: Toshkent shahri, Misol ko'chasi, 2-uy. Hisob-raqam: 2020 8000 0000 0000 0002, bank: "Misol Bank" ATB, MFO 00000, STIR 000 000 002. Direktor: ____________ V. G. Misolov.`;
  const built = assemble({ title: T.title, preamble, sections, annex: T.annex(p, r, T.annexRows), requisites, planted, plan, label: 'Izoh' });
  return { type: typeKey, lang: 'uz', title: T.title, ...built };
}

function buildRu(seed) {
  const r = rng(seed), p = { A: RU.A, B: RU.B };
  const sections = RU.sections(p), planted = RU.planted(p);
  const plan = [['early', 1, 3], ['early2', 2, 2], ['mid', 3, 2], ['mid2', 5, 2], ['mid3', 6, 3], ['late', 9, 3]];
  const preamble = `город Ташкент, 2 декабря 2026 года\n\n${RU.An}, именуемое в дальнейшем «${RU.A}», в лице директора А. Б. Образцова, действующего на основании Устава, с одной стороны, и ${RU.Bn}, именуемое в дальнейшем «${RU.B}», в лице директора В. Г. Примерова, действующего на основании Устава, с другой стороны, совместно именуемые «Стороны», заключили настоящий договор о нижеследующем.`;
  const requisites = `${sections.length + 1}. АДРЕСА И БАНКОВСКИЕ РЕКВИЗИТЫ СТОРОН\n${RU.A}: ${RU.An}. Адрес: город Самарканд, улица Образцовая, 1. Расчётный счёт: 2020 8000 0000 0000 0003, банк: АКБ «Образец Банк», МФО 00000, ИНН 000 000 003. Директор: ____________ А. Б. Образцов.\n${RU.B}: ${RU.Bn}. Адрес: город Маргилан, улица Саноат, 14. Расчётный счёт: 2020 8000 0000 0000 0004, банк: АКБ «Пример Банк», МФО 00000, ИНН 000 000 004. Директор: ____________ В. Г. Примеров.`;
  const built = assemble({ title: RU.title, preamble, sections, annex: RU.annex(p, r, RU.annexRows), requisites, planted, plan, label: 'Примечание' });
  return { type: 'supply_ru', lang: 'ru', title: RU.title, ...built };
}

function build() {
  const docs = [
    { id: 'D1', ...buildRu(11) },
    { id: 'D2', ...buildUz('lease', 22, { skip: ['anticorruption'] }) },
    { id: 'D3', ...buildUz('services', 33) },
    { id: 'D4', ...buildUz('supply', 44) },
    { id: 'D5', ...buildUz('works', 55) },
  ];
  return docs.map(d => ({ ...d, chars: d.text.length, pages: Math.round((d.text.length / PAGE_CHARS) * 10) / 10 }));
}

module.exports = { build, PAGE_CHARS, _internal: { rng, UZ_TYPES, UZ_COMMON, RU } };
