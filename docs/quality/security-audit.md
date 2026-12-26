# Xavfsizlik auditi (GPT-6.3 Astra)

Boshqaruv → Texnik → **Xavfsizlik auditi**. Faqat master. Kod: `src/services/security-audit.js`,
marshrutlar `src/api/server.js` (`/api/admin/security-audit`), jadval `security_audit_runs` (migratsiya 056).

## Nima qiladi

Astra platformaning xavfsizlikka oid 6 guruh kodini o'qiydi: kirish va sessiya, Telegram ulash,
rollar va ma'lumot ajratish, pul va limitlar, fayl yuklash, sirlar va maxfiylik. Har guruh ikki bosqich:

1. **Qidirish**: topilmalar, daraja (C/H/M/L), fayl va qator, koddan aniq iqtibos, hujumchi va qadamlar.
2. **Rad etish**: o'sha kod (OpenAI prompt keshi orqali arzon) va 1-bosqich topilmalari; har birini rad etishga urinadi.

2-bosqich rad etgan yoki iqtibosi yuborilgan kodda yo'q topilmalar "tashlab yuborilgan" ro'yxatiga o'tadi.
Qolganlari isbot emas, tekshirish uchun ishora: har biri qo'lda o'qiladi va imkon bo'lsa test bilan qayta hosil qilinadi.

## Nima yuborilmaydi

- Faqat `GROUPS` da nomma-nom yozilgan `src/` va `scripts/` JavaScript fayllari (yoki ularning bo'laklari) ketadi.
  `.env`, loglar, baza, mijoz hujjatlari ro'yxatga kira olmaydi.
- Birinchi chaqiruvdan oldin butun matn sirga o'xshash qatorlarga tekshiriladi (API kalit, bot tokeni, xususiy kalit,
  parolli URL, JWT). Bittasi topilsa, hech narsa yuborilmaydi.
- Env o'zgaruvchilari faqat nomlari bilan boradi.

## Pul

- Chegara: `SECURITY_AUDIT_MAX_USD` (standart $40). Har chaqiruvdan oldin uning eng ko'p narxi sarfga qo'shib tekshiriladi.
- Har so'rov 272 ming kiruvchi tokendan kam (undan yuqorida OpenAI narxi ikki baravar).
- Sarf `llm_spend_log` ga `/api/admin/security-audit` endpoint bilan yoziladi (kredit kartochkasida ko'rinadi), lekin
  mijozlarning kunlik chegarasiga (`LLM_DAILY_BUDGET_USD`) qo'shilmaydi.
- Ixtiyoriy: `SECURITY_AUDIT_REASONING` = low | medium | high (bo'sh bo'lsa model standarti),
  `SECURITY_AUDIT_TIMEOUT_MS` (standart 15 daqiqa).

## Natija bilan ishlash

Repozitoriy ochiq. Topilmalar va hali tuzatilmagan ma'lum masalalar bu repozitoriyga, PR tavsifiga yoki commit
xabariga yozilmaydi; hisobot faqat master sahifasida va yuklab olingan JSON da turadi.
