# Model solishtirish: DeepSeek Flash, GPT-6 Luna, GPT-6.1 Terra (2026-12-19)

Egasi (2026-12-19): "Test Luna and Terra" — DeepSeek'dan o'tishdan oldin. OpenAI
for Startups krediti: $10 000, 2027-12-18 gacha.

**Kimga nima beradi.** Egasiga: "qaysi model qaysi xizmatga" degan qaror taxmin
emas, bitta tugma va bitta jadval. Narx haqiqiy tokenlardan, sifat haqiqiy javob
zanjiridan.

## Qanday ishga tushiriladi

Boshqaruv → Texnik → **Model solishtirish** → "Solishtirishni boshlash".
Taxminan 1–1,5 soat, fon rejimida. Sahifa har 15 soniyada yangilanadi. Tugagach
"Hisobotni yuklab olish (JSON)" — unda har bir javob, xulosa va hakam izohi bor.
Hisobot server xotirasida turadi: qayta ishga tushirishdan (deploy) keyin yo'qoladi.

## Nima o'lchanadi

| Qism | Material | Yo'l | Mezon |
|---|---|---|---|
| Chat | `answer-eval/cases.json` dan 15 savol (lotin, kirill, rus) | haqiqiy `POST /api/legal-chat`, master sessiyasi va `X-JAI-Test-Model` bilan: butun so'rov (rejalashtiruvchi, javob, Lex tekshiruvi, da'vo tekshiruvi) bitta modelda, keshsiz | answer-eval tekshiruvlari; da'vo tekshiruvi holati; ko'r hakam (1–5: aniqlik, iqtibos, to'liqlik, til) |
| Shartnoma | `src/eval/contract-fixtures.js` (avvalgi `scripts/lib/synthetic-contracts.js`) D1 (rus), D2, D3; har birida 7 ta ataylab qo'yilgan bir tomonlama band | muharrirning `legal-check.js` i, `callAI` shu modelga | topilgan band / 7; topilmalar va joyi topilganlar |
| Xulosa | D2, D1 | haqiqiy `POST /api/draft/legal-opinion`, shu modelda; qiyos uchun hozirgi pullik model GPT-6 Sol | yozildimi, to'liq tuzilma (Kirish / Tahlil / Xulosa / Manbalar), uzunlik |

- **Narx:** shu so'rovning `llm_spend_log` qatorlari (`X-JAI-Request-Id`, faqat master test modeli so'rovida qaytadi), `model-pricing.js` ro'yxat narxida. DeepSeek peak narxda yozilgan (off-peak yarmi).
- **"O'zi javob berdi":** javobni so'ralgan model yozdimi yoki zaxira provayder (masalan Gemini).
- **Hakam:** GPT-6.2 Sol savolni, bizning qidiruv topgan lex.uz parchalarini va javoblarni aralashtirilgan harflar ostida ko'radi. OpenAI oilasidan bo'lgani uchun o'z oilasiga moyil bo'lishi mumkin — bir nechta javobni yurist o'qishi kerak.
- **Oylik:** oxirgi 30 kun so'rovlari soni (`ai_requests`) × o'rtacha narx, hammasi bitta modelda. Telegram javobi veb javob narxida, muharrir tekshiruvi bitta sintetik shartnoma narxida — rejalashtirish raqami.

## Birinchi ishga tushirish (2026-12-19) va undan keyingi o'zgarish

Birinchi sinov 77 qadamdan 10-sida to'xtadi: server 5 soniyadan uzoq javob bermadi, Render'ning sog'liq tekshiruvi (health check) o'tmadi va xizmat qayta ishga tushirildi (12:48–12:50 Toshkent vaqti, sayt taxminan 2 daqiqa ishlamadi). Hisobot faqat xotirada edi va yo'qoldi.

Shundan keyin:
- hisobot har qadamdan oldin va keyin `model_compare_runs` jadvaliga yoziladi (migratsiya 055); qayta ishga tushgandan keyin sahifa oxirgi holatni "server qayta ishga tushdi" deb ko'rsatadi va **Davom ettirish** keyingi qadamdan boshlaydi;
- har qadamda server qancha qotgani (event loop, `perf_hooks.monitorEventLoopDelay`), qadam vaqti va xotira yoziladi; sahifada eng uzun qotishlar jadvali bor;
- xotira `MODEL_COMPARE_MAX_RSS_MB` (standart 400 MB) dan oshsa, sinov 90 soniya kutadi, keyin "xotira" deb to'xtaydi va keyin davom ettiriladi;
- shartnoma tekshiruvi bir vaqtda 2 qism bilan ishlaydi (avval 4), qadamlar orasida 5 soniya tanaffus.

## Cheklovlar

- Byudjet: `MODEL_COMPARE_MAX_USD` (standart $8); o'lchangan sarf yetganda keyingi qadam boshlanmaydi. Kutilgan sarf taxminan $2–4 (OpenAI qismi kreditdan, agar kalit kredit olgan tashkilotniki bo'lsa).
- `LLM_DAILY_BUDGET_USD` o'rnatilgan bo'lsa va bugungi qoldiq yetmasa, ishga tushmaydi (mijozlar bepul Gemini'ga o'tib qolmasin).
- Boshida bepul `GET /v1/models`: kalit qaysi OpenAI tashkiloti va loyihasiga tegishli (`openai-organization`, `openai-project` sarlavhalari) va modellar ochiqmi. Kalitning o'zi qaytarilmaydi.
- Mijoz ma'lumoti ishlatilmaydi: savollar va shartnomalar sintetik.
- Natija hech qaysi modelni almashtirmaydi; almashtirish alohida qaror.

Kod: `src/services/model-compare.js`, marshrutlar `src/api/server.js` (`/api/admin/model-compare`), sahifa `public/app/admin.js` (`viewMc`), test `tests/model-compare.test.js`.
