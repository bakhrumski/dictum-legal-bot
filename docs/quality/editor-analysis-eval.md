# Muharrirdagi huquqiy tekshiruv uzun hujjatni qanday o'qishi kerak (F2-0, 2026-12-04)

Dizayn: `docs/design/fokus-2-mahsulot.md`, F2-0. Egasining ruxsati: 2026-12-04
("Ruxsat beraman, F2-0 o'lchovidan boshla"), budjet ≤ $2.

**Kimga nima beradi.** Yuristga va mijozga: 10 sahifadan uzun shartnomada
topilma "joyi topilmadi" bo'lib qolmaydi - har biri o'z bandida turadi va
taklifni bir bosishda kiritsa bo'ladi. Egasiga: F2b va F2d qaysi shaklda
qurilishi taxmin emas, o'lchov bilan tanlandi.

## Xulosa

Hozirgi yo'l (uzun hujjat avval dayjest qilinadi) xavfli bandlarni **ko'radi**,
lekin ularni matnda **ko'rsata olmaydi**: 61 topilmadan 5 tasining joyi
topildi (8 %), 52 ta tuzatish taklifidan 3 tasini kiritsa bo'ladi. Sababi -
model iqtibosni hujjatdan emas, dayjestdan oladi: vergul tushib qolgan, so'z
o'rni almashgan.

Hujjatni o'zini qismma-qism o'qib, model iqtibos ko'chirmasdan **biz bergan
satr identifikatorini** qaytarsa (C yo'li): 110 topilmaning 110 tasi joyida,
xarajat ikki barobar kam, kutish 40 % qisqa.

**Qaror (F2b uchun tavsiya): C yo'li.** Muharrir tekshiruvida dayjest
ishlatilmaydi.

## Nima o'lchandi

5 ta sintetik shartnoma (`scripts/lib/synthetic-contracts.js`: har safar bir
xil quriladi, hech bir haqiqiy hujjat yoki shaxs yo'q), 11-28 sahifa (sahifa =
1 800 belgi), 4 tasi o'zbekcha, 1 tasi ruscha. Har birida 7 ta **ataylab
qo'yilgan** band (ogohlantirishsiz bekor qilish, cheklanmagan penya, sudga
murojaat qilishdan voz kechish, matnga zid ilova ...): boshida, o'rtasida,
oxirida va ilovada.

Uch yo'l, hammasi DeepSeek `deepseek-flash` (ishlab chiqarishdagi birinchi
provayder), ishlab chiqarishdagi chegaralar bilan:

- **A - dayjest (hozirgi).** `analyzeDocumentText(forEditor)`: 14 000 belgidan
  uzun hujjat avval dayjest qilinadi, keyin bitta chaqiruv dayjestni tahlil
  qiladi.
- **B - bo'limlar.** O'sha prompt, lekin hujjatning o'zi, sarlavhadan kesilgan
  qismlarda (≤ 8 000 belgi), topilmalar qo'shiladi.
- **C - identifikator (F2b nomzodi).** Qismma-qism; har satr oldida bizning
  identifikator (`[S12·a3f9]`); model xavfli satrning identifikatorini
  qaytaradi, iqtibos ko'chirmaydi; ball va maqtov yo'q; yetishmayotgan bandlar
  faqat sarlavhalar ro'yxatini ko'radigan bitta alohida chaqiruvdan.

"Joyi topildi": A va B da - iqtibos hujjatda so'zma-so'z (muharrir qanday
qidirsa, shunday: `src/editor/analysis.js` `fold`); C da - shu yugurishda
berilgan identifikator.

## Natija (5 hujjat, 86,7 sahifa)

| | A - dayjest (hozirgi) | B - bo'limlar | C - identifikator |
|---|---|---|---|
| Chaqiruvlar | 48 | 26 | 31 |
| Kirish tokenlari | 188 237 | 83 368 | 105 944 |
| Chiqish tokenlari | 94 437 | 93 059 | 41 575 |
| Xarajat (ro'yxat narxida) | $0,1535 | $0,1300 | **$0,0755** |
| Bir sahifaga | $0,00177 | $0,00150 | **$0,00087** |
| Kutish, bir hujjatga | 39 s | 31 s | **24 s** |
| Topilmalar | 61 | 156 | 110 |
| Joyi topildi | **5 (8 %)** | 156 (100 %) | 110 (100 %) |
| Qo'yilgan 35 banddan joyi bilan topildi | **2** | 35 | 34 |
| Ko'rilgan, lekin joyi topilmagan | 33 | 0 | 0 |
| "Yetishmaydi" deb aytilgan bandlar | 24 | 125 | 25 |
| Bir gapga ikki topilma | 0 | 14 | 0 |
| O'qib bo'lmagan javob | 0 | 0 | 1 qism |
| Noto'g'ri identifikator | - | - | 0 |
| Tuzatish taklifi / band raqamini saqladi | 52 / (3 tasini kiritsa bo'ladi) | - | 95 / 95 |

Hujjatma-hujjat (joyi topilgan / topilmalar; qo'yilgan bandlar):

| Hujjat | Sahifa | A | B | C |
|---|---|---|---|---|
| D1 yetkazib berish (ruscha) | 11,0 | 2/12; 1/7; $0,0175; 22 s | 25/25; 7/7; $0,0159; 19 s | 15/15; 7/7; $0,0087; 13 s |
| D2 ijara | 11,4 | 2/12; 1/7; $0,0183; 34 s | 18/18; 7/7; $0,0139; 28 s | 15/15; 7/7; $0,0079; 24 s |
| D3 IT xizmatlari | 15,3 | 1/13; 0/7; $0,0322; 53 s | 30/30; 7/7; $0,0290; 36 s | 19/19; 6/7; $0,0179; 25 s |
| D4 yetkazib berish | 20,8 | 0/10; 0/7; $0,0350; 36 s | 34/34; 7/7; $0,0282; 28 s | 33/33; 7/7; $0,0194; 29 s |
| D5 pudrat | 28,2 | 0/14; 0/7; $0,0506; 48 s | 49/49; 7/7; $0,0430; 44 s | 28/28; 7/7; $0,0216; 30 s |

C ikkinchi marta ham o'lchandi (`--json-mode`): 113 topilmaning 113 tasi
joyida, qo'yilgan bandlardan 34/35, $0,0765, 22 s - birinchi yugurish bilan bir
xil.

## Ishlab chiqarish moduli (F2b, 2026-12-04)

F2b qurilgach skriptdagi C yo'li nusxa emas, muharrirning o'z o'quvchisini
(`src/editor/legal-check.js`) ishga tushiradi. Shu modul 5 hujjatda:

| | Natija |
|---|---|
| Topilmalar / joyi topildi | 117 / 117 |
| Qo'yilgan 35 banddan topildi | 35 |
| O'qilmagan qism, rad etilgan belgi | 0, 0 |
| Chaqiruvlar, xarajat | 31, $0,0577 |
| Kutish, bir hujjatga | 8-18 s |

Bu yugurishda buzuq JSON uchramadi, shuning uchun tuzatish va qayta so'rash
jonli sinalmadi (soxta model bilan testlangan). Lokal serverda, brauzerdan,
haqiqiy yo'l bilan (tarif, hisob daftari) 3 ta tekshiruv: 11 sahifali
shartnoma 12-16 soniya, har biri 4 chaqiruv, jami $0,0262; narxi noma'lum
chaqiruv yo'q.

## Nima ko'rindi

1. **A yo'lida yo'qolayotgan narsa - joy, mazmun emas.** Qo'yilgan 35 banddan
   33 tasini model aytdi, lekin iqtibos hujjatdagi gapga so'zma-so'z teng
   emas. Joyi topilmagan 56 topilmadan 49 tasining so'zlari hujjatning bitta
   satrida deyarli to'liq bor: yumshoqroq qidiruv satrni ko'rsata olardi,
   lekin **taklifni kirita olmasdi** (taklif hujjatda yo'q iqtibos o'rniga
   yozilgan). Shuning uchun "A + yumshoq qidiruv" yechim emas, u ham ikki
   barobar qimmat.
2. **B hammasini joyiga qo'yadi, lekin shovqinli:** bir hujjatga 18-49 topilma;
   har qism o'zida yo'q bandlarni "yetishmaydi" deydi (125 ta) - boshqa
   qismda borligini bilmaydi.
3. **C da model identifikatorni buzmadi:** ikki yugurishda 223 topilmadan
   0 tasi noto'g'ri identifikator, 1 tasi takror. Har taklif band raqamini
   saqladi (193 tadan 192).
4. **Bo'sh javob ishlaydi:** jadval satrlaridan iborat qismlarda C bo'sh
   ro'yxat qaytardi (6 token) - "kamchilik topilmadi" ham to'g'ri javob.
5. **Model chegarani to'ldiradi.** C da qismiga 6 tagacha so'ralgan edi -
   uzun hujjatda 27-35 topilma chiqdi, yarmidan ko'pi "o'rta" va "past".
   Topilgan qo'yilgan bandlardan eng jiddiy 12 talikka birinchi yugurishda
   34 tadan 34 tasi, ikkinchisida 34 tadan 33 tasi kirdi (bittasi "o'rta"
   deb baholanib, chegaradan tashqarida qoldi). Yetishmaydigan bandlar ham
   har safar roppa-rosa 5 ta - bu ro'yxatni yurist ko'rmaguncha sifat haqida
   gapirib bo'lmaydi.
6. **C ning yagona o'tkazib yuborgani - buzuq JSON.** Ikki yugurishda ham
   bittadan qism javobi o'qilmadi (62 chaqiruvdan 2 tasi): model kalitni
   ochuvchi qo'shtirnoqsiz yozgan (`,issue":`). JSON rejimi buni to'xtatmadi.
   Ikkinchi yugurishning saqlangan javobida faqat shu kalitni tuzatish
   (`repairKeys`: yopilgan qiymatdan keyingi ma'lum kalit, gap ichiga
   tegmaydi) javobni o'qitdi va o'tkazib yuborilgan band unda bor edi (yangi
   AI chaqiruvisiz tekshirildi). Birinchi yugurishning xom javobi saqlanmagan.
7. **Sintetik hujjatning o'z izi:** C 110 topilmadan 4 tasini rekvizit
   satrlariga qo'ydi ("hisob-raqam nol bilan to'ldirilgan"). F2c rekvizitlarni
   umuman yubormaydi.

## F2b va F2d uchun qarorlar

1. **F2b: C yo'li.** Hujjatning o'zi qismma-qism, satr identifikatori bilan;
   muharrir tekshiruvi dayjestni chaqirmaydi (`/api/analyze` sahifasi va
   boshqa xizmatlar o'zgarmaydi).
2. **O'qilmagan javob:** kalit tuzatish, bo'lmasa shu qismni bir marta qayta
   so'rash (bir qism ≈ $0,0025). Baribir o'qilmasa - qism nomi bilan aytiladi
   ("3-qism o'qilmadi"), jim tashlab ketilmaydi; hujjat to'liq o'qilmagan
   bo'lsa birlik qaytariladi (boshqa hujjat xizmatlaridagi qoida).
3. **12 ta chegara:** jiddiyligi bo'yicha 12 tasi ko'rsatiladi; qolganlari
   yashirilmaydi - "Yana N ta" ostida ochiladi (ikkinchi yugurishda bitta
   qo'yilgan band 12 talikdan tashqarida qoldi).
4. **Yetishmaydigan bandlar:** sarlavhalar ro'yxatidan bitta chaqiruv (≈ $0,003),
   ko'pi bilan 3-5 ta, "AI fikri" deb. Bu o'lchovda ro'yxatga bandlarning
   boshi sig'gancha kirdi (uzun hujjatda oxirgi bandlar va ilova satrlari
   kirmadi, sarlavhalar hammasi kirdi) - F2b da band boshi uzunligi hujjatga
   qarab qisqartiriladi.
5. **F2d (qayta tekshiruv):** natija qism bo'yicha saqlanadi, o'zgarmagan qism
   qayta o'qilmaydi. Kesh kaliti to'ldirib yig'ilgan qism emas, **bo'lim**
   (sarlavhadan sarlavhagacha) bo'lishi kerak: aks holda boshiga bir gap
   qo'shilsa hamma keyingi qismlar siljiydi. Bir bo'limni qayta o'qish
   ≈ $0,0025.
6. **Narx:** tahlil birligi (10 sahifa) AI tannarxi bu o'lchovda A da ≈ $0,018,
   C da ≈ $0,009. Tarif narxlari o'zgarmaydi (dizayn: narx tannarx
   o'lchangach ko'riladi); bu bitta o'lchov, bitta model.

## Chegaralari

- Hujjatlar **sintetik**, qo'yilgan bandlar ochiq-oydin. Haqiqiy shartnomada
  xavf nozikroq; bu o'lchov joyni topishni, chaqiruv va xarajatni o'lchaydi.
- Topilmaning **huquqiy to'g'riligi tekshirilmagan** - hech biri. Yurist
  o'qimaguncha "sifat" haqida xulosa yo'q.
- Bitta model (`deepseek-flash`), A va B bir martadan, C ikki marta.
  Ishlab chiqarishda DeepSeek ishlamasa GPT-6 ga o'tiladi - u o'lchanmadi.
- Narx ro'yxat (eng yuqori soat) narxida, keshlangan tokenlar chegirmasi
  bilan, `src/ai/model-pricing.js` bo'yicha hisoblangan; provayder hisobidan
  olingan emas.
- Identifikatorlarni yashirish (`src/privacy/redact.js`) bu skriptda
  ishlatilmadi.
- Kutish vaqti shu muhitdan o'lchangan (qismlar 4 tadan parallel); serverda
  boshqacha bo'lishi mumkin.

## Sarf

| Yugurish | Sha | Sarf |
|---|---|---|
| Sinov, bitta hujjat (A, B, C) | `f96268cc5a3d` | $0,0497 |
| To'liq, 5 hujjat (A, B, C) | `92553292c761` | $0,3590 |
| C, JSON rejimi, 5 hujjat | `f41c9df74d65` | $0,0765 |
| F2b moduli, 5 hujjat | `604389da04fd` | $0,0577 |
| Lokal server, brauzerdan 3 ta tekshiruv | - | $0,0262 |
| Jami | | **$0,5691** (ruxsat: $2) |

Bundan tashqari ulanishni tekshirgan bitta chaqiruv (20 token, $0,00001 dan
kam).

Narxi noma'lum chaqiruv bo'lmadi. Javoblar va hisobotlar repozitoriyga
qo'yilmagan (skript `--out` ni repozitoriy ichiga yozishni rad etadi).

## Qayta o'tkazish

```bash
node scripts/editor-analysis-eval.js                 # reja, zaxira, sha - AI chaqiruvisiz
EDITOR_EVAL_LIVE=yes node scripts/editor-analysis-eval.js --live \
  --budget-usd 1.6 --out <repodan tashqari papka> --approve <sha>
```

Jonli yugurish faqat egasining ruxsati bilan. `tests/editor-analysis-eval.test.js`
(AI'siz): hujjatlar, qismlar, identifikatorlar, hisoblagich, kalit tuzatish,
jonli rejimning rad etilishi.
