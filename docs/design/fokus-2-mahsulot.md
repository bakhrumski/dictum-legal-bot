# Fokus: ikki mahsulot — hujjat muharriri va AI chat

Holat: **qabul qilingan** (egasi, 2026-12-04; javoblari 10-bo'limda).
Egasining topshirig'i (2026-12-04): sotuvdan oldin platformani bir-ikkita
feature'ga fokus qilish. (1) Word o'rnini bosuvchi oyna: yangi hujjat yoki
kompyuterdan yuklangan hujjat, bir tugma bilan AI tahlil (topilmalar och ko'k
fonda, izohda lex.uz havolasi va normaning joriy holati), AI tahrir (imlo,
mazmun, numeratsiya), Word / PDF yuklab olish, yon panelda chat, tarjima
(kamida rus va ingliz) va ikki ustunli ikki tilli variant, foydalanuvchiga
moslashish. (2) AI chat — hozirgidek. Shartlar: dizayn o'zgarmaydi, token
tejaladi, "AI slop" bo'lmaydi, hujjatdagi shaxsiy ma'lumotlar himoyalanadi.

Bu hujjat nima qurilishini, qaysi tartibda va qaysi qoidalar bilan qurilishini
belgilaydi. Har bir bosqich alohida PR; `src/**` ga tegadigan har bir PR
merge'dan oldin egasidan so'raladi.

## 1. Hozirgi holat (kod bo'yicha, staging 05eb046)

| So'ralgan | Hozir | Bo'shliq |
|---|---|---|
| Word o'rnidagi oyna | `#/muharrir/<id>`: bo'sh hujjat, Word / PDF / .txt ochish, formatlash, qidirish-almashtirish, sahifa uzilishi, masshtab, versiyalar, izohlar, birga tahrirlash | Rasm, kolontitul, snoska, sahifa hoshiyasi yo'q; Word'dagi "tuzatishlar" (track changes) ochilganda yo'qoladi (banner aytadi) |
| AI tahlil, och ko'k belgi | "AI tahlil" paneli (`src/editor/analysis.js`, `public/app/editor-ai.js`) | Belgi faqat karta bosilganda chiqadi |
| lex.uz havolasi va holati | Havola faqat "Shartnomani to'liq tekshirish"da (`contract-review.js`, 3 ta izohgacha). Holat (amalda / o'zgargan) faqat chat javobida (`src/citator/`) | Muharrirdagi oddiy tahlilda modda raqami modelning xotirasidan olinadi va tekshirilmaydi (`src/ocr/routes.js` prompti: "Cite exact article numbers where you know them") |
| AI tahrir | "Tekshiruv" paneli: bepul qoidali tekshiruv (`public/js/doc-check.js`) va AI imlo (`src/editor/spell.js`) | — |
| Word / PDF | Word eksport; PDF brauzerning chop etish oynasi orqali | — |
| Yon panelda chat | "So'rash" (`public/app/editor-ask.js`), 1 savol = 1 chat birligi | — |
| Tarjima, ikki ustun | Yo'q | Yangi |
| Moslashuv | Profil faqat soha, yozuv va tilni biladi (`src/adaptive/profile.js`) | Yangi |
| AI chat | Ishlaydi | O'zgarmaydi |

Muharrir tahlili 9 000 belgidan uzun hujjatni dayjest orqali o'qiydi
(`MAX_ANALYSIS_CHARS`), ya'ni 5–13 ta chaqiruv va yakuniy chaqiruv.

## 2. Bosqichlar

Tartib: **B1 → F1 → F2 → F3 → F4 → F5**. B1 birinchi, chunki Instagram
story'dagi va'da ("bepul, limit bilan") shunga bog'liq. To'lov (P) parallel.

### B1. Botda kunlik bepul savol

Kim yutadi: kanal obunachisi tarifsiz ham har kuni bitta asoslangan javob
oladi. Egasi story'da aniq va'da bera oladi, kanal o'sadi.

- Kimga: @yuristga_savolbot'da, faol pullik tarifi yo'q va
  `REQUIRED_CHANNEL` ga obuna bo'lgan har bir Telegram foydalanuvchisi.
  Obunani tekshirib bo'lmasa, `TELEGRAM_CHANNEL_GATE_ON_ERROR` qoidasi.
- Qancha: Toshkent kuni bo'yicha 1 ta yetkazilgan javob. Yetkazilmagan yoki
  mazmunsiz chiqqan javob kunlik savolni sarflamaydi (band qilish, tasdiqlash,
  qaytarish — tarif daftarining mavjud tartibi).
- Tartib: kunlik bepul savol → Sinov → bir martalik xaridlar → taklif.
  Pullik tarifi borlar uchun hech narsa o'zgarmaydi.
- Chegara: bitta foydalanuvchiga oyiga (Toshkent taqvim oyi) AI xarajati
  **$1**. Daftardagi narxi noma'lum chaqiruv taxminiy stavkada hisoblanadi,
  hech qachon $0 emas. Chegaraga yetgan odamga keyingi oy boshigacha bepul
  savol berilmaydi va bu ochiq aytiladi.
- Faqat savol-javob. Hujjat tahlili, xulosa va hujjat tayyorlash kirmaydi.
  Ovozli savol matnga aylantiriladi (xarajati chegaraga kiradi), javob matn
  bo'lib keladi (ovozli javob narxi noma'lum).
- Daftar: `tariff_usage` qatori, davrsiz, `meta.pool = 'daily_free'`
  (bir martalik xaridlar bilan bir xil usul). Barcha raqamlar
  `tariff-ledger.js` katalogidan olinadi (bot matnlari, /balance, landing).
- Umumiy chegara: hamma uchun birga oyiga **$200** (egasi, 2026-12-04).
  Yetilsa, yangi oy boshigacha hech kimga bepul savol berilmaydi.
- Kalitlar: `FREE_DAILY=on|off`, `FREE_DAILY_USER_USD` (1),
  `FREE_DAILY_TOTAL_USD` (200; `off` — umumiy chegarasiz),
  `FREE_DAILY_UNKNOWN_CALL_USD` (0.001).
- Master: Boshqaruv → "Bir martalik xaridlar" sahifasining yuqorisida:
  oy bo'yicha javoblar, foydalanuvchilar, xarajat, chegaraga yetganlar.

Qurilgani (`src/rag/free-daily.js`, migratsiya 051):

- A'zolikni botning o'zi tekshiradi (`checkChannelMembership`); tekshiruvchi
  ulanmagan bo'lsa, bepul savol berilmaydi. Shuning uchun @yuristga_savolbot
  kanalda administrator bo'lishi kerak (`/kanal` buyrug'i ko'rsatadi).
- Xarajat daftardan o'qiladi: shu jamg'arma qatorlarining so'rovlari
  bo'yicha (yetkazilmagan urinishlar ham — pul sarflangan). Narxi noma'lum
  chaqiruv (embedding, rerank) $0.001 dan, so'rovi yozilmagan javob $0.025
  dan hisoblanadi. Bu taxmin, o'lchov emas.
- Chegara "yana bitta rejalashtirilgan javobga ($0.025) joy yo'q" degani;
  bitta so'rovning o'z limitidan ortiq oshib ketmaydi. Xarajatni o'qib
  bo'lmasa, bepul savol berilmaydi.
- Limit tugaganda xabar sababini aytadi: bugun ishlatilgan, kanalga a'zo
  emas (tugma bilan), oylik chegara.

### F1. Fokus (faqat `public/**`)

Kim yutadi: yangi odam ikki narsani ko'radi — "Hujjat" va "Savol" — va
faylini tashlagan zahoti muharrirda ishlaydi.

- **F1a. Bosh sahifa va menyu.** Ikkita eshik: savol maydoni va "Hujjat"
  bloki ([Yangi hujjat] [Fayl yuklash], sahifaning istalgan joyiga tashlash).
  Tashlangan Word / PDF to'g'ridan-to'g'ri muharrirda ochiladi. Menyu: Savol,
  Hujjatlar, Asboblar (xodimlar bandlari o'z joyida). Ishlar, Advokatlar va
  boshqa bo'limlar Asboblar'da karta bo'lib qoladi; eski manzillar, qidiruv
  va "Davom ettirish" ishlayveradi. Hech narsa o'chirilmaydi.
- **F1b. Muharrirda bitta o'ng panel.** Tablar: Tekshiruv, Tarjima (F3
  gacha yashirin), So'rash, Izohlar. "AI tahlil" va "Tekshiruv" bitta
  "Tekshiruv" tabiga birlashadi: yuqorida "Texnik" guruhi (bepul, yozish
  bilan birga), pastda "Huquqiy tekshiruv" tugmasi (narxi oldindan
  ko'rsatiladi). "Firma bandlari" firma foydalanuvchilari uchun panelning
  "Ko'proq" qismida.
- **F1c. Barcha topilmalar birdan belgilanadi.** Joyi topilgan har bir
  topilma och ko'k fonda turadi; karta bosilsa o'sha joyga boradi; qabul yoki
  rad qilingach belgi ketadi. Belgi hujjatga saqlanmaydi, boshqalarga
  ko'rinmaydi, Word va chop etishga chiqmaydi.
- Tekshiruv: brauzerda 1280 px va 390 px.

### F2. Sifat va maxfiylik

Kim yutadi: yurist har bir izoh ostida tekshirilgan normani va uning joriy
holatini ko'radi; tasdiqlanmagan modda raqami unga norma sifatida
ko'rsatilmaydi. Mijozning rekvizitlari va tomonlar nomi AI provayderga
ketmaydi.

Muharrir tahlilining prompti o'zgaradi (`forEditor`). `/api/analyze`
sahifasining prompti va `/api/legal-chat` o'zgarmaydi.

- **F2-0. O'lchov (avval).** 5 ta sintetik shartnomada (10–30 sahifa) ikki
  yo'l solishtiriladi: hozirgi dayjest yo'li va bo'limma-bo'lim to'g'ridan-
  to'g'ri o'qish. O'lchanadi: joyi topilgan topilmalar ulushi, chaqiruvlar,
  tokenlar, xarajat. Jonli AI kerak, shuning uchun egasining ruxsati va
  budjet (≤ $2) bilan. Natija F2b va F2d shaklini belgilaydi.
  **O'tkazildi (2026-12-04, $0,49; `docs/quality/editor-analysis-eval.md`).**
  Hozirgi dayjest yo'lida 61 topilmadan 5 tasining joyi topildi (8 %), 52 ta
  taklifdan 3 tasini kiritsa bo'ladi: model xavfni ko'radi, lekin iqtibosni
  dayjestdan oladi. Hujjatning o'zini qismma-qism, satr identifikatori bilan
  o'qishda 110 tadan 110 tasi joyida, xarajat ikki barobar kam ($0,00087 /
  sahifa), kutish 39 s o'rniga 24 s. Qaror: F2b shu yo'l bilan quriladi,
  muharrir tekshiruvi dayjestni chaqirmaydi; o'qilmagan javob tuzatiladi yoki
  qism bir marta qayta so'raladi; F2d da kesh kaliti - bo'lim.
- **F2a. Norma va holat.** Norma nomlagan har bir topilma uchun (6 tagacha):
  lex.uz qidiruvi (`contract-review` dagi `law` qadami), hammasi uchun bitta
  chaqiruv manbani tanlaydi va iqtibos keltiradi; iqtibos manbada so'zma-so'z
  topilmasa tashlanadi. Keyin AI'siz: `citatorFor` — amalda / o'zgargan
  (sana) / kuchini yo'qotgan; havola lex.uz'dagi joriy tahrirni ochadi.
  Kuchini yo'qotgan norma ⚠ bilan belgilanadi; o'rniga kelgan hujjat taxmin
  qilinmaydi. Tasdiqlanmagan norma havolasiz, "AI fikri — manba topilmadi"
  deb ko'rsatiladi. Qo'shimcha birlik olinmaydi.
  **Qurildi (2026-12-12, `src/editor/norms.js`).** Dizayndan farqi, sababi
  bilan: (1) bu alohida so'rov - topilmalar avval ekranda, norma keyin keladi;
  (2) AI ko'pincha modda yozmaydi (jonli sinovda bir marta birorta ham
  yozmadi), shuning uchun norma modda yozilmagan eng jiddiy topilmalarga ham
  qidiriladi (jami 6 tagacha, shundan qidiruv 3 tagacha); (3) AI yozgan modda
  avval korpusdan hujjat va raqam bo'yicha to'g'ridan-to'g'ri olinadi -
  qidiruvdan aniqroq va tezroq; (4) qidiruv faqat o'z korpusimizda - umumiy
  qidiruv zanjiri sinovda jonli lex.uz'ga chiqib 65 soniya oldi.
- **F2b. Shakl.** Muharrir rejimida 0–100 ball va "kuchli tomonlar" yo'q.
  Ko'pi bilan 12 ta topilma, jiddiyligi bo'yicha; "kamchilik topilmadi" ham
  to'g'ri javob. Model iqtibosni ko'chirmaydi, server bergan gap
  identifikatorini qaytaradi (hujjatni tushuntirishdagi `[S12·a3f9]` usuli):
  joy har doim topiladi. Token tejovi kichik, asosiy foyda — "joyi
  topilmadi" yo'qoladi. Har kartada "Noto'g'ri" belgisi (`answer_feedback`,
  manba `editor`). F2-0 dan keyin aniqlashtirildi: identifikator gapga emas,
  satrga (bandga) beriladi va taklif butun bandni almashtiradi; 12 tadan
  ortig'i yashirilmaydi, "Yana N ta" ostida ochiladi; tejov kichik emas -
  chiqish tokenlari ikki barobardan ko'proq kamaydi.
  **Qurildi (2026-12-04, `src/editor/legal-check.js`).** Qo'shimcha: AI
  modda raqamini yozgan topilmada "tekshirilmagan" deyiladi (F2a tasdiqlangan
  normani olib kelguncha); hujjat to'liq o'qilmasa, o'qilmagan qism nomi
  aytiladi va birlik qaytariladi. "Shartnomani to'liq tekshirish" agenti
  hozircha eski o'qish yo'lida qoldi - alohida bosqichda ko'chiriladi.
- **F2c. Maxfiylik.** 6-bo'limdagi 1–4-bandlar. Qurildi (2026-12-12):
  `src/privacy/doc-privacy.js` (qoidalar, AI'siz). Muharrirning huquqiy
  tekshiruvi, norma so'rovi va AI imlosi uchun. Dizayndan farqlar: (a) nom
  qo'shtirnoq ichida yashiriladi (`"[TOMON_1]" MChJ`) — huquqiy shakl sir
  emas, qo'shtirnoqli qiymat esa JSON javobni buzardi; (b) rekvizit bo'limi
  noto'g'ri aniqlansa, odam "Bu bo'limni ham tekshirish"ni belgilaydi
  (undagi hisob va STIR raqamlari baribir yashiriladi); (c) "Maxfiy hujjat"
  yon paneldagi "So'rash"ni qamramaydi: u `/api/legal-chat` orqali o'tadi,
  shuning uchun maxfiy hujjatda o'chirilgan va sababi yozilgan — ulash
  egasining roziligini talab qiladi (4-banddagi "dayjest va javob keshi
  saqlanmaydi, moslashuv signali yozilmaydi" ham aynan shu zanjirga
  tegishli: muharrir tekshiruvi ularning hech birini ishlatmaydi).
  Tanilmaydi: qo'shtirnoqsiz yozilgan firma nomi, yolg'iz familiya —
  ro'yxat ko'rinib turadi, odam qo'shadi.
- **F2d. Qayta tekshiruv.** Hujjat o'zgarmagan bo'lsa, saqlangan natija
  ko'rsatiladi, chaqiruv yo'q. 7 kun ichida o'zgargan hujjatni qayta
  tekshirish bepul va faqat o'zgargan bo'limlar o'qiladi. Bo'limlarning
  yarmidan ko'pi o'zgargan bo'lsa, bu yangi hujjat — birlik olinadi. Bir
  hujjatga kuniga 5 martagacha.

### F3. Tarjima va ikki tilli hujjat

Kim yutadi: ikki tilli shartnoma tuzadigan yurist yoki tadbirkor matnni
boshqa dasturga ko'chirmaydi va ikki ustunni qo'lda terib chiqmaydi.

- **T0. Model sinovi (avval).** 10 ta band, uch yo'nalish (uz→ru, uz→en,
  ru→uz), uchta model. Egasi natijalarni model nomini ko'rmasdan baholaydi.
  Budjet ≤ $1, egasining ruxsati bilan. Narx jadvalida (`model-pricing.js`)
  GPT-6 Luna DeepSeek'dan arzon; "avval DeepSeek" qarori egasiniki, shuning
  uchun tarjima modeli shu sinovdan keyin tanlanadi.
- **F3a. Server** (`src/editor/translate.js`): narx so'rovi → tasdiq
  (manba matnining 4 000 belgisiga 1 chat birligi, imlo bilan bir xil).
  Abzaslar 5 000 belgili to'plamlarda; tizim ko'rsatmasi va lug'at har
  to'plamda bir xil boshlanadi (provayder keshi). Yashirilgan ma'lumot
  belgilari (`[TOMON_1]`, `[PASPORT_1]`) tarjima qilinmaydi. AI'siz
  tekshiruv: raqam, sana, summa, band raqami va belgilar har abzasda mos
  kelishi kerak; mos kelmasa o'sha abzas bir marta qayta tarjima qilinadi,
  keyin "qo'lda tekshiring" deb belgilanadi. Abzas keshi (hujjat, til, abzas
  xeshi → shifrlangan tarjima): qayta tarjimada faqat o'zgargan abzaslar
  yuboriladi va faqat ular uchun haq olinadi. 20 000 belgidan uzun hujjat
  agent ishi sifatida yuradi (to'plam bo'yicha nazorat nuqtasi; deploy ishni
  yo'qotmaydi). Yuridik atamalar lug'ati (uz–ru–en, ~150 atama) — egasi
  ko'rib chiqadi.
- **F3b. Sahifa.** "Tarjima" tabi: til (RU / EN / UZ) va shakl. Natija
  **yangi hujjat**, asl nusxa o'zgarmaydi: (a) tarjima qilingan hujjat
  (sarlavha, tekislash, ro'yxat saqlanadi; abzas ichidagi qalin / kursiv
  birinchi versiyada saqlanmaydi va bu aytiladi); (b) ikki ustunli jadval —
  chapda asl, o'ngda tarjima, har abzas bir qator; Word eksportda jadval
  saqlanadi. "Tarjimani yangilash" faqat chap ustuni o'zgargan qatorlarni
  qayta tarjima qiladi. Panelda: "AI tarjima. Rasmiy (notarial) tarjima
  emas." Ikki tilli hujjatda "qaysi tildagi matn ustun" bandi taklif
  kartasi bo'lib chiqadi (avtomatik qo'shilmaydi).

### F4. Moslashuv (rasmiylashtirish uslubi)

Kim yutadi: har yuklangan hujjatda shrift, interval va tekislashni qaytadan
to'g'rilaydigan odam buni bir marta qiladi.

- O'rganiladigan narsa faqat kod: asosiy matn shrifti, o'lchami, qator
  oralig'i, tekislash, xat boshi, sana shakli, alifbo, qo'shtirnoq turi.
  Hujjat matni hech qachon saqlanmaydi.
- Qanday: yuklangan hujjatda odam asosiy matnning ustun qiymatini
  o'zgartirsa (masalan shriftni abzaslarning 80 % idan ko'pida), signal
  yoziladi. Bir xil o'zgarish 2 ta yuklangan hujjatda takrorlansa, bir marta
  so'raladi: "Yuklangan hujjatlarni har doim shunday rasmiylashtiraymi?"
  [Ha] [Yo'q].
- Qabul qilingan qoidalar `user_profile.manual.docStyle` da; Moslashish
  sahifasida ko'rinadi, o'zgartiriladi, o'chiriladi.
- Keyingi yuklashda: qoidalar qo'llanadi, "Uslub qo'llanishidan oldin"
  versiyasi saqlanadi, satr chiqadi: "Sizning uslubingiz qo'llandi (3 ta
  qoida) · Bekor qilish". Faqat o'zi yuklagan hujjatga; boshqa odam ulashgan
  hujjatga qo'llanmaydi.
- **Mazmun avtomatik o'zgarmaydi** (egasi, 2026-12-04). Mazmun bo'yicha
  takliflar — odamning yoki firmaning o'z qoidalari (playbook) orqali, faqat
  taklif sifatida. "Shu tuzatishni qoidamga qo'shish" keyingi alohida qaror.
- AI yo'q, birlik yo'q. `ADAPTIVE=off` va "pauza" amal qiladi.

### F5. Word bo'shliqlari (talab bo'yicha)

Tuzatishlar (track changes), kolontitul, snoska, rasm, sahifa hoshiyasi va
yo'nalishi, jadval amallari. Birinchi mijozlar qaysi biri yetishmasligini
aytgandan keyin, har biri alohida PR. Dalilsiz boshlanmaydi.

### P. To'lov

Click / Payme ulanmagan (`server.js`: "Payment integration is not live");
to'lov qo'lda yoki botda Stars orqali. Sotuvdan oldingi birinchi to'siq.
Egasining savdo shartnomalari kerak; kod tomoni (provayder xabari →
`grant { paymentRef }`) alohida dizayn.

## 3. "AI slop" bo'lmasligi uchun qoidalar

1. Modda raqami faqat lex.uz'da topilib, iqtibosi so'zma-so'z tasdiqlangan
   bo'lsa norma sifatida ko'rsatiladi (F2a).
2. Har bir topilma hujjatning aniq gapiga bog'langan (F2b).
3. Asossiz ball va maqtov yo'q; topilmalar soni cheklangan (F2b).
4. Hech narsa hujjatga o'zi kirmaydi: har bir taklif [Qabul] / [Rad], oldingi
   holat versiyada saqlanadi.
5. Har kartada "Noto'g'ri" belgisi; belgilanganlar sifat ro'yxatiga tushadi.
6. Aniqlik haqida reklama faqat yurist tekshirgan sinov to'plamidan keyin
   (`docs/quality/explain-benchmark.md`, `answer-eval.md` — hozir
   tekshirilmagan).

## 4. Token tejash qoidalari (har PR'da)

- Avval AI'siz: qoidali tekshiruv, lex.uz holati, tarjimadagi raqam va sana
  mosligi, moslashuv.
- Rekvizit va imzo bloklari yuborilmaydi (6-bo'lim).
- O'zgarmagan matn qayta yuborilmaydi: saqlangan natija, bo'lim va abzas
  keshi, dayjest ombori (`doc_digests`, 14 kun).
- Normalar bitta chaqiruvda tanlanadi, 6 tagacha.
- Tarjima va imlo arzon yo'lakda; ko'rsatma boshi o'zgarmas (kesh narxi).
- Yon paneldagi savol hujjatning mos bandlarini yuboradi, butun hujjatni
  emas (hozir shunday).
- Har bir chaqiruv daftarda (`usageLedger.track`, `bound` bilan).

Taxminiy tannarx (narx jadvalidan hisob, **o'lchov emas**): 10 sahifali
tekshiruv DeepSeek'da ≈ $0.02–0.03, GPT-6 Sol'ga tushsa ≈ $0.15 gacha;
10 sahifa tarjima ≈ $0.01–0.03. Rejalashtirish stavkasi hozir $0.30 / birlik.

## 5. Skill va agentlar

Agent faqat har qadami mexanik tekshiriladigan ko'p qadamli ishga.

| Tur | Ishlar |
|---|---|
| AI'siz | rasmiylashtirish, moslashuv qoidalari, numeratsiya / sana / summa, lex.uz holati, tarjima mosligi |
| Skill (bitta chaqiruv + mexanik tekshiruv) | imlo; tanlangan bandni qayta yozish; qisqa hujjat tarjimasi; yon paneldagi savol; foydalanuvchining "Tayyor buyruqlari" |
| Agent (ko'p qadam, nazorat nuqtalari) | "To'liq tekshirish" (tahlil, firma qoidalari, norma, holat — muharrirning asosiy tugmasi); uzun hujjat tarjimasi; da'vo arizasi |
| Qurilmaydi | muharrirda erkin "istalgan ishni qiladigan" agent (narxi oldindan bilinmaydi) |

## 6. Shaxsiy ma'lumotlar

Bor: shifrlab saqlash (E1–E6), identifikatorlarni provayderga yuborishdan
oldin yashirish (E3), kirish jurnali, "DeepSeek'ga yuborilmasin" tugmasi,
barcha `public` jadvallarda RLS (#597).

Qo'shiladi (F2c):

1. **Rekvizit va imzo bloklari yuborilmaydi.** Hujjat oxiridagi "Tomonlarning
   rekvizitlari / Реквизиты сторон" bo'limi mexanik aniqlanadi va tahlilga
   kirmaydi.
2. **Tomonlar nomi yashiriladi.** Preambula va rekvizitdan o'qilgan nomlar
   `[TOMON_1]`, `[TOMON_2]` bo'lib ketadi va javobda joyiga qaytariladi.
   Hozir faqat "F.I.Sh." / "fuqaro" so'zidan keyingi ismlar yashiriladi.
3. **Ko'rinadigan ro'yxat.** Narxni tasdiqlash oynasida: "Yuborishdan oldin
   yashirildi: 14 ta ma'lumot" va ro'yxat; odam yana so'z qo'sha oladi.
4. **"Maxfiy hujjat" tugmasi** (har hujjatga): DeepSeek'siz, dayjest va
   javob keshi saqlanmaydi, moslashuv signali yozilmaydi. Narx o'sha,
   tannarx yuqoriroq.
5. **Skan.** Rasm o'qishdan oldin yashirib bo'lmaydi va Google'ga borligicha
   ketadi — yuklash oynasida ochiq yoziladi.
6. **Tarjima** yashirilgan belgilarni o'zgartirmaydi; **moslashuv** matn
   saqlamaydi.

Qonun (lex.uz/docs/4396419, 2026-12-04 da o'qildi): "Shaxsga doir ma'lumotlar
to'g'risida"gi Qonun (O'RQ-547), 27¹-modda, 2026-yil 26-martdagi O'RQ-1125
tahririda. O'zbekiston hududida saqlanishi shart: biometrik va genetik
ma'lumotlar, telekommunikatsiya operatorlari foydalanuvchilarining
ma'lumotlari. Boshqa shaxsga doir ma'lumotlar quyidagi shartlardan biri
bajarilsa chet elda saqlanishi va ishlanishi mumkin: (a) chet davlat bir xil
himoyani ta'minlovchi deb tan olingan (ro'yxatni Vazirlar Mahkamasi
belgilaydi); (b) operator vakolatli organ tasdiqlagan talablarga mos standart
shartnomaviy shartlar yoki majburiy korporativ qoidalarni qabul qilgan;
(c) operator vakolatli organ ro'yxatidagi xalqaro standartlarga rioya qiladi.
JuristAI qaysi shartga tayanishi egasining huquqiy qarori (10-bo'lim).

## 7. Narx siyosati

- **Muharrir hammaga bepul:** yozish, Word / PDF ochish, Word yuklab olish,
  qoidali tekshiruv, izohlar, ulashish. AI xarajati yo'q.
- **Ikki o'lchov:** "hujjat" (10 sahifa yoki 40 000 belgigacha) va "savol".

| Xizmat | O'lchov | Holat |
|---|---|---|
| Huquqiy tekshiruv (norma va holat bilan) | hujjat birligi | bor; norma va holat F2a |
| Shu hujjatni 7 kun ichida qayta tekshirish | bepul | F2d |
| AI imlo | 4 000 belgiga 1 savol | bor |
| Tarjima | 4 000 belgiga 1 savol | F3 |
| Bandni qayta yozish, yon paneldagi savol | 1 savol | bor |
| Botda kunlik savol | bepul, kuniga 1, oyiga $1 gacha | B1 |

- **Narxlar hozir o'zgarmaydi** (Silver 199 000, Gold 599 000, Platinum
  999 000; bir martalik: 5 savol 15 000, tahlil birligi 39 000). Tannarx
  o'lchanmagan. 2 hafta `GET /api/admin/tariff/economics` bilan o'lchanadi;
  marja keng chiqsa, narx emas, limit oshiriladi.
- **"1 hujjat to'liq" — 39 000 so'm** (bir martalik): 1 tekshiruv birligi va
  10 savol. Story va landing'da bitta gap bilan tushuntiriladi.
- **Firmalar:** o'rindiq boshiga narx, "Maxfiy hujjat" ichida (keyingi qaror).

## 8. Nima o'zgarmaydi

- Dizayn: shrift, ranglar, och ko'k qoidasi, mavjud animatsiyalar.
- AI chat va uning javob zanjiri (`/api/legal-chat`).
- Hech bir bo'lim o'chirilmaydi; eski manzillar ishlaydi.
- Tarif qoidalari (B1 va 7-bo'limdagi qo'shimchalardan tashqari).

## 9. Bilmaymiz

- Birlik tannarxi (GPT-6 va DeepSeek'da o'lchanmagan).
- Tahlil sifati: sinov to'plamlari yurist tomonidan tekshirilmagan.
- Uzun hujjatda (dayjest yo'li) topilmalarning joyi qanchalik topilishi.
- Qaysi model huquqiy matnni yaxshiroq tarjima qilishi (T0).
- Mijozlarga F5 dagi qaysi imkoniyat kerakligi.
- Kunlik bepul savoldan xaridga o'tish ulushi.
- 27¹-moddaning (b) va (c) shartlari uchun tasdiqlangan talablar va
  ro'yxatlar chiqqan-chiqmagani; ovozli yozuv biometrik ma'lumot
  hisoblanish-hisoblanmasligi.

## 10. Egasining javoblari (2026-12-04) va ochiq savollar

1. Tartib — rozi.
2. Moslashuv: rasmiylashtirish avtomatik, mazmun faqat taklif — to'g'ri.
3. Muharrir bepul, AI pullik — to'g'ri.
4. Botda bepul savol: bitta foydalanuvchiga kuniga 1 ta; har bir
   foydalanuvchiga oylik chegara ko'pi bilan $1.
5. Umumiy oylik chegara: $200 (2026-12-04, ikkinchi javob).

Ochiq:

- T0 jonli o'lchovi uchun budjet (≤ $1) — o'sha PR'da so'raladi. F2-0
  uchun ruxsat berildi va o'tkazildi (2026-12-04, $0,49).
- Tarjima lug'atini (~150 atama) ko'rib chiqish.
- 27¹-modda bo'yicha qaysi shartga tayanish.
