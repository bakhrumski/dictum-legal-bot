/* Boshqaruv (Master Admin) — eski dashboard.html'dagi "Boshqaruv" bo'limlarining yangi ilovadagi ko'rinishi.
   Faqat bazada master bo'lgan hisobga ko'rinadi; har bir so'rovni server o'zi tekshiradi (requireMasterAdmin).
   Ma'lumot va amallar eski dashboard bilan bir xil API'lardan; yangi server yo'li yo'q. */
(function (G) {
  'use strict';
  var J = G.JAI, esc = J.esc, $ = J.$, $$ = J.$$;

  /* ---------- matnlar (uz / ru; en - sarlavhalar) ---------- */
  var L = {
    uz: {
      'nav.admin': 'Boshqaruv', 'adm.sub': "Bugungi ishlar tepada; bo'limlar guruhlarga ajratilgan.",
      'adm.back': 'Boshqaruv', 'adm.old': 'Eski dashboardda ochish', 'adm.refresh': 'Yangilash', 'adm.empty': "Ma'lumot yo'q",
      'adm.cr.h': 'OpenAI krediti va AI xarajati', 'adm.cr.spent': 'Ishlatildi', 'adm.cr.left': 'Qoldi', 'adm.cr.pace': "Sur'at (oxirgi 7 kun)", 'adm.cr.day': 'kun', 'adm.cr.month': 'oy', 'adm.cr.today': 'Bugun', 'adm.cr.thismonth': 'Shu oy', 'adm.cr.expired': 'muddati tugagan', 'adm.cr.runsout': "shu sur'atda tugaydi:", 'adm.cr.lasts': 'muddatigacha yetadi:', 'adm.cr.note': "Platformaning o'z hisobi (llm_spend_log): provayder hisob-fakturasiga yaqin, lekin uning o'zi emas. Narxi noma'lum chaqiruvlar alohida sanaladi.", 'adm.ai': "AI so'rovlar", 'adm.ai.d': "Har so'rov: modellar, usage, xarajat",
      'adm.spend': 'Xarajat', 'adm.spend.d': 'Oylik API sarfi: provayder, model, foydalanuvchi',
      'adm.reg': 'Qabul va tarif', 'adm.reg.d': 'Advokat/student arizalari, tarif berish',
      'adm.fb': 'Sifat', 'adm.fb.d': 'Javob xatolari va tekshiruv',
      'adm.src': 'Tavsiya etilgan manbalar', 'adm.src.d': "Korpusda yo'q aktlar: yuklash yoki rad etish",
      'adm.cov': 'Korpus qamrovi', 'adm.cov.d': "Kuchsiz savollar va eng ko'p so'ralganlar",
      'adm.audit': 'Audit jurnali', 'adm.audit.d': 'Muhim amallar va kim bajargani',
      'adm.landing': 'Landing', 'adm.landing.d': 'juristai.uz fon bezagi',
      'adm.lab': 'DeepSeek qidiruv sinovi', 'adm.lab.d': "DeepSeek Search va Fetch'ni bizning lex.uz qidiruvimiz bilan solishtirish (faqat sinov)",
      'adm.lab.run': 'Sinovni boshlash', 'adm.lab.running': 'Ishlayapti… (1–2 daqiqa)', 'adm.lab.none': "Hali sinov o'tkazilmagan.", 'adm.lab.nokey': "Render'da DEEPSEEK_API_KEY yo'q.",
      'adm.lab.note': "5 ta savol × 2 qidiruv + 3 ta katta hujjat = 13 so'rov, ko'pi bilan $0,01. Natija javoblarga ta'sir qilmaydi.",
      'adm.lab.q': 'Savol', 'adm.lab.expect': 'Kutilgan hujjat', 'adm.lab.ours': 'Bizning qidiruv', 'adm.lab.ds1': 'DeepSeek: savol', 'adm.lab.ds2': 'DeepSeek: atama', 'adm.lab.top': 'DeepSeek top-3',
      'adm.lab.fetch': 'Fetch: katta hujjatlar', 'adm.lab.doc': 'Hujjat', 'adm.lab.chars': 'Belgilar: DeepSeek / bizda', 'adm.lab.found': 'Kerakli joy', 'adm.lab.ms': 'Vaqt',
      'adm.lab.pinned': "manzil bo'yicha", 'adm.lab.miss': 'topilmadi', 'adm.lab.place': "-o'rin", 'adm.lab.of': 'dan',
      'adm.lab.s.ours': 'Bizda topildi', 'adm.lab.s.ds': 'DeepSeek topdi', 'adm.lab.s.top': 'DeepSeek top-3', 'adm.lab.s.fetch': "Fetch to'liq", 'adm.lab.s.req': "So'rovlar", 'adm.lab.s.cost': "Ko'pi bilan",
      'adm.lab.last': 'Oxirgi sinov',
      'adm.mc': 'Model solishtirish', 'adm.mc.d': 'DeepSeek Flash, GPT-6 Luna va GPT-6.1 Terra bir xil savol va hujjatlarda: sifat, vaqt, narx',
      'adm.mc.note': "15 ta chat savoli (haqiqiy javob zanjiri orqali), 3 ta shartnoma tahlili va 2 ta yuridik xulosa har modelda. Javoblarni GPT-6.2 Sol nomlarini ko'rmasdan baholaydi. Taxminan 1-1,5 soat; narx: taxminan $2-4. Sizning sessiyangiz nomidan ishlaydi; mijozlarga ta'sir qilmaydi.",
      'adm.mc.run': 'Solishtirishni boshlash', 'adm.mc.running': 'Ishlayapti', 'adm.mc.none': "Hali solishtirish o'tkazilmagan.", 'adm.mc.nokey': "Render'da GPT_API_KEY yo'q.",
      'adm.mc.dl': 'Hisobotni yuklab olish (JSON)', 'adm.mc.cap': "ko'pi bilan", 'adm.mc.spent': 'Sarflandi', 'adm.mc.step': 'Hozir', 'adm.mc.last': 'Oxirgi solishtirish',
      'adm.mc.org': 'OpenAI tashkiloti (kalit egasi)', 'adm.mc.proj': 'Loyiha', 'adm.mc.listed': 'Kalitda bor modellar', 'adm.mc.stopped': "To'xtadi",
      'adm.mc.chat': 'Chat savollari', 'adm.mc.con': 'Shartnoma tahlili (7 ta ataylab qo\'yilgan xavfli band)', 'adm.mc.op': 'Yuridik xulosa', 'adm.mc.month': "Oyiga (oxirgi 30 kun hajmida, hammasi bitta modelda)",
      'adm.mc.model': 'Model', 'adm.mc.ans': 'Javob', 'adm.mc.own': "O'zi javob berdi", 'adm.mc.usd': "O'rtacha narx", 'adm.mc.ms': 'Vaqt (mediana)',
      'adm.mc.acc': 'Aniqlik', 'adm.mc.cit': 'Iqtibos', 'adm.mc.full': "To'liqlik", 'adm.mc.lang': 'Til', 'adm.mc.best': 'Eng yaxshi', 'adm.mc.guard': 'Tekshiruv tasdiqladi',
      'adm.mc.planted': 'Topilgan xavfli band', 'adm.mc.find': 'Topilmalar / joyi topilgan', 'adm.mc.sections': "To'liq tuzilma", 'adm.mc.chars': 'Uzunlik',
      'adm.mc.resume': 'Davom ettirish', 'adm.mc.stepname': 'Qadam', 'adm.mc.at': "To'xtagan joy", 'adm.mc.stalls': 'Server qotishi (5 soniyadan oshsa, Render qayta ishga tushiradi)', 'adm.mc.stall': 'Eng uzun qotish', 'adm.mc.stepms': 'Qadam vaqti', 'adm.mc.rss': 'Xotira', 'adm.mc.cause': 'Qotgan joy (kod)',
      'adm.mc.why.memory': "server xotirasi to'lib qoldi, keyinroq davom ettiring", 'adm.mc.why.interrupted': 'server qayta ishga tushdi', 'adm.mc.why.budget': 'byudjet chegarasi', 'adm.mc.why.error': 'xato', 'adm.mc.why.session': 'sessiya tugadi', 'adm.mc.why.openai_unreachable': "OpenAI'ga ulanib bo'lmadi",
      'adm.sa': 'Xavfsizlik auditi', 'adm.sa.d': "GPT-6.3 Astra xavfsizlik kodini o'qiydi: kirish, Telegram, rollar, pul, fayl yuklash, maxfiylik",
      'adm.sa.note': "Astra 6 guruh kodini ikki bosqichda o'qiydi: avval topilmalar yozadi, keyin har birini rad etishga urinadi. Faqat kod yuboriladi: baza, mijoz ma'lumoti va sirlar yuborilmaydi. Kreditdan pul faqat shu tugma bosilganda sarflanadi, chegara pastda. Topilmalar tekshirilmagan taxmin: har biri qo'lda tekshiriladi va tuzatilguncha hech qayerda ochiq yozilmaydi. Taxminan 30-60 daqiqa.",
      'adm.sa.run': 'Auditni boshlash', 'adm.sa.running': 'Ishlayapti', 'adm.sa.resume': 'Davom ettirish', 'adm.sa.dl': 'Hisobotni yuklab olish (JSON)', 'adm.sa.none': "Hali audit o'tkazilmagan.", 'adm.sa.nokey': "Render'da GPT_API_KEY yo'q.",
      'adm.sa.size': 'Yuboriladigan kod', 'adm.sa.tokens': 'token (taxminan)', 'adm.sa.worst': 'Eng yomon holat', 'adm.sa.cap': 'Chegara', 'adm.sa.secrets': "Sirga o'xshash qator", 'adm.sa.spent': 'Sarflandi', 'adm.sa.step': 'Hozir', 'adm.sa.last': 'Oxirgi audit', 'adm.sa.stopped': "To'xtadi",
      'adm.sa.group': 'Guruh', 'adm.sa.files': 'Fayllar', 'adm.sa.p1': '1-bosqich', 'adm.sa.p2': '2-bosqich', 'adm.sa.found': 'Topilma', 'adm.sa.findings': 'Topilmalar', 'adm.sa.sev': 'Daraja', 'adm.sa.where': 'Joyi', 'adm.sa.what': 'Nima', 'adm.sa.who': 'Kim', 'adm.sa.verdict': '2-bosqich', 'adm.sa.dropped': 'Tashlab yuborilganlar', 'adm.sa.reason': 'Sabab', 'adm.sa.empty': 'Topilma qolmadi.',
      'adm.sa.v.confirmed': 'tasdiqladi', 'adm.sa.v.uncertain': 'aniq emas', 'adm.sa.v.unchecked': 'tekshirilmagan', 'adm.sa.r.refuted': 'rad etildi', 'adm.sa.r.quote_missing': "iqtibos kodda yo'q",
      'adm.sa.st.done': 'tayyor', 'adm.sa.st.error': 'xato', 'adm.sa.st.skipped': "topilma yo'q", 'adm.sa.st.running': 'ishlayapti', 'adm.sa.why.budget': 'chegaraga yetdi', 'adm.sa.why.error': "xato bor, Davom ettirish mumkin", 'adm.sa.why.restart': 'server qayta ishga tushdi',
      'adm.mc.vol': "So'rovlar (30 kun)", 'adm.mc.total': 'Jami', 'adm.mc.judgeNote': "Baho 1-5, GPT-6.2 Sol hakam. Hakam OpenAI oilasidan: o'z oilasiga moyil bo'lishi mumkin, bir nechta javobni o'zingiz ham o'qing.",
      'adm.lab.how': "Bizning qidiruv: lex.uz qidiruv sahifalari (AI rejalashtiruvchi atamalari, kodeks/qonun filtri), birlashgan ro'yxatdagi o'rni. DeepSeek: site:lex.uz bilan, 10 ta natija ichidagi o'rni.",
      'adm.offers': 'Chegirmalar', 'adm.offers.d': 'Individual tarif takliflari',
      'adm.tg': 'Telegram agent', 'adm.tg.d': 'Suhbatlar, operator rejimi, Hermes',
      'adm.att': 'Advokatlar', 'adm.att.d': 'Litsenziya tekshiruvi va katalog',
      'adm.svc': 'Pullik xizmatlar', 'adm.svc.d': 'Hujjat buyurtmalari va narxlar',
      'adm.more': "Eski dashboardda qolganlar", 'adm.more.d': "Korpusga yuklash, inson navbati, model testi",
      'adm.pilot': 'CustDev pilot', 'adm.pilot.d': 'Shogird-yurist agentlar, offer link, 14 kunlik pilot so\'rovlari', 'adm.t.pilot': 'Pilot so\'rovlari',
      'adm.acc': 'Kirish jurnali', 'adm.acc.d': 'Xodim boshqa odamning shifrlangan ma\'lumotini ochganda — kim, kimning, qayerda, qachon (matnsiz)',
      'adm.acc.note': 'Har bir qator: xodim (master, yurist, shogird) boshqa odamning shifrlangan ma\'lumotini ochgan. Matn yozilmaydi — faqat fakt. O\'z ma\'lumotini ko\'rish yozilmaydi.',
      'adm.acc.viewer': 'Kim ochdi', 'adm.acc.owner': 'Kimning', 'adm.acc.table': 'Qayerda', 'adm.acc.route': "So'rov", 'adm.acc.rows': 'Qator', 'adm.acc.none': 'Bu davrda yozuv yo\'q.',
      'adm.acc.kind.account': 'akkaunt', 'adm.acc.kind.telegram_user': 'Telegram mijoz',
      'adm.plenum': 'Sud amaliyoti', 'adm.plenum.d': 'Oliy sud Plenumi qarorlari lex.uz\'dan: soni, oxirgi yangilanish, o\'qilmaganlar',
      'adm.plenum.note': 'Amaldagi Plenum qarorlari lex.uz\'dan AI\'siz olinadi: uchala tahrir (kiril, lotin, rus), bandlar va har bandda tilga olingan moddalar. Javoblar ularni hali ishlatmaydi (S2). «Quruq sinov» hech narsa yozmaydi, faqat hisobot beradi; «Yuklash» yangi va o\'zgarganlarni yozadi.',
      'adm.plenum.c.in_force': 'Amaldagi qarorlar', 'adm.plenum.c.oliy': 'Oliy sud', 'adm.plenum.c.xojalik': 'Oliy xo‘jalik sudi', 'adm.plenum.c.qoshma': 'Qo‘shma', 'adm.plenum.c.amendments': 'O‘zgartirish qarorlari', 'adm.plenum.c.bands': 'Bandlar', 'adm.plenum.c.checked': 'Oxirgi tekshiruv',
      'adm.plenum.dry20': 'Quruq sinov (20 ta)', 'adm.plenum.dry': 'Quruq sinov (hammasi)', 'adm.plenum.apply': 'Yuklash', 'adm.plenum.applyQ': 'Barcha amaldagi Plenum qarorlari lex.uz\'dan o\'qilib, bazaga yoziladi (taxminan 15 daqiqa). Davom etilsinmi?',
      'adm.plenum.running': 'Ishlamoqda… sahifa o‘zi yangilanadi.', 'adm.plenum.started': 'Boshlandi', 'adm.plenum.weekly': 'Haftalik yangilash: yoqilgan (PLENUM_SYNC=weekly)', 'adm.plenum.weeklyOff': 'Haftalik yangilash o‘chiq (PLENUM_SYNC=weekly bilan yoqiladi, birinchi «Yuklash»dan keyin)',
      'adm.plenum.runs': 'Ishga tushirishlar', 'adm.plenum.r.mode': 'Rejim', 'adm.plenum.r.status': 'Holat', 'adm.plenum.r.by': 'Kim', 'adm.plenum.r.when': 'Qachon', 'adm.plenum.r.listed': 'Ro‘yxatda', 'adm.plenum.r.nc': 'Yangi / o‘zgargan / o‘zgarmagan', 'adm.plenum.r.failed': 'O‘qilmadi', 'adm.plenum.r.time': 'Vaqt',
      'adm.plenum.mode.dry': 'quruq', 'adm.plenum.mode.apply': 'yuklash', 'adm.plenum.st.running': 'ishlamoqda', 'adm.plenum.st.done': 'tugadi', 'adm.plenum.st.failed': 'xato', 'adm.plenum.auto': 'skript yoki avtomatik',
      'adm.plenum.list': 'Saqlangan qarorlar', 'adm.plenum.search': 'Sarlavha yoki raqam…', 'adm.plenum.court.oliy': 'Oliy sud', 'adm.plenum.court.xojalik': 'Oliy xo‘jalik sudi', 'adm.plenum.court.qoshma': 'Qo‘shma',
      'adm.plenum.amend': 'o‘zgartirish', 'adm.plenum.none': 'Hali qaror yo‘q — «Yuklash»ni bosing.', 'adm.plenum.preamble': 'Muqaddima', 'adm.plenum.refs': 'Moddalar', 'adm.plenum.failedList': 'O‘qilmagan qarorlar', 'adm.plenum.partial': 'Ro‘yxat to‘liq o‘qilmadi',
      'adm.vc': 'Ovozli buyruqlar', 'adm.vc.d': 'Qaysi buyruq ishlatiladi, qanchasi savol bo‘lib chiqdi (faqat kodlar, matnsiz)',
      'adm.vc.note': 'Har bir qator — bitta buyruq va joy. Matn ham, akkaunt ham yozilmaydi. «Savol sifatida» — karta chiqqan, lekin odam uni savol qilib yuborgan: buyruq noto‘g‘ri tanilgan belgisi.',
      'adm.vc.place': 'Joy', 'adm.vc.action': 'Buyruq', 'adm.vc.shown': 'Chiqdi', 'adm.vc.voice': 'ovoz / matn', 'adm.vc.run': 'Bajarildi', 'adm.vc.ask': 'Qayta so‘radi',
      'adm.vc.asq': 'Savol sifatida', 'adm.vc.cancel': 'Bekor', 'adm.vc.share': 'Savol ulushi', 'adm.vc.none': 'Bu davrda buyruq yo‘q.', 'adm.vc.total': 'Jami',
      'adm.vc.p.chat': 'Chat', 'adm.vc.p.matters': 'Ishlar', 'adm.vc.p.telegram': 'Telegram',
      'adm.pl.req': 'Kutilayotgan pilot so\'rovlari', 'adm.pl.client': 'Mijoz', 'adm.pl.agent': 'Agent', 'adm.pl.via': 'Qayerdan', 'adm.pl.approve': '14 kunlik pilotni berish', 'adm.pl.decline': 'Rad etish',
      'adm.pl.approved': 'Pilot berildi: 14 kun, chat 120 · tahlil 8 · xulosa 4 · loyiha 6 · OCR 20, AI budjeti $10', 'adm.pl.agents': 'Agentlar', 'adm.pl.code': 'Kod', 'adm.pl.links': 'Offer link',
      'adm.pl.give': 'Kod berish', 'adm.pl.renew': 'Kodni yangilash', 'adm.pl.revoke': 'Agentlikdan chiqarish',
      'adm.pl.add': 'Agent qo\'shish', 'adm.pl.addQ': 'Kim uchun? (masalan: ism yoki guruh — faqat sizning ro\'yxatingiz uchun, ixtiyoriy)',
      'adm.pl.none': 'Hali agent yo\'q. «Agent qo\'shish» bilan havola yarating va uni agentga yuboring: u havolani Telegram\'da ochib, bir tugma bilan agent bo\'ladi.',
      'adm.pl.inv': 'Taklif havolalari', 'adm.pl.invMade': 'Havola yaratildi va nusxa olindi. U faqat hozir ko\'rinadi: bir marta ishlaydi, 7 kun amal qiladi.',
      'adm.pl.invCancel': 'Bekor qilish', 'adm.pl.st.open': 'Kutilmoqda', 'adm.pl.st.used': 'Ishlatildi', 'adm.pl.st.revoked': 'Bekor qilingan', 'adm.pl.st.expired': 'Muddati o\'tgan',
      'adm.pl.for': 'Kim uchun', 'adm.pl.until': 'Amal qiladi', 'adm.pl.status': 'Holat', 'adm.pl.reg': 'Ro\'yxatdan o\'tgan', 'adm.pl.piloted': 'Pilotda', 'adm.pl.paid': 'Pullik',
      'adm.pl.demo': 'Demo akkaunt', 'adm.pl.demoUnits': 'Demo sarfi (birlik)', 'adm.pl.demoLink': 'Demo ulash', 'adm.pl.demoQ': 'Master yaratgan test akkauntning ID raqami (Boshqaruv → test akkaunt). Unga 14 kunlik pilot huquqi beriladi.',
      'adm.pl.note': 'Agent huquq, tarif yoki chegirma bera olmaydi: kod, pilot va demo faqat shu yerda, master tomonidan. Agent faqat o\'z mijozlari ro\'yxatini ko\'radi (savol-javob matnisiz). Yurist, buxgalter, HR yoki tadbirkor mijozga pilot avtomatik ochiladi (jami 20, har agentga 4; PILOT_AUTO=off to\'xtatadi), qolgani shu yerda kutadi.', 'adm.pl.copied': 'Nusxa olindi',
      'adm.today': 'Bugun', 'adm.t.reg': 'Kutilayotgan arizalar', 'adm.t.orders': 'Yurist narxini kutayotgan buyurtmalar', 'adm.t.del': "O'chirish so'rovlari", 'adm.t.fb': 'Yangi xato xabarlari', 'adm.t.ai': 'Bugungi AI xarajati', 'adm.t.buy': 'Bugungi xaridlar', 'adm.buy': 'Bir martalik xaridlar', 'adm.buy.d': 'Telegram Stars orqali sotilgan xizmatlar', 'adm.buy.count': 'Xaridlar', 'adm.buy.uzs': "Katalog narxi, so'm", 'adm.buy.today': 'Bugun', 'adm.buy.product': 'Xizmat', 'adm.buy.units': 'Birlik', 'adm.buy.list': "So'nggi xaridlar", 'adm.buy.left': 'Qolgan', 'adm.buy.refunded': 'Qaytarilgan', 'adm.buy.ok': "To'langan", 'adm.buy.none': "Hali xarid yo'q (jadval migratsiyasi ishlamagan bo'lishi mumkin).", 'adm.buy.note': "So'mdagi summa — sotuv paytidagi katalog narxi. Stars'dan haqiqatda tushgan pul bu yerda ko'rinmaydi; qaytarilganlar hisoblanmaydi.", 'adm.p.chat5': '5 ta savol', 'adm.p.draft': 'AI hujjat loyihasi', 'adm.p.analysis': 'AI tahlil', 'adm.p.opinion': 'AI xulosa', 'adm.t.unknown': "ta narxi noma'lum",
      'adm.g.daily': 'Kundalik ishlar', 'adm.g.money': 'Tarif va xarajat', 'adm.g.catalog': 'Advokatlar va manbalar', 'adm.g.tech': 'Texnik',
      'adm.day': 'Kunlik', 'adm.month': 'Oylik', 'adm.days': 'kun', 'adm.calls': 'chaqiruv', 'adm.requests': "so'rov",
      'adm.known': "Narxi ma'lum", 'adm.unknown': "Narxi noma'lum", 'adm.failed': 'Xato', 'adm.avg': "O'rtacha / so'rov",
      'adm.incomplete': "to'liq emas", 'adm.model': 'Model', 'adm.service': 'Servis', 'adm.cost': 'Xarajat', 'adm.time': 'Vaqt',
      'adm.outcome': 'Natija', 'adm.stage': 'Bosqich', 'adm.status': 'Holat', 'adm.tokens': 'Token (kirish/chiqish)',
      'adm.all': 'Hammasi', 'adm.open': 'Ochish', 'adm.user': 'Foydalanuvchi', 'adm.total': 'Jami', 'adm.provider': 'Provayder',
      'adm.endpoint': "Yo'l", 'adm.users': 'Faol foydalanuvchilar', 'adm.peruser': 'Bir foydalanuvchiga (p50 / p95 / max)',
      'adm.pending': 'Kutilmoqda', 'adm.approved': 'Tasdiqlangan', 'adm.rejected': 'Rad etilgan',
      'adm.approve': 'Tasdiqlash', 'adm.reject': 'Rad etish', 'adm.reason': 'Sabab', 'adm.fee': 'Platforma', 'adm.payout': 'Yuristga', 'adm.fee.none': 'Komissiya % belgilanmagan (LAWYER_COMMISSION_PCT)', 'adm.approve.q': 'Arizani tasdiqlaysizmi?',
      'adm.grant': 'Tarif berish', 'adm.grant.d': "To'lov tasdiqlangandan keyin: foydalanuvchi, tarif va to'lov raqami.",
      'adm.search.user': 'Foydalanuvchi qidirish (kamida 2 belgi)', 'adm.plan': 'Tarif', 'adm.payref': "To'lov raqami (paymentRef)",
      'adm.amount': "Summa, so'm (ixtiyoriy)", 'adm.grant.ok': 'Tarif berildi', 'adm.grant.dup': "Bu to'lov allaqachon qayd etilgan",
      'adm.new': 'Yangi', 'adm.reviewed': "Ko'rib chiqilgan", 'adm.dismissed': 'Bekor qilingan', 'adm.mark.rev': "Ko'rib chiqildi", 'adm.mark.dis': 'Bekor qilish',
      'adm.ingested': 'Yuklangan', 'adm.ingest': 'Korpusga yuklash', 'adm.topic': 'Soha', 'adm.times': 'marta', 'adm.batch': 'Tanlanganlarni yuklash',
      'adm.batch.run': 'Yuklanmoqda', 'adm.topq': "Eng ko'p so'ralgan savollar", 'adm.csv': 'CSV yuklab olish', 'adm.weak': 'kuchsiz',
      'adm.missing': "Korpusda yo'q aktlar", 'adm.inbank': 'qa-korpusda bor',
      'adm.filter': 'Qidirish', 'adm.action': 'Amal', 'adm.who': 'Kim', 'adm.bg': 'Fon bezagi', 'adm.save': 'Saqlash', 'adm.saved': 'Saqlandi',
      'adm.bg.1': "To'r", 'adm.bg.2': 'Nuqtalar', 'adm.bg.3': 'Rangli fon', 'adm.bg.5': '§ belgisi', 'adm.bg.0': "Yo'q",
      'adm.draft': 'Qoralama', 'adm.active': 'Faol', 'adm.redeemed': 'Ishlatilgan', 'adm.expired': "Muddati o'tgan", 'adm.revoked': 'Bekor qilingan',
      'adm.revoke': 'Bekor qilish', 'adm.activate': 'Aktivlashtirish', 'adm.offer.new': 'Yangi taklif', 'adm.discount': 'Chegirma, %',
      'adm.validdays': 'Amal qilish, kun', 'adm.quote': 'Hisoblash', 'adm.create': 'Yaratish', 'adm.final': 'Yakuniy narx', 'adm.minprice': 'Eng past ruxsat',
      'adm.auto': 'Avtomatik', 'adm.human': 'Operator', 'adm.mode': 'Rejim', 'adm.switch': 'Almashtirish', 'adm.hermes': 'Hermes (soya rejim)',
      'adm.agree': 'Mos kelish', 'adm.license': 'Litsenziya', 'adm.published': "Katalogda", 'adm.yes': 'Ha', 'adm.no': "Yo'q", 'adm.edit': 'Tahrirlash',
      'adm.orders': 'Buyurtmalar', 'adm.catalog': 'Narxlar katalogi', 'adm.price': "Narx, so'm", 'adm.name': 'Nomi',
      'adm.years': 'yil', 'adm.doc': 'hujjat', 'adm.role': 'Rol', 'adm.resource': 'Resurs',
      'adm.del': "O'chirish so'rovlari", 'adm.del.d': "Botda akkauntni o'chirishni so'raganlar", 'adm.del.go': "O'chirish", 'adm.del.q': "Akkaunt va shaxsiy ma'lumotlar o'chiriladi (to'lov yozuvlari shaxsiy ma'lumotsiz qoladi). Davom etasizmi?", 'adm.done.t': 'Bajarilgan', 'adm.cancelled': 'Bekor qilingan',
      'adm.req': "So'rov", 'adm.calls.t': 'Chaqiruvlar', 'adm.close': 'Yopish', 'adm.done': 'Bajarildi', 'adm.err': 'Xato'
    },
    ru: {
      'adm.plenum': 'Судебная практика', 'adm.plenum.d': 'Постановления Пленума Верховного суда с lex.uz: число, последнее обновление, непрочитанные',
      'adm.plenum.note': 'Действующие постановления Пленума загружаются с lex.uz без ИИ: три редакции (кириллица, латиница, русский), пункты и статьи, названные в каждом пункте. Ответы их пока не используют (S2). «Пробный прогон» ничего не записывает; «Загрузить» записывает новые и изменённые.',
      'adm.plenum.c.in_force': 'Действующие', 'adm.plenum.c.oliy': 'Верховный суд', 'adm.plenum.c.xojalik': 'Высший хозяйственный суд', 'adm.plenum.c.qoshma': 'Совместные', 'adm.plenum.c.amendments': 'Изменяющие', 'adm.plenum.c.bands': 'Пункты', 'adm.plenum.c.checked': 'Последняя проверка',
      'adm.plenum.dry20': 'Пробный прогон (20)', 'adm.plenum.dry': 'Пробный прогон (все)', 'adm.plenum.apply': 'Загрузить', 'adm.plenum.applyQ': 'Все действующие постановления Пленума будут прочитаны с lex.uz и записаны (около 15 минут). Продолжить?',
      'adm.plenum.running': 'Идёт… страница обновится сама.', 'adm.plenum.started': 'Запущено', 'adm.plenum.weekly': 'Еженедельное обновление: включено', 'adm.plenum.weeklyOff': 'Еженедельное обновление выключено (PLENUM_SYNC=weekly, после первой загрузки)',
      'adm.plenum.runs': 'Запуски', 'adm.plenum.r.mode': 'Режим', 'adm.plenum.r.status': 'Статус', 'adm.plenum.r.by': 'Кто', 'adm.plenum.r.when': 'Когда', 'adm.plenum.r.listed': 'В списке', 'adm.plenum.r.nc': 'Новые / изменённые / без изменений', 'adm.plenum.r.failed': 'Не прочитано', 'adm.plenum.r.time': 'Время',
      'adm.plenum.mode.dry': 'пробный', 'adm.plenum.mode.apply': 'загрузка', 'adm.plenum.st.running': 'идёт', 'adm.plenum.st.done': 'готово', 'adm.plenum.st.failed': 'ошибка', 'adm.plenum.auto': 'скрипт или авто',
      'adm.plenum.list': 'Сохранённые постановления', 'adm.plenum.search': 'Название или номер…', 'adm.plenum.court.oliy': 'Верховный суд', 'adm.plenum.court.xojalik': 'Высший хозяйственный суд', 'adm.plenum.court.qoshma': 'Совместное',
      'adm.plenum.amend': 'изменяющее', 'adm.plenum.none': 'Постановлений пока нет — нажмите «Загрузить».', 'adm.plenum.preamble': 'Преамбула', 'adm.plenum.refs': 'Статьи', 'adm.plenum.failedList': 'Не прочитаны', 'adm.plenum.partial': 'Список прочитан не полностью',
      'nav.admin': 'Управление', 'adm.sub': 'Управление платформой: запросы, расходы, корпус, пользователи.',
      'adm.back': 'Управление', 'adm.old': 'Открыть в старом дашборде', 'adm.refresh': 'Обновить', 'adm.empty': 'Нет данных',
      'adm.cr.h': 'Кредит OpenAI и расходы на AI', 'adm.cr.spent': 'Потрачено', 'adm.cr.left': 'Осталось', 'adm.cr.pace': 'Темп (последние 7 дней)', 'adm.cr.day': 'день', 'adm.cr.month': 'мес.', 'adm.cr.today': 'Сегодня', 'adm.cr.thismonth': 'В этом месяце', 'adm.cr.expired': 'срок истёк', 'adm.cr.runsout': 'при таком темпе закончится:', 'adm.cr.lasts': 'хватит до конца срока:', 'adm.cr.note': 'Собственный учёт платформы (llm_spend_log): близок к счёту провайдера, но не сам счёт. Вызовы с неизвестной ценой считаются отдельно.', 'adm.ai': 'AI-запросы', 'adm.ai.d': 'Каждый запрос: модели, usage, стоимость',
      'adm.spend': 'Расходы', 'adm.spend.d': 'Расход API за месяц: провайдер, модель, пользователь',
      'adm.reg': 'Заявки и тарифы', 'adm.reg.d': 'Заявки юристов/студентов, выдача тарифа',
      'adm.fb': 'Качество', 'adm.fb.d': 'Ошибки в ответах и проверка',
      'adm.src': 'Предложенные источники', 'adm.src.d': 'Акты, которых нет в корпусе: загрузить или отклонить',
      'adm.cov': 'Покрытие корпуса', 'adm.cov.d': 'Слабые вопросы и самые частые',
      'adm.audit': 'Журнал аудита', 'adm.audit.d': 'Важные действия и кто их выполнил',
      'adm.landing': 'Лендинг', 'adm.landing.d': 'Фон juristai.uz',
      'adm.lab': 'Тест поиска DeepSeek', 'adm.lab.d': 'Сравнение DeepSeek Search и Fetch с нашим поиском по lex.uz (только тест)',
      'adm.lab.run': 'Запустить тест', 'adm.lab.running': 'Идёт… (1–2 минуты)', 'adm.lab.none': 'Тест ещё не запускался.', 'adm.lab.nokey': 'В Render нет DEEPSEEK_API_KEY.',
      'adm.lab.note': '5 вопросов × 2 поиска + 3 больших документа = 13 запросов, не более $0,01. На ответы не влияет.',
      'adm.lab.q': 'Вопрос', 'adm.lab.expect': 'Ожидаемый акт', 'adm.lab.ours': 'Наш поиск', 'adm.lab.ds1': 'DeepSeek: вопрос', 'adm.lab.ds2': 'DeepSeek: термин', 'adm.lab.top': 'DeepSeek топ-3',
      'adm.lab.fetch': 'Fetch: большие документы', 'adm.lab.doc': 'Документ', 'adm.lab.chars': 'Символы: DeepSeek / у нас', 'adm.lab.found': 'Нужное место', 'adm.lab.ms': 'Время',
      'adm.lab.pinned': 'по адресу', 'adm.lab.miss': 'не найден', 'adm.lab.place': '-е место', 'adm.lab.of': 'из',
      'adm.lab.s.ours': 'Найдено у нас', 'adm.lab.s.ds': 'Нашёл DeepSeek', 'adm.lab.s.top': 'DeepSeek топ-3', 'adm.lab.s.fetch': 'Fetch целиком', 'adm.lab.s.req': 'Запросы', 'adm.lab.s.cost': 'Не более',
      'adm.lab.last': 'Последний тест',
      'adm.mc': 'Сравнение моделей', 'adm.mc.d': 'DeepSeek Flash, GPT-6 Luna и GPT-6.1 Terra на одних вопросах и документах: качество, время, цена',
      'adm.mc.note': '15 вопросов чата (через настоящую цепочку ответа), 3 анализа договора и 2 юридических заключения на каждой модели. Ответы вслепую оценивает GPT-6.2 Sol. Около 1-1,5 часа; цена около $2-4. Работает от вашей сессии; клиентов не затрагивает.',
      'adm.mc.run': 'Запустить сравнение', 'adm.mc.running': 'Идёт', 'adm.mc.none': 'Сравнение ещё не запускалось.', 'adm.mc.nokey': 'В Render нет GPT_API_KEY.',
      'adm.mc.dl': 'Скачать отчёт (JSON)', 'adm.mc.cap': 'не более', 'adm.mc.spent': 'Потрачено', 'adm.mc.step': 'Сейчас', 'adm.mc.last': 'Последнее сравнение',
      'adm.mc.org': 'Организация OpenAI (владелец ключа)', 'adm.mc.proj': 'Проект', 'adm.mc.listed': 'Модели, доступные ключу', 'adm.mc.stopped': 'Остановлено',
      'adm.mc.chat': 'Вопросы чата', 'adm.mc.con': 'Анализ договора (7 специально вставленных рискованных пунктов)', 'adm.mc.op': 'Юридическое заключение', 'adm.mc.month': 'В месяц (объём последних 30 дней, всё на одной модели)',
      'adm.mc.model': 'Модель', 'adm.mc.ans': 'Ответов', 'adm.mc.own': 'Ответила сама', 'adm.mc.usd': 'Средняя цена', 'adm.mc.ms': 'Время (медиана)',
      'adm.mc.acc': 'Точность', 'adm.mc.cit': 'Ссылки', 'adm.mc.full': 'Полнота', 'adm.mc.lang': 'Язык', 'adm.mc.best': 'Лучший', 'adm.mc.guard': 'Проверка подтвердила',
      'adm.mc.planted': 'Найдено рискованных пунктов', 'adm.mc.find': 'Находки / с местом', 'adm.mc.sections': 'Полная структура', 'adm.mc.chars': 'Длина',
      'adm.mc.resume': 'Продолжить', 'adm.mc.stepname': 'Шаг', 'adm.mc.at': 'Где остановилось', 'adm.mc.stalls': 'Зависания сервера (больше 5 секунд - Render перезапускает)', 'adm.mc.stall': 'Самое долгое зависание', 'adm.mc.stepms': 'Время шага', 'adm.mc.rss': 'Память', 'adm.mc.cause': 'Где зависло (код)',
      'adm.mc.why.memory': 'не хватило памяти сервера, продолжите позже', 'adm.mc.why.interrupted': 'сервер перезапустился', 'adm.mc.why.budget': 'лимит бюджета', 'adm.mc.why.error': 'ошибка', 'adm.mc.why.session': 'сессия закончилась', 'adm.mc.why.openai_unreachable': 'нет связи с OpenAI',
      'adm.sa': 'Аудит безопасности', 'adm.sa.d': 'GPT-6.3 Astra читает код безопасности: вход, Telegram, роли, деньги, загрузка файлов, приватность',
      'adm.sa.note': 'Astra читает код 6 групп в два этапа: сначала находки, затем пытается опровергнуть каждую. Отправляется только код: база, данные клиентов и секреты не отправляются. Кредит тратится только по этой кнопке, лимит ниже. Находки — непроверенные гипотезы: каждая проверяется вручную и до исправления нигде не публикуется. Около 30-60 минут.',
      'adm.sa.run': 'Запустить аудит', 'adm.sa.running': 'Идёт', 'adm.sa.resume': 'Продолжить', 'adm.sa.dl': 'Скачать отчёт (JSON)', 'adm.sa.none': 'Аудит ещё не запускался.', 'adm.sa.nokey': 'В Render нет GPT_API_KEY.',
      'adm.sa.size': 'Отправляемый код', 'adm.sa.tokens': 'токенов (примерно)', 'adm.sa.worst': 'Худший случай', 'adm.sa.cap': 'Лимит', 'adm.sa.secrets': 'Строк, похожих на секрет', 'adm.sa.spent': 'Потрачено', 'adm.sa.step': 'Сейчас', 'adm.sa.last': 'Последний аудит', 'adm.sa.stopped': 'Остановлен',
      'adm.sa.group': 'Группа', 'adm.sa.files': 'Файлы', 'adm.sa.p1': 'Этап 1', 'adm.sa.p2': 'Этап 2', 'adm.sa.found': 'Находок', 'adm.sa.findings': 'Находки', 'adm.sa.sev': 'Уровень', 'adm.sa.where': 'Место', 'adm.sa.what': 'Что', 'adm.sa.who': 'Кто', 'adm.sa.verdict': 'Этап 2', 'adm.sa.dropped': 'Отброшенные', 'adm.sa.reason': 'Причина', 'adm.sa.empty': 'Находок не осталось.',
      'adm.sa.v.confirmed': 'подтвердил', 'adm.sa.v.uncertain': 'неясно', 'adm.sa.v.unchecked': 'не проверено', 'adm.sa.r.refuted': 'опровергнуто', 'adm.sa.r.quote_missing': 'цитаты нет в коде',
      'adm.sa.st.done': 'готово', 'adm.sa.st.error': 'ошибка', 'adm.sa.st.skipped': 'находок нет', 'adm.sa.st.running': 'идёт', 'adm.sa.why.budget': 'достигнут лимит', 'adm.sa.why.error': 'есть ошибка, можно продолжить', 'adm.sa.why.restart': 'сервер перезапустился',
      'adm.mc.vol': 'Запросы (30 дней)', 'adm.mc.total': 'Итого', 'adm.mc.judgeNote': 'Оценка 1-5, судья GPT-6.2 Sol. Судья из семейства OpenAI и может ему благоволить: прочитайте несколько ответов сами.',
      'adm.lab.how': 'Наш поиск: страницы поиска lex.uz (термины AI-планировщика, фильтр кодекс/закон), место в общем списке. DeepSeek: с site:lex.uz, место среди 10 результатов.',
      'adm.offers': 'Скидки', 'adm.offers.d': 'Индивидуальные тарифные предложения',
      'adm.tg': 'Telegram-агент', 'adm.tg.d': 'Диалоги, режим оператора, Hermes',
      'adm.att': 'Адвокаты', 'adm.att.d': 'Проверка лицензий и каталог',
      'adm.svc': 'Платные услуги', 'adm.svc.d': 'Заказы документов и цены',
      'adm.more': 'Остальное в старом дашборде', 'adm.more.d': 'Загрузка в корпус, очередь, опрос, прогноз',
      'adm.pilot': 'CustDev-пилот', 'adm.pilot.d': 'Агенты-стажёры, ссылки, заявки на 14-дневный пилот', 'adm.t.pilot': 'Заявки на пилот',
      'adm.today': 'Сегодня', 'adm.t.reg': 'Заявки в ожидании', 'adm.t.orders': 'Заказы ждут цену юриста', 'adm.t.del': 'Запросы на удаление', 'adm.t.fb': 'Новые сообщения об ошибках', 'adm.t.ai': 'Расход AI сегодня', 'adm.t.buy': 'Покупки сегодня', 'adm.buy': 'Разовые покупки', 'adm.buy.d': 'Услуги, проданные за Telegram Stars', 'adm.buy.count': 'Покупки', 'adm.buy.uzs': 'Цена каталога, сум', 'adm.buy.today': 'Сегодня', 'adm.buy.product': 'Услуга', 'adm.buy.units': 'Единиц', 'adm.buy.list': 'Последние покупки', 'adm.buy.left': 'Осталось', 'adm.buy.refunded': 'Возврат', 'adm.buy.ok': 'Оплачено', 'adm.buy.none': 'Покупок пока нет (возможно, миграция не применена).', 'adm.buy.note': 'Сумма в сумах — цена каталога на момент продажи. Фактическая выплата за Stars здесь не видна; возвраты не учитываются.', 'adm.p.chat5': '5 вопросов', 'adm.p.draft': 'AI-проект документа', 'adm.p.analysis': 'AI-анализ', 'adm.p.opinion': 'AI-заключение', 'adm.t.unknown': 'без цены',
      'adm.g.daily': 'Ежедневные дела', 'adm.g.money': 'Тарифы и расходы', 'adm.g.catalog': 'Адвокаты и источники', 'adm.g.tech': 'Техническое',
      'adm.day': 'По дням', 'adm.month': 'По месяцам', 'adm.days': 'дн.', 'adm.calls': 'вызовов', 'adm.requests': 'запросов',
      'adm.known': 'Известная стоимость', 'adm.unknown': 'Неизвестная стоимость', 'adm.failed': 'Ошибки', 'adm.avg': 'Средняя / запрос',
      'adm.incomplete': 'неполная', 'adm.model': 'Модель', 'adm.service': 'Сервис', 'adm.cost': 'Стоимость', 'adm.time': 'Время',
      'adm.outcome': 'Итог', 'adm.stage': 'Этап', 'adm.status': 'Статус', 'adm.tokens': 'Токены (вход/выход)',
      'adm.all': 'Все', 'adm.open': 'Открыть', 'adm.user': 'Пользователь', 'adm.total': 'Итого', 'adm.provider': 'Провайдер',
      'adm.endpoint': 'Путь', 'adm.users': 'Активные пользователи', 'adm.peruser': 'На пользователя (p50 / p95 / max)',
      'adm.pending': 'Ожидают', 'adm.approved': 'Одобренные', 'adm.rejected': 'Отклонённые',
      'adm.approve': 'Одобрить', 'adm.reject': 'Отклонить', 'adm.reason': 'Причина', 'adm.fee': 'Платформа', 'adm.payout': 'Юристу', 'adm.fee.none': 'Комиссия % не задана (LAWYER_COMMISSION_PCT)', 'adm.approve.q': 'Одобрить заявку?',
      'adm.grant': 'Выдать тариф', 'adm.grant.d': 'После подтверждения оплаты: пользователь, тариф и номер платежа.',
      'adm.search.user': 'Поиск пользователя (от 2 символов)', 'adm.plan': 'Тариф', 'adm.payref': 'Номер платежа (paymentRef)',
      'adm.amount': 'Сумма, сум (необязательно)', 'adm.grant.ok': 'Тариф выдан', 'adm.grant.dup': 'Этот платёж уже учтён',
      'adm.new': 'Новые', 'adm.reviewed': 'Проверенные', 'adm.dismissed': 'Отклонённые', 'adm.mark.rev': 'Проверено', 'adm.mark.dis': 'Отклонить',
      'adm.ingested': 'Загруженные', 'adm.ingest': 'Загрузить в корпус', 'adm.topic': 'Отрасль', 'adm.times': 'раз', 'adm.batch': 'Загрузить выбранные',
      'adm.batch.run': 'Загрузка', 'adm.topq': 'Самые частые вопросы', 'adm.csv': 'Скачать CSV', 'adm.weak': 'слабых',
      'adm.missing': 'Акты, которых нет в корпусе', 'adm.inbank': 'есть в qa-корпусе',
      'adm.filter': 'Поиск', 'adm.action': 'Действие', 'adm.who': 'Кто', 'adm.bg': 'Фон', 'adm.save': 'Сохранить', 'adm.saved': 'Сохранено',
      'adm.bg.1': 'Сетка', 'adm.bg.2': 'Точки', 'adm.bg.3': 'Цветной фон', 'adm.bg.5': 'Знак §', 'adm.bg.0': 'Нет',
      'adm.draft': 'Черновик', 'adm.active': 'Активные', 'adm.redeemed': 'Использованные', 'adm.expired': 'Истёкшие', 'adm.revoked': 'Отменённые',
      'adm.revoke': 'Отменить', 'adm.activate': 'Активировать', 'adm.offer.new': 'Новое предложение', 'adm.discount': 'Скидка, %',
      'adm.validdays': 'Срок действия, дней', 'adm.quote': 'Рассчитать', 'adm.create': 'Создать', 'adm.final': 'Итоговая цена', 'adm.minprice': 'Минимально допустимая',
      'adm.auto': 'Автомат', 'adm.human': 'Оператор', 'adm.mode': 'Режим', 'adm.switch': 'Переключить', 'adm.hermes': 'Hermes (теневой режим)',
      'adm.agree': 'Совпадение', 'adm.license': 'Лицензия', 'adm.published': 'В каталоге', 'adm.yes': 'Да', 'adm.no': 'Нет', 'adm.edit': 'Изменить',
      'adm.orders': 'Заказы', 'adm.catalog': 'Каталог цен', 'adm.price': 'Цена, сум', 'adm.name': 'Название',
      'adm.years': 'лет', 'adm.doc': 'документ', 'adm.role': 'Роль', 'adm.resource': 'Ресурс',
      'adm.del': 'Запросы на удаление', 'adm.del.d': 'Кто попросил удалить аккаунт в боте', 'adm.del.go': 'Удалить', 'adm.del.q': 'Аккаунт и личные данные будут удалены (записи об оплате останутся без личных данных). Продолжить?', 'adm.done.t': 'Выполненные', 'adm.cancelled': 'Отклонённые',
      'adm.req': 'Запрос', 'adm.calls.t': 'Вызовы', 'adm.close': 'Закрыть', 'adm.done': 'Готово', 'adm.err': 'Ошибка'
    },
    en: {
      'nav.admin': 'Admin', 'adm.sub': 'Platform management: requests, costs, corpus, users.', 'adm.back': 'Admin',
      'adm.old': 'Open in the old dashboard', 'adm.refresh': 'Refresh', 'adm.empty': 'No data',
      'adm.cr.h': 'OpenAI credit and AI spend', 'adm.cr.spent': 'Spent', 'adm.cr.left': 'Left', 'adm.cr.pace': 'Pace (last 7 days)', 'adm.cr.day': 'day', 'adm.cr.month': 'month', 'adm.cr.today': 'Today', 'adm.cr.thismonth': 'This month', 'adm.cr.expired': 'expired', 'adm.cr.runsout': 'runs out at this pace on', 'adm.cr.lasts': 'lasts until it expires on', 'adm.cr.note': "The platform's own ledger (llm_spend_log): close to the provider's bill, not the bill itself. Calls of unknown cost are counted apart.", 'adm.ai': 'AI requests', 'adm.spend': 'Spend', 'adm.reg': 'Applications & plans', 'adm.fb': 'Quality', 'adm.src': 'Suggested sources',
      'adm.sa': 'Security audit', 'adm.sa.d': 'GPT-6.3 Astra reads the security code: sign-in, Telegram, roles, money, uploads, privacy',
      'adm.sa.note': 'Astra reads 6 groups of code in two passes: findings first, then it tries to refute each one. Only code is sent: no database, client data or secrets. Credit is spent only when this button is pressed; the cap is below. Findings are unchecked leads: each is checked by hand and published nowhere until fixed. About 30-60 minutes.',
      'adm.sa.run': 'Start the audit', 'adm.sa.running': 'Running', 'adm.sa.resume': 'Resume', 'adm.sa.dl': 'Download the report (JSON)', 'adm.sa.none': 'No audit yet.', 'adm.sa.nokey': 'GPT_API_KEY is not set on Render.',
      'adm.sa.size': 'Code to send', 'adm.sa.tokens': 'tokens (approx.)', 'adm.sa.worst': 'Worst case', 'adm.sa.cap': 'Cap', 'adm.sa.secrets': 'Secret-like lines', 'adm.sa.spent': 'Spent', 'adm.sa.step': 'Now', 'adm.sa.last': 'Last audit', 'adm.sa.stopped': 'Stopped',
      'adm.sa.group': 'Group', 'adm.sa.files': 'Files', 'adm.sa.p1': 'Pass 1', 'adm.sa.p2': 'Pass 2', 'adm.sa.found': 'Findings', 'adm.sa.findings': 'Findings', 'adm.sa.sev': 'Severity', 'adm.sa.where': 'Where', 'adm.sa.what': 'What', 'adm.sa.who': 'Who', 'adm.sa.verdict': 'Pass 2', 'adm.sa.dropped': 'Dropped', 'adm.sa.reason': 'Reason', 'adm.sa.empty': 'No findings left.',
      'adm.sa.v.confirmed': 'confirmed', 'adm.sa.v.uncertain': 'uncertain', 'adm.sa.v.unchecked': 'unchecked', 'adm.sa.r.refuted': 'refuted', 'adm.sa.r.quote_missing': 'quote not in the code',
      'adm.sa.st.done': 'done', 'adm.sa.st.error': 'error', 'adm.sa.st.skipped': 'no findings', 'adm.sa.st.running': 'running', 'adm.sa.why.budget': 'cap reached', 'adm.sa.why.error': 'an error, can be resumed', 'adm.sa.why.restart': 'server restarted',
      'adm.cov': 'Corpus coverage', 'adm.audit': 'Audit log', 'adm.landing': 'Landing', 'adm.lab': 'DeepSeek search test', 'adm.mc': 'Model comparison', 'adm.offers': 'Discounts', 'adm.tg': 'Telegram agent',
      'adm.pilot': 'CustDev pilot', 'adm.pilot.d': 'Student agents, offer links, 14-day pilot requests', 'adm.t.pilot': 'Pilot requests',
      'adm.att': 'Lawyers', 'adm.svc': 'Paid services', 'adm.more': 'Still in the old dashboard', 'adm.today': 'Today', 'adm.buy': 'One-time purchases', 'adm.g.daily': 'Daily work', 'adm.g.money': 'Plans and spend', 'adm.g.catalog': 'Lawyers and sources', 'adm.g.tech': 'Technical', 'adm.del': 'Deletion requests'
    }
  };
  ['uz', 'ru', 'en'].forEach(function (l) { var d = G.JAI_I18N[l] = G.JAI_I18N[l] || {}; Object.keys(L[l]).forEach(function (k) { if (d[k] === undefined) d[k] = L[l][k]; }); });
  var t = J.t;

  J.isMaster = function () { return !!(J.S.user && J.S.user.role === 'master'); };

  /* ---------- yordamchilar ---------- */
  function usd(n) { return n == null ? '—' : '$' + Number(n).toFixed(Number(n) < 1 ? 4 : 2); }
  function uzs(n) { return n == null ? '—' : J.fmtNum(n) + " so'm"; }
  function dt(d) { if (!d) return ''; var x = new Date(d); if (isNaN(x)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return J.fmtDate(d) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes()); }
  function n0(x) { return J.fmtNum(Number(x) || 0); }
  function empty() { return '<div class="empty-state">' + esc(t('adm.empty')) + '</div>'; }
  function errBox(r) { return '<div class="empty-state err">' + esc(J.errMsg(r && r.data)) + '</div>'; }
  function skel() { return '<div class="skel" style="margin:18px 0"></div><div class="skel" style="width:70%"></div>'; }
  function table(head, rows) {
    if (!rows.length) return empty();
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function td(v, raw) { return '<td>' + (raw ? v : esc(v == null ? '' : v)) + '</td>'; }
  function tabs(list, cur) { return '<div class="tabs">' + list.map(function (x) { return '<button type="button" data-tab="' + esc(x[0]) + '" class="' + (x[0] === cur ? 'on' : '') + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
  function kv(items) { return '<div class="kv">' + items.map(function (x) { return '<div><small>' + esc(x[0]) + '</small><b class="num">' + x[1] + '</b></div>'; }).join('') + '</div>'; }
  function busy(btn, on) { if (btn) { btn.disabled = !!on; } }

  // [key, icon, title key, group]; the hub shows the groups in this order (2026-10-21: "Xarajat" removed -
  // "AI so'rovlar" shows the same spend with unknown cost counted)
  var SECTIONS = [
    ['qabul', 'user', 'adm.reg', 'daily'], ['pilot', 'spark', 'adm.pilot', 'daily'], ['xizmatlar', 'doc', 'adm.svc', 'daily'], ['ochirish', 'trash', 'adm.del', 'daily'],
    ['sifat', 'flag', 'adm.fb', 'daily'], ['telegram', 'tg', 'adm.tg', 'daily'],
    ['xaridlar', 'tg', 'adm.buy', 'money'], ['chegirmalar', 'spark', 'adm.offers', 'money'], ['ai', 'chat', 'adm.ai', 'money'],
    ['advokatlar', 'scale', 'adm.att', 'catalog'], ['manbalar', 'book', 'adm.src', 'catalog'], ['plenum', 'scale', 'adm.plenum', 'catalog'],
    ['korpus', 'search', 'adm.cov', 'tech'], ['audit', 'shield', 'adm.audit', 'tech'], ['kirish', 'lock', 'adm.acc', 'tech'], ['ovoz', 'mic', 'adm.vc', 'tech'], ['landing', 'globe', 'adm.landing', 'tech'], ['sinov', 'spark', 'adm.lab', 'tech'], ['modellar', 'spark', 'adm.mc', 'tech'], ['xavfsizlik', 'shield', 'adm.sa', 'tech']
  ];
  var GROUPS = [['daily', 'adm.g.daily'], ['money', 'adm.g.money'], ['catalog', 'adm.g.catalog'], ['tech', 'adm.g.tech']];

  /** Bo'lim qobig'i: sarlavha, orqaga, yangilash; body ichini loader to'ldiradi. */
  function shell(key, loader) {
    var sec = SECTIONS.filter(function (s) { return s[0] === key; })[0];
    J.setTitle(t(sec[2]));
    var v = J.mount('<div class="wrap"><div class="vh"><div><a class="muted" href="#/boshqaruv" style="font-size:13px">← ' + esc(t('adm.back')) + '</a><h2 style="margin-top:6px">' + esc(t(sec[2])) + '</h2><p>' + esc(t(sec[2] + '.d')) + '</p></div>' +
      '<button class="pill ghost sm" data-a="rf" type="button">' + esc(t('adm.refresh')) + '</button></div><div class="adm-b">' + skel() + '</div></div>');
    var body = $('.adm-b', v);
    // a tab or "Yangilash" draws the section again in place (the owner, 2026-12-24): it keeps its height until the
    // new list is in, so the tabs stay under the pointer and the page does not jump up and back
    var gen = 0;
    var run = function () {
      var g = ++gen;
      if (body.offsetHeight) body.style.minHeight = body.offsetHeight + 'px';
      setTimeout(function () { if (g === gen) body.style.minHeight = ''; }, 1500);
      body.innerHTML = skel(); loader(body, run);
    };
    $('[data-a=rf]', v).onclick = run;
    run();
    return v;
  }

  /* ---------- hub ---------- */
  J.viewAdmin = function () {
    J.setTitle(t('nav.admin'));
    function tile(s) {
      return '<a class="tile" href="#/boshqaruv/' + s[0] + '"><span class="tile-h">' + J.icon(s[1]) + '</span><b>' + esc(t(s[2])) + '</b><p>' + esc(t(s[2] + '.d')) + '</p><span class="tile-f"><span class="tag adm-count" data-k="' + s[0] + '"></span></span></a>';
    }
    var groups = GROUPS.map(function (g) {
      var list = SECTIONS.filter(function (s) { return s[3] === g[0]; }).map(tile).join('')
        + (g[0] === 'tech' ? '<a class="tile" href="/dashboard.html"><span class="tile-h">' + J.icon('layers') + '</span><b>' + esc(t('adm.more')) + '</b><p>' + esc(t('adm.more.d')) + '</p></a>' : '');
      return '<h3 class="adm-gh">' + esc(t(g[1])) + '</h3><div class="grid3">' + list + '</div>';
    }).join('');
    // "Bugun": what needs a decision now, and today's AI spend
    var today = '<div class="card adm-today"><h4>' + esc(t('adm.today')) + '</h4><div class="adm-today-b">' + skel() + '</div></div>';
    var v = J.mount('<div class="wrap"><div class="vh"><div><h2>' + esc(t('nav.admin')) + '</h2><p>' + esc(t('adm.sub')) + '</p></div></div>' + today + groups + '</div>');
    var todayItems = {};
    function drawToday() {
      var order = [['qabul', 'adm.t.reg'], ['pilot', 'adm.t.pilot'], ['xizmatlar', 'adm.t.orders'], ['ochirish', 'adm.t.del'], ['sifat', 'adm.t.fb'], ['xaridlar', 'adm.t.buy'], ['ai', 'adm.t.ai']];
      $('.adm-today-b', v).innerHTML = '<div class="kv">' + order.map(function (o) {
        var x = todayItems[o[0]];
        return '<a href="#/boshqaruv/' + o[0] + '" style="color:inherit;text-decoration:none"><small>' + esc(t(o[1])) + '</small><b class="num">' + (x == null ? '…' : esc(x)) + '</b></a>';
      }).join('') + '</div>';
    }
    drawToday();
    function put(k, val) { todayItems[k] = val; drawToday(); }
    J.api('/api/admin/service-orders?limit=100&status=pending_lawyer_review').then(function (r) { put('xizmatlar', r.ok ? String((r.data.items || []).length) : '—'); });
    J.api('/api/admin/sales/pilot-requests?status=pending').then(function (r) { put('pilot', r.ok ? String((r.data.requests || []).length) : '—'); });
    J.api('/api/admin/one-time-purchases?days=1&limit=1').then(function (r) { put('xaridlar', r.ok && r.data.available ? r.data.today.count + (r.data.today.stars ? ' · ' + r.data.today.stars + ' ⭐' : '') : '—'); });
    J.api('/api/admin/ai-usage/report?period=day').then(function (r) {
      var ps = r.ok ? (r.data.periods || []) : [], last = ps[ps.length - 1] || null;
      // unknown cost is never shown as $0: the calls without a price are counted beside the known spend
      put('ai', last ? '$' + Number(last.known_cost_usd || 0).toFixed(2) + (Number(last.unknown_cost_calls) ? ' · +' + last.unknown_cost_calls + ' ' + t('adm.t.unknown') : '') : '—');
    });
    // kutilayotgan ishlar soni (bo'lsa)
    J.api('/api/registration-requests/stats').then(function (r) { put('qabul', r.ok ? String(Number(r.data.pending) || 0) : '—'); if (r.ok && Number(r.data.pending) > 0) setCount(v, 'qabul', r.data.pending + ' ' + t('adm.pending').toLowerCase()); });
    J.api('/api/admin/answer-feedback?status=new').then(function (r) { put('sifat', r.ok ? String(Number(r.data.newCount) || 0) : '—'); if (r.ok && r.data.newCount > 0) setCount(v, 'sifat', r.data.newCount + ' ' + t('adm.new').toLowerCase()); });
    J.api('/api/admin/suggested-sources?status=pending').then(function (r) { if (r.ok && (r.data.suggestions || []).length) setCount(v, 'manbalar', (r.data.suggestions || []).length + ' ' + t('adm.pending').toLowerCase()); });
    J.api('/api/admin/account-deletions?status=pending').then(function (r) { put('ochirish', r.ok ? String((r.data.requests || []).length) : '—'); if (r.ok && (r.data.requests || []).length) setCount(v, 'ochirish', (r.data.requests || []).length + ' ' + t('adm.pending').toLowerCase()); });
  };
  function setCount(v, k, txt) { var el = $('.adm-count[data-k="' + k + '"]', v); if (el) el.innerHTML = '<span class="dot warn"></span>' + esc(txt); }

  /* ---------- AI so'rovlar ---------- */
  var aiState = { period: 'day', days: 7, service: '' };
  function viewAi() {
    shell('ai', function (body, again) {
      body.innerHTML = '<div class="filters"><span class="seg">' + [['day', 'adm.day'], ['month', 'adm.month']].map(function (p) { return '<button type="button" data-p="' + p[0] + '" class="' + (aiState.period === p[0] ? 'on' : '') + '">' + esc(t(p[1])) + '</button>'; }).join('') + '</span></div>' +
        '<div class="ai-credit">' + skel() + '</div>' +
        '<div class="ai-rep">' + skel() + '</div><h3 style="font-size:18px;margin:26px 0 6px">' + esc(QL('h')) + '</h3><p class="muted" style="font-size:13px;margin:0 0 12px">' + esc(QL('lead')) + '</p><div class="ai-q">' + skel() + '</div>' +
        '<h3 style="font-size:18px;margin:26px 0 6px">' + esc(GL('h')) + '</h3><p class="muted" style="font-size:13px;margin:0 0 12px">' + esc(GL('lead')) + '</p><div class="ai-ag">' + skel() + '</div>' +
        '<h3 style="font-size:18px;margin:26px 0 12px">' + esc(t('adm.calls.t')) + '</h3>' +
        '<div class="filters"><select class="inp ai-days">' + [1, 7, 30, 90].map(function (d) { return '<option value="' + d + '"' + (d === aiState.days ? ' selected' : '') + '>' + d + ' ' + esc(t('adm.days')) + '</option>'; }).join('') + '</select>' +
        '<select class="inp ai-svc"><option value="">' + esc(t('adm.all')) + '</option>' + ['web', 'telegram', 'workspace'].map(function (s) { return '<option' + (s === aiState.service ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div><div class="ai-req">' + skel() + '</div>';
      $$('[data-p]', body).forEach(function (b) { b.onclick = function () { aiState.period = b.dataset.p; again(); }; });
      $('.ai-days', body).onchange = function () { aiState.days = Number(this.value); loadReq(); loadQuality(); loadAgents(); };
      $('.ai-svc', body).onchange = function () { aiState.service = this.value; loadReq(); };
      J.selects(body);
      // the OpenAI credit and today's / this month's spend by provider (2026-12-22, owner: always in view)
      J.api('/api/admin/ai-credit').then(function (r) {
        var box = $('.ai-credit', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var d = r.data, c = d.credit || {};
        var end = c.expired ? t('adm.cr.expired') : (c.runsOutOn ? t('adm.cr.runsout') + ' ' + c.runsOutOn : t('adm.cr.lasts') + ' ' + c.until);
        box.innerHTML = '<h3 style="font-size:18px;margin:0 0 10px">' + esc(t('adm.cr.h')) + '</h3>' + kv([
          [t('adm.cr.spent'), usd(c.spentUsd) + ' / ' + usd(c.creditUsd) + (c.usedPct == null ? '' : ' (' + c.usedPct + ' %)')],
          [t('adm.cr.left'), usd(c.leftUsd) + ' · ' + end],
          [t('adm.cr.pace'), usd(c.perDayUsd) + ' / ' + t('adm.cr.day') + ' · ' + usd(c.perMonthUsd) + ' / ' + t('adm.cr.month')],
          [t('adm.cr.today'), usd(d.todayUsd) + ' · ' + t('adm.cr.thismonth') + ' ' + usd(d.monthUsd)]
        ]) + table([t('adm.provider'), t('adm.cr.today'), t('adm.cr.thismonth'), t('adm.calls'), t('adm.unknown')], (d.providers || []).map(function (p) {
          return '<tr>' + td(p.provider) + td(usd(p.todayUsd)) + td(usd(p.monthUsd)) + td(n0(p.calls)) + td(n0(p.unknownCalls)) + '</tr>';
        })) + '<p class="note">' + esc(t('adm.cr.note')) + '</p>';
      });
      J.api('/api/admin/ai-usage/report?period=' + aiState.period).then(function (r) {
        var box = $('.ai-rep', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var ps = (r.data.periods || []).slice().reverse(), last = ps[0] || {};
        var models = {};
        (r.data.periods || []).forEach(function (p) { (p.by_model || []).forEach(function (m) { var k = m.model || '?'; var x = models[k] = models[k] || { model: k, provider: m.provider, calls: 0, usd: 0, unk: 0 }; x.calls += m.calls || 0; x.usd += m.known_cost_usd || 0; x.unk += m.unknown_cost_calls || 0; }); });
        box.innerHTML = kv([
          [t('adm.requests') + ' · ' + (last.period || ''), n0(last.requests)], [t('adm.known'), usd(last.known_cost_usd)],
          [t('adm.unknown'), n0(last.unknown_cost_calls) + ' ' + t('adm.calls')], [t('adm.avg'), last.average_cost_per_request_usd == null ? '—' : usd(last.average_cost_per_request_usd)]
        ]) + table([t('adm.time'), t('adm.requests'), t('adm.calls'), t('adm.known'), t('adm.unknown'), t('adm.failed')], ps.map(function (p) {
          return '<tr>' + td(p.period) + td(n0(p.requests)) + td(n0(p.calls)) + td(usd(p.known_cost_usd) + (p.cost_complete ? '' : ' (' + t('adm.incomplete') + ')')) + td(n0(p.unknown_cost_calls)) + td(n0(p.failed_calls)) + '</tr>';
        })) + '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.model')) + '</h3>' +
        table([t('adm.model'), t('adm.provider'), t('adm.calls'), t('adm.known'), t('adm.unknown')], Object.keys(models).map(function (k) { return models[k]; }).sort(function (a, b) { return b.usd - a.usd; }).map(function (m) {
          return '<tr>' + td(m.model) + td(m.provider) + td(n0(m.calls)) + td(usd(m.usd)) + td(n0(m.unk)) + '</tr>';
        })) + (r.data.note ? '<p class="note">' + esc(r.data.note) + '</p>' : '');
      });
      // X4 (2026-11-10 audit, Q7): where answers degrade, from what the requests already record - no AI, no text
      function loadQuality() {
        var box = $('.ai-q', body); box.innerHTML = skel();
        J.api('/api/admin/ai-usage/quality?days=' + aiState.days).then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          var sv = r.data.services || {}, names = Object.keys(sv);
          if (!names.length) { box.innerHTML = '<p class="muted">' + esc(QL('none')) + '</p>'; return; }
          var rows = ['withheldSome', 'unverified', 'unchecked', 'truncated', 'noSources', 'lexDown', 'lexPartial', 'crossCheckWeak', 'quotesRemoved', 'lowConfidence', 'notDelivered'];
          var cell = function (x, k) { return x[k] ? x.share[k] + ' % (' + n0(x[k]) + ')' : '—'; };
          box.innerHTML = table([QL('what')].concat(names.map(function (n) { return n + ' · ' + n0(sv[n].answers); })), rows.map(function (k) {
            return '<tr>' + td(QL(k)) + names.map(function (n) { return td(cell(sv[n], k)); }).join('') + '</tr>';
          })) + (function () {
            var d = {}; names.forEach(function (n) { Object.keys(sv[n].degraded || {}).forEach(function (k) { d[k] = (d[k] || 0) + sv[n].degraded[k]; }); });
            var ks = Object.keys(d); return ks.length ? '<p class="note">' + esc(QL('deg')) + ': ' + esc(ks.map(function (k) { return k + ' ' + d[k]; }).join(' · ')) + '</p>' : '';
          })();
        });
      }
      loadQuality();
      // X8 (2026-11-10 audit, G7): where agent runs succeed, stop and what one costs - run records only, no text
      function loadAgents() {
        var box = $('.ai-ag', body); box.innerHTML = skel();
        J.api('/api/admin/agent-runs/metrics?days=' + aiState.days).then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          var gs = r.data.groups || [];
          if (!gs.length) { box.innerHTML = '<p class="muted">' + esc(GL('none')) + '</p>'; return; }
          var wf = GL('wf'), dash = function (v, suf) { return v == null ? '—' : v + (suf || ''); };
          var pairs = function (o) { return Object.keys(o || {}).map(function (k) { return (GL('why')[k] || k) + ' ' + o[k]; }).join(' · '); };
          box.innerHTML = table([GL('c_wf'), GL('c_runs'), GL('c_ok'), GL('c_ask'), GL('c_stop'), GL('c_time'), GL('c_cost')], gs.map(function (g) {
            var stop = [pairs(g.reasons), Object.keys(g.stoppedAt || {}).length ? GL('at') + ': ' + Object.keys(g.stoppedAt).map(function (k) { return k + ' ' + g.stoppedAt[k]; }).join(', ') : ''].filter(Boolean).join(' · ');
            var cost = g.avgKnownCostUsd == null ? '—' : usd(g.avgKnownCostUsd) + (g.unknownCostRuns ? ' (' + GL('unk') + ' ' + n0(g.unknownCostRuns) + ')' : '');
            return '<tr>' + td((wf[g.workflow] || g.workflow) + ' · ' + g.channel) +
              td(n0(g.runs) + (g.live || g.awaitingApproval ? ' (' + GL('open') + ' ' + n0(g.live + g.awaitingApproval) + ')' : '')) +
              td(g.successPct == null ? '—' : g.successPct + ' % (' + n0(g.done) + ')') + td(g.needsInput ? g.needsInputPct + ' % (' + n0(g.needsInput) + ')' : '—') +
              td(stop || '—') + td(dash(g.medianSec, ' s') + (g.p90Sec == null ? '' : ' / ' + g.p90Sec + ' s') + (g.resumed ? ' · ' + GL('res') + ' ' + n0(g.resumed) : '')) + td(cost) + '</tr>';
          }));
        });
      }
      loadAgents();
      function loadReq() {
        var box = $('.ai-req', body); box.innerHTML = skel();
        J.api('/api/admin/ai-usage/requests?limit=100&days=' + aiState.days + (aiState.service ? '&service=' + encodeURIComponent(aiState.service) : '')).then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          var list = r.data.requests || [];
          box.innerHTML = table([t('adm.time'), t('adm.service'), t('adm.outcome'), t('adm.model'), t('adm.calls'), t('adm.cost'), ''], list.map(function (q) {
            return '<tr>' + td(dt(q.started_at)) + td(q.service + (q.kind ? ' · ' + q.kind : '')) + td(q.outcome || '') + td((q.models || []).join(', ')) +
              td(n0(q.calls) + (q.failed_calls ? ' · ' + q.failed_calls + ' ✕' : '')) + td(usd(q.known_cost_usd) + (q.unknown_cost_calls ? ' + ' + q.unknown_cost_calls + '?' : '')) +
              '<td><button class="pill ghost sm" data-id="' + esc(q.request_id) + '">' + esc(t('adm.open')) + '</button></td></tr>';
          }));
          $$('[data-id]', box).forEach(function (b) { b.onclick = function () { aiDetail(b.dataset.id); }; });
        });
      }
      loadReq();
    });
  }
  var QS = {
    uz: { h: 'Javob sifati', lead: 'Huquqiy javoblar zanjiri qayerda zaiflashgani — so‘rovlar yozuvidan, AI’siz. Bu yuridik to‘g‘rilik o‘lchovi emas. Davr pastdagi "kun" tanlovi bilan.', none: 'Bu davrda yozuv yo‘q (o‘lchov shu yangilanishdan keyingi javoblardan boshlanadi).', what: 'Ko‘rsatkich',
      withheldSome: 'Ba’zi aniq qiymatlar olib tashlangan', unverified: 'Tekshiruvchi ishlamagan', unchecked: 'Tekshirilmay qolgan da’volar bor', truncated: 'Javob uzilgan', noSources: 'Manba topilmagan', lexDown: 'lex.uz javob bermagan', lexPartial: 'lex.uz qisman o‘qilgan',
      crossCheckWeak: 'Lex.uz bilan solishtirish bajarilmagan', quotesRemoved: 'Iqtibos olib tashlangan', lowConfidence: 'Dastlabki deb belgilangan (bot)', notDelivered: 'Javob yetkazilmagan', deg: 'Zaiflashgan so‘rovlar' },
    ru: { h: 'Качество ответов', lead: 'Где цепочка правовых ответов ослабевала — по записям запросов, без AI. Это не мера юридической правильности. Период — выбором «дней» ниже.', none: 'За период записей нет (измерение начинается с ответов после этого обновления).', what: 'Показатель',
      withheldSome: 'Часть точных значений убрана', unverified: 'Проверяющая модель не сработала', unchecked: 'Остались непроверенные утверждения', truncated: 'Ответ оборван', noSources: 'Источник не найден', lexDown: 'lex.uz не ответил', lexPartial: 'lex.uz прочитан частично',
      crossCheckWeak: 'Сверка с lex.uz не выполнена', quotesRemoved: 'Цитата убрана', lowConfidence: 'Помечен предварительным (бот)', notDelivered: 'Ответ не доставлен', deg: 'Ослабленные запросы' },
    en: { h: 'Answer quality', lead: 'Where the legal-answer chain degraded — from the request records, no AI. Not a measure of legal correctness. The period follows the "days" picker below.', none: 'No records in this period (measurement starts with answers after this update).', what: 'Signal',
      withheldSome: 'Some exact values withheld', unverified: 'Verifier did not run', unchecked: 'Claims left unchecked', truncated: 'Answer cut short', noSources: 'No source found', lexDown: 'lex.uz did not respond', lexPartial: 'lex.uz read in part',
      crossCheckWeak: 'Cross-check with lex.uz not done', quotesRemoved: 'A quote removed', lowConfidence: 'Marked preliminary (bot)', notDelivered: 'Answer not delivered', deg: 'Degraded requests' }
  };
  function QL(k) { return (QS[J.lang] || QS.uz)[k] || QS.uz[k] || k; }
  var GS = {
    uz: { h: 'Agent ishlari', lead: 'Agent ishlari qayerda tugaydi va qayerda to‘xtaydi — ish yozuvlaridan, AI’siz, matnsiz. Muvaffaqiyat = tayyor / (tayyor + xato + limit); bekor qilingan va javob kutayotganlari hisobga kirmaydi. Narx — ma’lum qismi.', none: 'Bu davrda agent ishi yo‘q.',
      c_wf: 'Ish turi · kanal', c_runs: 'Ishlar', c_ok: 'Muvaffaqiyat', c_ask: 'Savol bergan', c_stop: 'To‘xtash sababi', c_time: 'Vaqt (o‘rta / 90 %)', c_cost: 'Bir ishga narx', open: 'ochiq', at: 'qadam', unk: 'narxi noma’lum chaqiruvli ishlar', res: 'qayta olingan',
      wf: { claim_draft: 'Da’vo arizasi', tabular_review: 'Ko‘p hujjatni solishtirish', playbook_review: 'Firma qoidalari', planned: 'Agent topshirig‘i' },
      why: { error: 'xato', step_failed: 'qadam bajarilmadi', attempts: 'urinishlar tugadi', limit: 'limit', timeout: 'vaqt', cancelled: 'bekor qilingan', unknown_workflow: 'noma’lum tur' } },
    ru: { h: 'Работы агента', lead: 'Где работы агента завершаются и где останавливаются — по записям работ, без AI, без текста. Успех = готово / (готово + ошибка + лимит); отменённые и ждущие ответа не считаются. Стоимость — известная часть.', none: 'За период работ агента нет.',
      c_wf: 'Вид · канал', c_runs: 'Работы', c_ok: 'Успех', c_ask: 'Задал вопрос', c_stop: 'Причина остановки', c_time: 'Время (медиана / 90 %)', c_cost: 'Стоимость работы', open: 'открыто', at: 'шаг', unk: 'работ с вызовами неизвестной цены', res: 'подхвачено заново',
      wf: { claim_draft: 'Исковое заявление', tabular_review: 'Сравнение документов', playbook_review: 'Правила фирмы', planned: 'Задача агента' },
      why: { error: 'ошибка', step_failed: 'шаг не выполнен', attempts: 'попытки исчерпаны', limit: 'лимит', timeout: 'время', cancelled: 'отменено', unknown_workflow: 'неизвестный вид' } },
    en: { h: 'Agent runs', lead: 'Where agent runs end and where they stop — from the run records, no AI, no text. Success = done / (done + failed + limit); cancelled and waiting runs are not counted. Cost is the known part.', none: 'No agent runs in this period.',
      c_wf: 'Workflow · channel', c_runs: 'Runs', c_ok: 'Success', c_ask: 'Asked a question', c_stop: 'Why it stopped', c_time: 'Time (median / p90)', c_cost: 'Cost per run', open: 'open', at: 'step', unk: 'runs with calls of unknown cost', res: 'taken over',
      wf: { claim_draft: 'Statement of claim', tabular_review: 'Compare documents', playbook_review: 'Firm rules', planned: 'Agent task' },
      why: { error: 'error', step_failed: 'step failed', attempts: 'attempts spent', limit: 'limit', timeout: 'time', cancelled: 'cancelled', unknown_workflow: 'unknown workflow' } }
  };
  function GL(k) { return (GS[J.lang] || GS.uz)[k] || GS.uz[k] || k; }
  function aiDetail(id) {
    var m = J.modal({ html: '<h2>' + esc(t('adm.req')) + '</h2><p class="sub num">' + esc(id) + '</p><div class="ai-d">' + skel() + '</div>' });
    J.api('/api/admin/ai-usage/requests/' + encodeURIComponent(id)).then(function (r) {
      var box = $('.ai-d', m.body); if (!r.ok) { box.innerHTML = errBox(r); return; }
      var s = r.data.summary || {}, calls = r.data.calls || [];
      box.innerHTML = kv([[t('adm.calls'), n0(s.calls)], [t('adm.known'), usd(s.known_cost_usd)], [t('adm.unknown'), n0(s.unknown_cost_calls)], [t('adm.failed'), n0(s.failed_calls)]]) +
        (s.note ? '<p class="note">' + esc(s.note) + '</p>' : '') +
        table(['#', t('adm.stage'), t('adm.model'), t('adm.status'), t('adm.tokens'), 'ms', t('adm.cost')], calls.map(function (c) {
          return '<tr>' + td(c.seq) + td(c.stage) + td((c.model_returned || c.model_requested || '') + (c.fallback_from ? ' ← ' + c.fallback_from : '')) +
            td((c.status || '') + (c.error_code ? ' · ' + c.error_code : '') + (c.truncated ? ' · cut' : '') + (c.finish_reason ? ' · ' + c.finish_reason : '')) +
            td(n0(c.in_tokens) + ' / ' + n0(c.out_tokens) + (c.reasoning_tokens ? ' (r ' + n0(c.reasoning_tokens) + ')' : '')) + td(n0(c.latency_ms)) +
            td(c.cost_usd == null ? '— (' + (c.cost_source || 'unknown') + ')' : usd(c.cost_usd)) + '</tr>';
        }));
    });
  }

  /* ---------- Xarajat ---------- */
  var spendMonth = '';

  /* ---------- Qabul va tarif ---------- */
  var regTab = 'pending';
  function viewReg() {
    shell('qabul', function (body, again) {
      body.innerHTML = tabs([['pending', t('adm.pending')], ['approved', t('adm.approved')], ['rejected', t('adm.rejected')]], regTab) + '<div class="rg-l">' + skel() + '</div>' +
        '<div class="card" style="margin-top:28px"><h4>' + esc(t('adm.grant')) + '</h4><p class="muted" style="font-size:13.5px;margin-bottom:14px">' + esc(t('adm.grant.d')) + '</p>' +
        '<div class="field"><input class="inp g-q" placeholder="' + esc(t('adm.search.user')) + '"><div class="g-res" style="margin-top:6px"></div></div>' +
        '<div class="grid3"><div class="field"><label>' + esc(t('adm.plan')) + '</label><select class="inp g-plan"><option>silver</option><option>gold</option><option>platinum</option></select></div>' +
        '<div class="field"><label>' + esc(t('adm.payref')) + '</label><input class="inp g-ref" maxlength="120"></div>' +
        '<div class="field"><label>' + esc(t('adm.amount')) + '</label><input class="inp g-amt" inputmode="numeric"></div></div>' +
        '<button class="pill g-go" type="button" disabled>' + esc(t('adm.grant')) + '</button> <span class="muted g-who" style="font-size:13px;margin-left:8px"></span></div>';
      J.selects(body);
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { regTab = b.dataset.tab; again(); }; });
      J.api('/api/registration-requests?status=' + regTab).then(function (r) {
        var box = $('.rg-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = Array.isArray(r.data) ? r.data : [];
        box.innerHTML = table([t('adm.user'), t('adm.role'), 'Telegram', t('adm.status'), ''], list.map(function (q) {
          return '<tr><td>' + esc(((q.first_name || '') + ' ' + (q.last_name || '')).trim()) + '<div class="tag">' + esc([dt(q.created_at), q.specialization, q.experience_years != null ? q.experience_years + ' ' + t('adm.years') : '', q.license_number ? '№ ' + q.license_number : '', q.has_document_base64 || q.document_file_name ? t('adm.doc') + ' ✓' : '', q.ai_screening_status ? 'AI: ' + q.ai_screening_status : ''].filter(Boolean).join(' · ')) + '</div></td>' +
            td((q.type || '') + (q.level ? ' · ' + q.level : '')) + td(q.telegram_username ? '@' + String(q.telegram_username).replace(/^@/, '') : '') +
            td((q.status || '') + (q.reviewer_name ? ' · ' + q.reviewer_name : '') + (q.rejection_reason ? ' · ' + q.rejection_reason : '')) +
            '<td style="white-space:nowrap">' + (q.status === 'pending' ? '<button class="pill sm" data-ok="' + q.id + '">' + esc(t('adm.approve')) + '</button> <button class="pill ghost sm" data-no="' + q.id + '">' + esc(t('adm.reject')) + '</button>' : '') + '</td></tr>';
        }));
        $$('[data-ok]', box).forEach(function (b) { b.onclick = async function () {
          if (!(await J.confirm(t('adm.approve.q'), t('adm.approve')))) return;
          busy(b, true); var x = await J.api('/api/registration-requests/' + b.dataset.ok + '/approve', { method: 'POST' });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data)); }
          var c = x.data.credentials || {};
          J.toast(t('adm.done') + (c.username ? ': ' + c.username : '') + (x.data.telegramSent === false ? ' · Telegram ✕' : ''), 6000); again();
        }; });
        $$('[data-no]', box).forEach(function (b) { b.onclick = function () {
          var m = J.modal({ cls: 'sm', html: '<h2>' + esc(t('adm.reject')) + '</h2><div class="field" style="margin-top:14px"><label>' + esc(t('adm.reason')) + '</label><textarea class="inp rj"></textarea></div><button class="pill rj-go">' + esc(t('adm.reject')) + '</button>' });
          $('.rj-go', m.body).onclick = async function () {
            var reason = $('.rj', m.body).value.trim(); if (!reason) return;
            busy(this, true); var x = await J.api('/api/registration-requests/' + b.dataset.no + '/reject', { method: 'POST', body: { reason: reason } });
            if (!x.ok) { busy(this, false); return J.toast(J.errMsg(x.data)); }
            m.close(); J.toast(t('adm.done')); again();
          };
        }; });
      });
      // tarif berish
      var picked = null, qT;
      $('.g-q', body).oninput = function () {
        var q = this.value.trim(); clearTimeout(qT); var res = $('.g-res', body);
        if (q.length < 2) { res.innerHTML = ''; return; }
        qT = setTimeout(function () {
          J.api('/api/admin/tariff/users?q=' + encodeURIComponent(q)).then(function (r) {
            var us = r.ok ? (r.data.users || []) : [];
            res.innerHTML = us.length ? us.map(function (u) { return '<button type="button" class="chip" data-u="' + u.id + '" style="margin:0 6px 6px 0">' + esc((u.full_name || '') + ' @' + (u.username || '') + (u.tariff_plan ? ' · ' + u.tariff_plan : '')) + '</button>'; }).join('') : '<small class="muted">' + esc(t('adm.empty')) + '</small>';
            $$('[data-u]', res).forEach(function (c) { c.onclick = function () {
              picked = us.filter(function (u) { return String(u.id) === c.dataset.u; })[0];
              $$('[data-u]', res).forEach(function (x) { x.classList.toggle('on', x === c); });
              $('.g-who', body).textContent = picked ? (picked.full_name || '') + ' @' + picked.username : '';
              check();
            }; });
          });
        }, 300);
      };
      function check() { $('.g-go', body).disabled = !(picked && $('.g-ref', body).value.trim().length >= 4); }
      $('.g-ref', body).oninput = check;
      $('.g-go', body).onclick = async function () {
        var amt = $('.g-amt', body).value.replace(/\D/g, '');
        var payload = { adminId: picked.id, plan: $('.g-plan', body).value, paymentRef: $('.g-ref', body).value.trim(), provider: 'manual' };
        if (amt) payload.amountUzs = Number(amt);
        if (!(await J.confirm(t('adm.grant') + ': ' + (picked.full_name || picked.username) + ' · ' + payload.plan + ' · ' + payload.paymentRef + '?', t('adm.grant')))) return;
        busy(this, true); var x = await J.api('/api/admin/tariff/grant', { method: 'POST', body: payload }); busy(this, false);
        if (!x.ok) return J.toast(J.errMsg(x.data), 6000);
        J.toast(x.data.duplicate ? t('adm.grant.dup') : t('adm.grant.ok'), 5000);
        $('.g-ref', body).value = ''; check();
      };
    });
  }

  /* ---------- Sifat (javob xatolari) ---------- */
  var fbTab = 'new';
  function viewFb() {
    shell('sifat', function (body, again) {
      body.innerHTML = tabs([['new', t('adm.new')], ['reviewed', t('adm.reviewed')], ['dismissed', t('adm.dismissed')]], fbTab) + '<div class="fb-l">' + skel() + '</div>';
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { fbTab = b.dataset.tab; again(); }; });
      J.api('/api/admin/answer-feedback?status=' + fbTab).then(function (r) {
        var box = $('.fb-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.feedback || [];
        box.innerHTML = list.length ? '<div style="display:flex;flex-direction:column;gap:10px">' + list.map(function (f) {
          return '<div class="card"><div class="tag">' + esc(dt(f.created_at) + ' · ' + (f.submitter_name || '') + ' · ' + (f.error_type || '') + ' · ' + (f.source || '')) + '</div>' +
            (f.question ? '<p style="margin-top:8px"><b style="font-weight:500">' + esc(f.question) + '</b></p>' : '') +
            '<p style="margin-top:8px"><span class="muted">«</span>' + esc(f.selected_text || '') + '<span class="muted">»</span></p>' +
            (f.suggestion ? '<p class="muted" style="margin-top:6px;font-size:14px">→ ' + esc(f.suggestion) + '</p>' : '') +
            '<div class="btns">' + (fbTab !== 'reviewed' ? '<button class="pill sm" data-s="reviewed" data-id="' + f.id + '">' + esc(t('adm.mark.rev')) + '</button>' : '') +
            (fbTab !== 'dismissed' ? '<button class="pill ghost sm" data-s="dismissed" data-id="' + f.id + '">' + esc(t('adm.mark.dis')) + '</button>' : '') +
            (fbTab !== 'new' ? '<button class="pill ghost sm" data-s="new" data-id="' + f.id + '">' + esc(t('adm.new')) + '</button>' : '') + '</div></div>';
        }).join('') + '</div>' : empty();
        $$('[data-s]', box).forEach(function (b) { b.onclick = async function () {
          busy(b, true); var x = await J.api('/api/admin/answer-feedback/' + b.dataset.id + '/status', { method: 'POST', body: { status: b.dataset.s } });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data)); } again();
        }; });
      });
    });
  }

  /* ---------- Tavsiya etilgan manbalar ---------- */
  var srcTab = 'pending', TOPICS = ['mehnat', 'fuqarolik', 'oila', 'jinoyat', 'mamuriy', 'mamuriy_huquq', 'soliq', 'uy-joy', 'tadbirkorlik', 'talim', 'boshqa'];
  function viewSrc() {
    shell('manbalar', function (body, again) {
      body.innerHTML = tabs([['pending', t('adm.pending')], ['ingested', t('adm.ingested')], ['rejected', t('adm.rejected')]], srcTab) + '<div class="sr-job"></div><div class="sr-l">' + skel() + '</div>';
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { srcTab = b.dataset.tab; again(); }; });
      pollJob(body);
      J.api('/api/admin/suggested-sources?status=' + srcTab).then(function (r) {
        var box = $('.sr-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.suggestions || [], pend = srcTab === 'pending';
        box.innerHTML = (pend && list.length ? '<div class="filters"><button class="pill sm sr-batch" type="button" disabled>' + esc(t('adm.batch')) + '</button></div>' : '') +
          table([pend ? '' : '', t('adm.name'), t('adm.topic'), t('adm.times'), ''], list.map(function (s) {
            return '<tr>' + (pend ? '<td><input type="checkbox" class="sr-c" data-id="' + s.id + '"></td>' : '<td></td>') +
              '<td><a href="' + esc(s.lex_url || '#') + '" target="_blank" rel="noopener" style="text-decoration:underline;text-underline-offset:3px">' + esc(s.title || s.lex_url || '') + '</a>' +
              '<div class="tag" style="margin-top:4px">' + esc([s.legal_force, s.status_label, s.is_active === false ? '✕ active' : '', s.last_error].filter(Boolean).join(' · ')) + '</div>' +
              (s.sample_query ? '<div class="muted" style="font-size:12.5px;margin-top:4px">' + esc(s.sample_query) + '</div>' : '') + '</td>' +
              '<td>' + (pend ? '<select class="inp sr-t" data-id="' + s.id + '" style="min-width:140px">' + TOPICS.map(function (x) { return '<option' + (x === s.topic ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>' : esc(s.topic || '')) + '</td>' +
              td(n0(s.times_suggested)) + '<td style="white-space:nowrap">' + (pend ? '<button class="pill sm" data-in="' + s.id + '">' + esc(t('adm.ingest')) + '</button> <button class="pill ghost sm" data-rj="' + s.id + '">' + esc(t('adm.reject')) + '</button>' : '') + '</td></tr>';
          }));
        J.selects(box);
        var topicOf = function (id) { var s = $('.sr-t[data-id="' + id + '"]', box); return s ? s.value : ''; };
        $$('[data-in]', box).forEach(function (b) { b.onclick = async function () {
          busy(b, true); var x = await J.api('/api/admin/suggested-sources/' + b.dataset.in + '/ingest', { method: 'POST', body: { topic: topicOf(b.dataset.in) } });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data), 6000); }
          J.toast((x.data.doc_name || t('adm.done')) + ' · ' + (x.data.chunks || 0) + ' chunk' + (x.data.embed_warning ? ' · ' + x.data.embed_warning : ''), 6000); again();
        }; });
        $$('[data-rj]', box).forEach(function (b) { b.onclick = async function () {
          busy(b, true); var x = await J.api('/api/admin/suggested-sources/' + b.dataset.rj + '/reject', { method: 'POST' });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data)); } again();
        }; });
        var bb = $('.sr-batch', box);
        if (bb) {
          $$('.sr-c', box).forEach(function (c) { c.onchange = function () { var n = $$('.sr-c:checked', box).length; bb.disabled = !n || n > 10; }; });
          bb.onclick = async function () {
            var items = $$('.sr-c:checked', box).map(function (c) { return { id: Number(c.dataset.id), topic: topicOf(c.dataset.id) }; });
            busy(bb, true); var x = await J.api('/api/admin/suggested-sources/ingest-batch', { method: 'POST', body: { items: items } });
            if (!x.ok) { busy(bb, false); return J.toast(J.errMsg(x.data)); }
            pollJob(body, again);
          };
        }
      });
    });
  }
  var jobTimer;
  function pollJob(body, done) {
    clearTimeout(jobTimer);
    J.api('/api/admin/suggested-sources/ingest-batch').then(function (r) {
      var box = $('.sr-job', body); if (!box || !document.body.contains(box)) return;
      var j = r.ok && r.data.job; if (!j) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="card" style="margin-bottom:14px"><div class="tag">' + (j.running ? '<span class="spin"></span>' + esc(t('adm.batch.run')) : esc(t('adm.done'))) + ' · ' + n0(j.done) + ' / ' + n0(j.total) + '</div>' +
        '<div style="margin-top:8px;font-size:13.5px">' + (j.items || []).map(function (i) { return '<div>' + esc((i.status === 'done' ? '✓ ' : i.status === 'error' ? '✕ ' : '… ') + (i.title || i.id) + (i.chunks ? ' · ' + i.chunks + ' chunk' : '') + (i.error ? ' · ' + i.error : '') + (i.warning ? ' · ' + i.warning : '')) + '</div>'; }).join('') + '</div></div>';
      if (j.running) jobTimer = setTimeout(function () { pollJob(body, done); }, 3000); else if (done) done();
    });
  }

  /* ---------- Korpus qamrovi va top savollar ---------- */
  var covDays = 30;
  function viewCov() {
    shell('korpus', function (body) {
      body.innerHTML = '<div class="filters"><select class="inp cv-d">' + [7, 30, 90, 180].map(function (d) { return '<option value="' + d + '"' + (d === covDays ? ' selected' : '') + '>' + d + ' ' + esc(t('adm.days')) + '</option>'; }).join('') + '</select>' +
        '<a class="pill ghost sm cv-csv" href="#" download>' + esc(t('adm.csv')) + '</a></div><div class="cv-b">' + skel() + '</div><h3 style="font-size:18px;margin:26px 0 12px">' + esc(t('adm.topq')) + '</h3><div class="tq-b">' + skel() + '</div>';
      J.selects(body);
      $('.cv-d', body).onchange = function () { covDays = Number(this.value); load(); };
      function load() {
        $('.cv-csv', body).href = '/api/admin/top-questions?format=csv&days=' + covDays;
        var a = $('.cv-b', body); a.innerHTML = skel();
        J.api('/api/admin/coverage-gaps?days=' + covDays).then(function (r) {
          if (!r.ok) { a.innerHTML = errBox(r); return; }
          var d = r.data, tt = d.totals || {};
          a.innerHTML = kv([[t('adm.requests'), n0(tt.total_queries)], [t('adm.weak'), n0(tt.weak_queries)], [t('adm.weak') + ' (uniq)', n0(tt.distinct_weak)], [t('adm.days'), n0(d.days)]]) +
            '<div class="grid2"><div>' + table([t('adm.topic'), t('adm.requests'), t('adm.weak'), 'avg law'], (d.byTopic || []).map(function (x) { return '<tr>' + td(x.topic || '—') + td(n0(x.total)) + td(n0(x.weak)) + td(Number(x.avg_law_chunks || 0).toFixed(1)) + '</tr>'; })) + '</div>' +
            '<div>' + table([t('adm.req'), t('adm.times')], (d.topQueries || []).map(function (x) { return '<tr><td>' + esc(x.query) + '<div class="tag">' + esc((x.topic || '') + ' · ' + dt(x.last_seen)) + '</div></td>' + td(n0(x.times)) + '</tr>'; })) + '</div></div>';
        });
        var b = $('.tq-b', body); b.innerHTML = skel();
        J.api('/api/admin/top-questions?perTopic=15&days=' + covDays).then(function (r) {
          if (!r.ok) { b.innerHTML = errBox(r); return; }
          var d = r.data, srcErr = Object.keys(d.sources || {}).filter(function (k) { return d.sources[k].error; });
          b.innerHTML = (d.note ? '<p class="note" style="margin:0 0 14px">' + esc(d.note) + '</p>' : '') +
            (srcErr.length ? '<p class="note warn" style="margin:0 0 14px">' + esc(srcErr.map(function (k) { return k + ': ' + d.sources[k].error; }).join(' · ')) + '</p>' : '') +
            ((d.topics || []).map(function (tp) {
              return '<h4 style="font-size:15px;font-weight:500;margin:18px 0 8px">' + esc(tp.topic) + ' <span class="muted num" style="font-size:13px">' + n0(tp.questions) + '</span></h4>' +
                table([t('adm.req'), t('adm.times'), 'web / tg', t('adm.weak')], (tp.top || []).map(function (q) {
                  return '<tr><td>' + esc(q.example) + (q.inBank ? '<div class="tag">' + esc(t('adm.inbank')) + ' #' + q.inBank.id + '</div>' : '') + '</td>' + td(n0(q.count)) + td(n0((q.channels || {}).web) + ' / ' + n0((q.channels || {}).telegram)) + td(q.weakShare == null ? '—' : Math.round(q.weakShare * 100) + '%') + '</tr>';
                }));
            }).join('') || empty()) +
            ((d.missingActs || []).length ? '<h4 style="font-size:15px;font-weight:500;margin:22px 0 8px">' + esc(t('adm.missing')) + '</h4>' + table([t('adm.name'), t('adm.topic'), t('adm.times')], d.missingActs.map(function (m) {
              return '<tr><td><a href="' + esc(m.url || '#') + '" target="_blank" rel="noopener" style="text-decoration:underline;text-underline-offset:3px">' + esc(m.title || m.url) + '</a></td>' + td(m.topic) + td(n0(m.timesSuggested)) + '</tr>';
            })) : '');
        });
      }
      load();
    });
  }

  /* ---------- Audit ---------- */
  function viewAudit() {
    shell('audit', function (body) {
      J.api('/api/admin/audit-log?limit=500').then(function (r) {
        if (!r.ok) { body.innerHTML = errBox(r); return; }
        var list = r.data.entries || [];
        body.innerHTML = '<div class="filters"><div class="search" style="flex:1;min-width:220px">' + J.icon('search') + '<input class="inp au-q" placeholder="' + esc(t('adm.filter')) + '"></div></div><div class="au-l"></div>';
        function draw(q) {
          q = (q || '').toLowerCase();
          var rows = list.filter(function (e) { return !q || [e.action, e.resource, e.full_name, e.ip, e.resource_id].join(' ').toLowerCase().indexOf(q) > -1; }).slice(0, 300);
          $('.au-l', body).innerHTML = table([t('adm.time'), t('adm.who'), t('adm.action'), t('adm.resource'), 'IP'], rows.map(function (e) {
            return '<tr>' + td(dt(e.created_at)) + td((e.full_name || '') + (e.role ? ' · ' + e.role : '')) + td(e.action) + td((e.resource || '') + (e.resource_id ? ' #' + e.resource_id : '')) + td(e.ip || '') + '</tr>';
          }));
        }
        $('.au-q', body).oninput = function () { draw(this.value); };
        draw('');
      });
    });
  }

  /* ---------- Landing ---------- */
  function viewLanding() {
    shell('landing', function (body) {
      J.api('/api/landing-config', { allow401: true }).then(function (r) {
        var cur = r.ok ? String(r.data.bg) : '0';
        body.innerHTML = '<div class="card"><h4>' + esc(t('adm.bg')) + '</h4><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">' +
          ['1', '2', '3', '5', '0'].map(function (k) { return '<button type="button" class="chip' + (k === cur ? ' on' : '') + '" data-bg="' + k + '">' + esc(t('adm.bg.' + k)) + '</button>'; }).join('') +
          '</div><div class="btns"><a class="pill ghost sm" href="/" target="_blank" rel="noopener">juristai.uz ↗</a></div></div>';
        $$('[data-bg]', body).forEach(function (b) { b.onclick = async function () {
          var x = await J.api('/api/admin/landing-config', { method: 'PUT', body: { bg: b.dataset.bg } });
          if (!x.ok) return J.toast(J.errMsg(x.data));
          $$('[data-bg]', body).forEach(function (c) { c.classList.toggle('on', c === b); }); J.toast(t('adm.saved'));
        }; });
      });
    });
  }

  /* ---------- Chegirmalar ---------- */
  var offTab = 'active';
  function viewOffers() {
    shell('chegirmalar', function (body, again) {
      body.innerHTML = '<div class="filters"><button class="pill sm of-new" type="button">' + esc(t('adm.offer.new')) + '</button></div>' +
        tabs([['active', t('adm.active')], ['draft', t('adm.draft')], ['redeemed', t('adm.redeemed')], ['expired', t('adm.expired')], ['revoked', t('adm.revoked')]], offTab) + '<div class="of-l">' + skel() + '</div>';
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { offTab = b.dataset.tab; again(); }; });
      $('.of-new', body).onclick = function () { newOffer(again); };
      J.api('/api/admin/tariff/offers?status=' + offTab).then(function (r) {
        var box = $('.of-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.offers || [];
        box.innerHTML = table([t('adm.user'), t('adm.plan'), t('adm.final'), t('adm.reason'), t('adm.time'), ''], list.map(function (o) {
          return '<tr>' + td((o.full_name || '') + ' @' + (o.username || '')) + td(o.plan) + td(uzs(o.final_price_uzs) + ' (−' + uzs(o.discount_uzs) + ')') + td(o.reason || '') + td(o.expires_at ? '→ ' + dt(o.expires_at) : '') +
            '<td style="white-space:nowrap">' + (o.status === 'active' || o.status === 'draft' ? '<button class="pill sm" data-act="' + o.id + '">' + esc(t('adm.activate')) + '</button> <button class="pill ghost sm" data-rv="' + o.id + '">' + esc(t('adm.revoke')) + '</button>' : esc(o.payment_ref || '')) + '</td></tr>';
        }));
        $$('[data-rv]', box).forEach(function (b) { b.onclick = async function () {
          if (!(await J.confirm(t('adm.revoke') + '?', t('adm.revoke')))) return;
          var x = await J.api('/api/admin/tariff/offers/' + b.dataset.rv + '/revoke', { method: 'POST', body: { reason: 'master' } });
          if (!x.ok) return J.toast(J.errMsg(x.data)); again();
        }; });
        $$('[data-act]', box).forEach(function (b) { b.onclick = function () {
          var o = list.filter(function (x) { return String(x.id) === b.dataset.act; })[0];
          var m = J.modal({ cls: 'sm', html: '<h2>' + esc(t('adm.activate')) + '</h2><p class="sub">' + esc((o.full_name || o.username) + ' · ' + o.plan + ' · ' + uzs(o.final_price_uzs)) + '</p><div class="field" style="margin-top:14px"><label>' + esc(t('adm.payref')) + '</label><input class="inp a-ref" maxlength="120"></div><button class="pill a-go">' + esc(t('adm.activate')) + '</button>' });
          $('.a-go', m.body).onclick = async function () {
            var ref = $('.a-ref', m.body).value.trim(); if (ref.length < 4) return;
            busy(this, true);
            var x = await J.api('/api/admin/tariff/grant', { method: 'POST', body: { adminId: o.user_id, plan: o.plan, paymentRef: ref, offerId: o.id, provider: 'manual' } });
            if (!x.ok) { busy(this, false); return J.toast(J.errMsg(x.data), 6000); }
            m.close(); J.toast(x.data.duplicate ? t('adm.grant.dup') : t('adm.grant.ok')); again();
          };
        }; });
      });
    });
  }
  function newOffer(done) {
    var m = J.modal({ cls: 'sm', html: '<h2>' + esc(t('adm.offer.new')) + '</h2><div class="field" style="margin-top:14px"><input class="inp o-q" placeholder="' + esc(t('adm.search.user')) + '"><div class="o-res" style="margin-top:6px"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t('adm.plan')) + '</label><select class="inp o-plan"><option>silver</option><option>gold</option><option>platinum</option></select></div><div class="field"><label>' + esc(t('adm.discount')) + '</label><input class="inp o-pct" inputmode="decimal" value="10"></div></div>' +
      '<div class="grid2"><div class="field"><label>' + esc(t('adm.validdays')) + '</label><input class="inp o-days" inputmode="numeric" value="7"></div><div class="field"><label>' + esc(t('adm.reason')) + '</label><input class="inp o-reason"></div></div>' +
      '<div class="o-quote"></div><div class="btns" style="display:flex;gap:8px;margin-top:10px"><button class="pill ghost o-qt" disabled>' + esc(t('adm.quote')) + '</button><button class="pill o-go" disabled>' + esc(t('adm.create')) + '</button></div>' });
    J.selects(m.body);
    var picked = null, qT;
    $('.o-q', m.body).oninput = function () {
      var q = this.value.trim(), res = $('.o-res', m.body); clearTimeout(qT); if (q.length < 2) { res.innerHTML = ''; return; }
      qT = setTimeout(function () { J.api('/api/admin/tariff/users?q=' + encodeURIComponent(q)).then(function (r) {
        var us = r.ok ? (r.data.users || []) : [];
        res.innerHTML = us.map(function (u) { return '<button type="button" class="chip" data-u="' + u.id + '" style="margin:0 6px 6px 0">' + esc((u.full_name || '') + ' @' + u.username) + '</button>'; }).join('') || '<small class="muted">' + esc(t('adm.empty')) + '</small>';
        $$('[data-u]', res).forEach(function (c) { c.onclick = function () { picked = Number(c.dataset.u); $$('[data-u]', res).forEach(function (x) { x.classList.toggle('on', x === c); }); $('.o-qt', m.body).disabled = false; }; });
      }); }, 300);
    };
    function body() { return { userId: picked, plan: $('.o-plan', m.body).value, discountPercent: Number(String($('.o-pct', m.body).value).replace(',', '.')) }; }
    $('.o-qt', m.body).onclick = async function () {
      var x = await J.api('/api/admin/tariff/offers/quote', { method: 'POST', body: body() }); var q = x.data || {};
      $('.o-quote', m.body).innerHTML = '<div class="note' + (q.ok ? '' : ' warn') + '">' + esc(q.message || '') + (q.finalPriceUzs != null ? '<br>' + esc(t('adm.final')) + ': <b class="num">' + esc(uzs(q.finalPriceUzs)) + '</b> · ' + esc(t('adm.minprice')) + ': ' + esc(uzs(q.minPriceUzs)) : '') + '</div>';
      $('.o-go', m.body).disabled = !q.ok;
    };
    $('.o-go', m.body).onclick = async function () {
      var b = body(); b.reason = $('.o-reason', m.body).value.trim(); b.validDays = Number($('.o-days', m.body).value) || 7;
      if (b.reason.length < 3) return J.toast(t('adm.reason') + '?');
      busy(this, true); var x = await J.api('/api/admin/tariff/offers', { method: 'POST', body: b });
      if (!x.ok) { busy(this, false); return J.toast(J.errMsg(x.data), 6000); }
      m.close(); J.toast(t('adm.done')); done();
    };
  }

  /* ---------- Telegram agent ---------- */
  var tgMode = '';
  function viewTg() {
    shell('telegram', function (body, again) {
      body.innerHTML = tabs([['', t('adm.all')], ['automatic', t('adm.auto')], ['human', t('adm.human')]], tgMode) + '<div class="tg-l">' + skel() + '</div><h3 style="font-size:18px;margin:26px 0 12px">' + esc(t('adm.hermes')) + '</h3><div class="hm-b">' + skel() + '</div>';
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { tgMode = b.dataset.tab; again(); }; });
      J.api('/api/admin/telegram-conversations?limit=100' + (tgMode ? '&mode=' + tgMode : '')).then(function (r) {
        var box = $('.tg-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        box.innerHTML = table([t('adm.user'), t('adm.mode'), t('adm.status'), t('adm.time'), ''], list.map(function (c) {
          return '<tr>' + td((c.name || c.first_name || '') + (c.username ? ' @' + c.username : '') + ' · ' + c.chat_id) + td(c.mode === 'human' ? t('adm.human') : t('adm.auto')) +
            td([c.state, c.last_intent, c.language, c.open_requests ? c.open_requests + ' open' : ''].filter(Boolean).join(' · ')) + td(dt(c.updated_at)) +
            '<td><button class="pill ghost sm" data-chat="' + esc(c.chat_id) + '" data-to="' + (c.mode === 'human' ? 'automatic' : 'human') + '">' + esc(c.mode === 'human' ? t('adm.auto') : t('adm.human')) + '</button></td></tr>';
        }));
        $$('[data-chat]', box).forEach(function (b) { b.onclick = async function () {
          busy(b, true); var x = await J.api('/api/admin/telegram-conversations/' + encodeURIComponent(b.dataset.chat), { method: 'PATCH', body: { mode: b.dataset.to } });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data)); } again();
        }; });
      });
      J.api('/api/admin/hermes-shadow?days=7&limit=25').then(function (r) {
        var box = $('.hm-b', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var d = r.data, s = d.stats || {};
        box.innerHTML = '<p class="tag" style="margin-bottom:10px">' + esc([d.status, d.model, d.sampleRate != null ? 'sample ' + d.sampleRate : ''].filter(Boolean).join(' · ')) + '</p>' +
          kv([[t('adm.total'), n0(s.total)], [t('adm.agree'), s.agreement_rate == null ? '—' : Math.round(Number(s.agreement_rate)) + '%'], [t('adm.failed'), n0(s.failed)], [t('adm.cost'), usd(s.estimated_cost_usd)]]) +
          table([t('adm.time'), t('adm.req'), 'Prod', 'Hermes', t('adm.agree')], (d.items || []).map(function (i) {
            return '<tr>' + td(dt(i.created_at)) + td(i.message_preview) + td((i.production_action || '') + ' · ' + (i.production_intent || '')) + td((i.hermes_action || '') + ' · ' + (i.hermes_intent || '') + (i.error ? ' · ' + i.error : '')) + td(i.agreement ? '✓' : '✕') + '</tr>';
          }));
      });
    });
  }

  /* ---------- Advokatlar ---------- */
  function viewAtt() {
    shell('advokatlar', function (body, again) {
      J.api('/api/admin/attorneys').then(function (r) {
        if (!r.ok) { body.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        body.innerHTML = table([t('adm.name'), t('adm.license'), t('adm.published'), '', ''], list.map(function (a) {
          return '<tr><td>' + esc(a.full_name || '') + '<div class="tag">' + esc([a.organization_name, a.region, (a.practice_areas || []).map(function (p) { return p.name_uz; }).join(', ')].filter(Boolean).join(' · ')) + '</div></td>' +
            td((a.license_status || '') + (a.license_number ? ' · ' + a.license_number : '')) + td(a.is_published ? t('adm.yes') : t('adm.no')) + td('') +
            '<td><button class="pill ghost sm" data-ed="' + a.id + '">' + esc(t('adm.edit')) + '</button></td></tr>';
        }));
        $$('[data-ed]', body).forEach(function (b) { b.onclick = function () {
          var a = list.filter(function (x) { return String(x.id) === b.dataset.ed; })[0];
          var m = J.modal({ cls: 'sm', html: '<h2>' + esc(a.full_name || '') + '</h2>' +
            '<div class="field" style="margin-top:14px"><label>' + esc(t('adm.license')) + '</label><select class="inp e-ls">' + ['pending', 'active', 'suspended', 'expired', 'rejected'].map(function (s) { return '<option' + (s === a.license_status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
            '<div class="field"><label>№</label><input class="inp e-ln" value="' + esc(a.license_number || '') + '"></div>' +
            '<div class="field"><label>Verification source</label><input class="inp e-vs" value="' + esc(a.verification_source || '') + '"></div>' +
            '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px"><input type="checkbox" class="e-pub"' + (a.is_published ? ' checked' : '') + '> ' + esc(t('adm.published')) + '</label>' +
            '<button class="pill e-go">' + esc(t('adm.save')) + '</button>' });
          J.selects(m.body);
          $('.e-go', m.body).onclick = async function () {
            var payload = {
              full_name: a.full_name, license_number: $('.e-ln', m.body).value.trim() || null, license_status: $('.e-ls', m.body).value,
              verification_source: $('.e-vs', m.body).value.trim() || null, organization_name: a.organization_name, bio: a.bio, region: a.region, district: a.district,
              languages: a.languages || [], consultation_formats: a.consultation_formats || [], is_accepting_requests: a.is_accepting_requests,
              is_published: $('.e-pub', m.body).checked, practice_area_ids: (a.practice_areas || []).map(function (p) { return p.id; })
            };
            busy(this, true); var x = await J.api('/api/admin/attorneys/' + a.id, { method: 'PATCH', body: payload });
            if (!x.ok) { busy(this, false); return J.toast(J.errMsg(x.data), 6000); }
            m.close(); J.toast(t('adm.saved')); again();
          };
        }; });
      });
    });
  }

  /* ---------- Pullik xizmatlar ---------- */
  var ORDER_ST = ['pending_lawyer_review', 'approved_awaiting_payment', 'rejected', 'paid', 'in_progress', 'ready', 'delivered', 'cancelled'];
  function viewSvc() {
    shell('xizmatlar', function (body, again) {
      body.innerHTML = '<h3 style="font-size:18px;margin:0 0 12px">' + esc(t('adm.orders')) + '</h3><div class="so-l">' + skel() + '</div><h3 style="font-size:18px;margin:26px 0 12px">' + esc(t('adm.catalog')) + '</h3><div class="sc-l">' + skel() + '</div>';
      J.api('/api/admin/service-orders?limit=100').then(function (r) {
        var box = $('.so-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        box.innerHTML = table([t('adm.time'), t('adm.name'), t('adm.user'), t('adm.price'), t('adm.status')], list.map(function (o) {
          return '<tr>' + td(dt(o.created_at)) + td(o.service_name || '') + td((o.first_name || '') + (o.username ? ' @' + o.username : '')) +
            '<td><input class="inp so-p" data-id="' + o.id + '" inputmode="numeric" style="width:120px;height:34px" value="' + esc(o.quoted_price_minor != null ? o.quoted_price_minor : '') + '">' +
            (o.quoted_price_minor == null ? '' : '<div class="muted" style="font-size:12px;margin-top:4px;white-space:nowrap">' + (o.platform_fee_minor != null
              ? esc(t('adm.fee')) + ': ' + esc(o.platform_fee_minor) + ' (' + esc(Number(o.platform_fee_pct)) + '%) · ' + esc(t('adm.payout')) + ': ' + esc(o.lawyer_payout_minor)
              : esc(t('adm.fee.none'))) + '</div>') + '</td>' +
            '<td><select class="inp so-s" data-id="' + o.id + '" style="min-width:200px">' + ORDER_ST.map(function (s) { return '<option' + (s === o.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td></tr>';
        }));
        J.selects(box);
        // status or price: either change is saved (the lawyer field is kept by the server when not sent)
        function saveOrder(id) {
          var p = $('.so-p[data-id="' + id + '"]', box).value.replace(/\D/g, ''), st = $('.so-s[data-id="' + id + '"]', box).value;
          var payload = { status: st }; if (p) payload.quoted_price_minor = Number(p);
          return J.api('/api/admin/service-orders/' + id, { method: 'PATCH', body: payload }).then(function (x) {
            if (!x.ok) { J.toast(J.errMsg(x.data), 6000); again(); return; } J.toast(t('adm.saved')); again();
          });
        }
        $$('.so-s', box).forEach(function (s) { s.onchange = function () { saveOrder(s.dataset.id); }; });
        $$('.so-p', box).forEach(function (i) { i.onchange = function () { saveOrder(i.dataset.id); }; });
      });
      J.api('/api/admin/service-catalog').then(function (r) {
        var box = $('.sc-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        box.innerHTML = table([t('adm.name'), t('adm.price'), t('adm.active'), ''], list.map(function (c) {
          return '<tr><td><input class="inp sc-n" data-id="' + c.id + '" value="' + esc(c.name_uz || '') + '"></td>' +
            '<td><input class="inp sc-p" data-id="' + c.id + '" inputmode="numeric" style="width:140px" value="' + esc(c.price_minor != null ? c.price_minor : '') + '"></td>' +
            '<td><input type="checkbox" class="sc-a" data-id="' + c.id + '"' + (c.is_active ? ' checked' : '') + '></td>' +
            '<td><button class="pill ghost sm" data-sv="' + c.id + '">' + esc(t('adm.save')) + '</button></td></tr>';
        }));
        $$('[data-sv]', box).forEach(function (b) { b.onclick = async function () {
          var id = b.dataset.sv, c = list.filter(function (x) { return String(x.id) === id; })[0];
          var p = $('.sc-p[data-id="' + id + '"]', box).value.replace(/\D/g, '');
          var x = await J.api('/api/admin/service-catalog/' + id, { method: 'PUT', body: { name_uz: $('.sc-n[data-id="' + id + '"]', box).value.trim(), description_uz: c.description_uz, price_minor: p ? Number(p) : null, is_active: $('.sc-a[data-id="' + id + '"]', box).checked } });
          if (!x.ok) return J.toast(J.errMsg(x.data), 6000); J.toast(t('adm.saved'));
        }; });
      });
    });
  }

  /* ---------- CustDev pilot: agentlar, offer link, pilot so'rovlari (src/sales/) ---------- */
  function viewPilot() {
    shell('pilot', function (body, again) {
      body.innerHTML = '<p class="muted" style="font-size:13px;margin-bottom:14px">' + esc(t('adm.pl.note')) + '</p><div class="pl-ws"></div><h3 style="font-size:16px;margin:0 0 10px">' + esc(t('adm.pl.req')) + '</h3><div class="pl-q">' + skel() + '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin:22px 0 10px"><h3 style="font-size:16px;margin:0">' + esc(t('adm.pl.agents')) + '</h3>' +
        '<button class="pill sm" type="button" data-add>' + esc(t('adm.pl.add')) + '</button></div><div class="pl-new"></div><div class="pl-a">' + skel() + '</div><div class="pl-inv"></div><div class="pl-fb"></div>';
      // agent invite links (src/sales/invites.js): a one-use, 7-day t.me link; the link itself is shown only once
      $('[data-add]', body).onclick = async function () {
        var b = this, note = G.prompt(t('adm.pl.addQ'), '');
        if (note === null) return;
        busy(b, true); var x = await J.api('/api/admin/sales/invites', { method: 'POST', body: { note: note } }); busy(b, false);
        if (!x.ok) return J.toast(J.errMsg(x.data), 6000);
        var link = x.data.link;
        $('.pl-new', body).innerHTML = '<div class="card" style="margin-bottom:12px"><p style="font-size:13.5px;margin:0 0 8px">' + esc(t('adm.pl.invMade')) + '</p><code data-noalpha style="word-break:break-all;font-size:13px">' + esc(link) + '</code></div>';
        try { await navigator.clipboard.writeText(link); J.toast(t('adm.pl.copied')); } catch (_) { /* the link is on the page */ }
        loadInvites();
      };
      function loadInvites() {
        J.api('/api/admin/sales/invites').then(function (r) {
          var box = $('.pl-inv', body); if (!r.ok) { box.innerHTML = ''; return; }
          var list = r.data.invites || [];
          if (!list.length) { box.innerHTML = ''; return; }
          box.innerHTML = '<h3 style="font-size:15px;margin:18px 0 8px">' + esc(t('adm.pl.inv')) + '</h3>' + table([t('adm.time'), t('adm.pl.for'), t('adm.pl.until'), t('adm.pl.status'), ''], list.map(function (i) {
            var st = t('adm.pl.st.' + i.status) + (i.status === 'used' && i.used_by ? ' — ' + (i.used_by_name || '') + ' @' + (i.used_by_username || '') : '');
            return '<tr>' + td(dt(i.created_at)) + td(i.note || '—') + td(dt(i.expires_at)) + td(st) +
              '<td>' + (i.status === 'open' ? '<button class="pill ghost sm" data-ic="' + i.id + '" type="button">' + esc(t('adm.pl.invCancel')) + '</button>' : '') + '</td></tr>';
          }));
          $$('[data-ic]', box).forEach(function (b) { b.onclick = async function () { var x = await J.api('/api/admin/sales/invites/' + b.dataset.ic + '/revoke', { method: 'POST', body: {} }); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); loadInvites(); }; });
        });
      }
      loadInvites();
      // stage 3: the pilot's internal Workspace (migration 025/027) - opened once by a master; agents join it with their code
      J.api('/api/admin/sales/workspace').then(function (r) {
        var box = $('.pl-ws', body); if (!r.ok) return;
        box.innerHTML = r.data.workspace
          ? '<p style="font-size:13.5px;margin:0 0 16px">Pilot Workspace ochiq: har bir pilot mijozga vazifa, mijoz fikrlari uning kichik vazifalari. <a href="#/jamoa">Workspace’ni ochish →</a></p>'
          : '<div class="card" style="margin-bottom:16px"><p style="font-size:13.5px;margin:0 0 10px">Pilot uchun ichki (xodimlar) Workspace hali ochilmagan. Ochilganda kodli agentlar a’zo bo‘ladi, har bir pilot mijozga vazifa ochiladi. Mijoz a’zo bo‘lmaydi.</p><button class="pill sm" type="button" data-ws>Pilot Workspace ochish</button></div>';
        var b = $('[data-ws]', box);
        if (b) b.onclick = async function () { busy(b, true); var x = await J.api('/api/admin/sales/workspace', { method: 'POST', body: { name: 'CustDev pilot' } }); busy(b, false); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); again(); };
      });
      if (J.pilotFeedback) J.pilotFeedback($('.pl-fb', body));
      J.api('/api/admin/sales/pilot-requests?status=pending').then(function (r) {
        var box = $('.pl-q', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        // what the client does (migration 026): a pending professional one waits only because a cap was reached
        var TY = { lawyer: 'Yurist / advokat', accountant: 'Buxgalter', hr: 'HR / kadrlar', business: 'Tadbirkor', user: 'Boshqa' };
        box.innerHTML = table([t('adm.time'), t('adm.pl.client'), t('adm.pl.agent'), t('adm.pl.via'), 'Kim', ''], (r.data.requests || []).map(function (q) {
          return '<tr>' + td(dt(q.created_at)) + td((q.full_name || '') + ' @' + (q.username || '') + ' · #' + q.admin_id) + td((q.agent_name || '') + ' · #' + q.agent_id) + td(q.referral_channel || '') + td(TY[q.client_type] || '—') +
            '<td style="white-space:nowrap"><button class="pill sm" data-ok="' + q.id + '" type="button">' + esc(t('adm.pl.approve')) + '</button> <button class="pill ghost sm" data-no="' + q.id + '" type="button">' + esc(t('adm.pl.decline')) + '</button></td></tr>';
        }));
        $$('[data-ok]', box).forEach(function (b) { b.onclick = async function () { busy(b, true); var x = await J.api('/api/admin/sales/pilot-requests/' + b.dataset.ok + '/approve', { method: 'POST', body: {} }); busy(b, false); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); J.toast(t('adm.pl.approved'), 6000); again(); }; });
        $$('[data-no]', box).forEach(function (b) { b.onclick = async function () { if (!(await J.confirm(t('adm.pl.decline') + '?', t('adm.pl.decline')))) return; var x = await J.api('/api/admin/sales/pilot-requests/' + b.dataset.no + '/decline', { method: 'POST', body: {} }); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); again(); }; });
      });
      J.api('/api/admin/sales/agents').then(function (r) {
        var box = $('.pl-a', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.agents || [];
        if (!list.length) { box.innerHTML = '<p class="muted" style="font-size:13.5px;margin:0">' + esc(t('adm.pl.none')) + '</p>'; return; }
        box.innerHTML = table([t('adm.pl.agent'), t('adm.pl.code'), t('adm.pl.reg'), t('adm.pl.piloted'), t('adm.pl.paid'), t('adm.pl.demo'), t('adm.pl.demoUnits'), ''], list.map(function (a) {
          return '<tr>' + td((a.full_name || '') + ' @' + (a.username || '') + ' · ' + a.role) + td(a.sales_agent_code ? '<code>' + esc(a.sales_agent_code) + '</code> <button class="pill ghost sm" data-cp="' + esc(a.sales_agent_code) + '" type="button">' + esc(t('adm.pl.links')) + '</button>' : '—', true) +
            td(n0(a.registered)) + td(n0(a.piloted)) + td(n0(a.paid)) + td(a.demo_id ? '#' + a.demo_id : '—') + td(n0(a.demo_units)) +
            '<td><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;min-width:150px"><button class="pill ghost sm" data-code="' + a.id + '" type="button">' + esc(t('adm.pl.renew')) + '</button>' +
            ' <button class="pill ghost sm" data-rv="' + a.id + '" type="button">' + esc(t('adm.pl.revoke')) + '</button>' +
            ' <button class="pill ghost sm" data-demo="' + a.id + '" type="button">' + esc(t('adm.pl.demoLink')) + '</button></div></td></tr>';
        }));
        $$('[data-cp]', box).forEach(function (b) { b.onclick = function () {
          var c = b.dataset.cp, txt = location.origin + '/?ref=' + c + '\nhttps://t.me/' + (J.bots && J.bots.legal || 'yuristga_savolbot') + '?start=ref_' + c;
          navigator.clipboard.writeText(txt).then(function () { J.toast(t('adm.pl.copied')); });
        }; });
        $$('[data-code]', box).forEach(function (b) { b.onclick = async function () { if (!(await J.confirm(t('adm.pl.renew') + '? Eski havolalar ishlamay qoladi.', t('adm.pl.renew')))) return; busy(b, true); var x = await J.api('/api/admin/sales/agents/' + b.dataset.code + '/code', { method: 'POST', body: {} }); busy(b, false); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); again(); }; });
        $$('[data-rv]', box).forEach(function (b) { b.onclick = async function () { if (!(await J.confirm(t('adm.pl.revoke') + '?', t('adm.pl.revoke')))) return; var x = await J.api('/api/admin/sales/agents/' + b.dataset.rv + '/code/revoke', { method: 'POST', body: {} }); if (!x.ok) return J.toast(J.errMsg(x.data), 6000); again(); }; });
        $$('[data-demo]', box).forEach(function (b) { b.onclick = async function () {
          var v = G.prompt(t('adm.pl.demoQ')); if (!v) return;
          var x = await J.api('/api/admin/sales/agents/' + b.dataset.demo + '/demo', { method: 'POST', body: { userId: Number(String(v).replace(/\D/g, '')) } });
          if (!x.ok) return J.toast(J.errMsg(x.data), 6000); J.toast(t('adm.pl.approved'), 6000); again();
        }; });
      });
    });
  }

  /* ---------- Bir martalik xaridlar (service_credits) ---------- */
  var PRODUCT_T = { chat5: 'adm.p.chat5', draft: 'adm.p.draft', analysis: 'adm.p.analysis', opinion: 'adm.p.opinion' };
  var buyDays = 30;
  // the bot's free daily question (B1): this month against its caps - counts and dollars, never a question
  var FS = {
    uz: { h: 'Botda kunlik bepul savol', off: 'O‘chirilgan (FREE_DAILY=off).', nocheck: 'Kanal a’zoligini tekshiruvchi ulanmagan: bepul savol berilmaydi.',
      answers: 'Bu oy javoblar', users: 'Foydalanuvchilar', today: 'Bugun', spend: 'AI xarajati', cap: 'Umumiy chegara', atcap: 'Chegaraga yetganlar',
      note: 'Xarajat: daftardagi ma’lum narx + narxi noma’lum chaqiruvlar taxminiy stavkada ({u} / chaqiruv; {n} ta). Kuniga {d} ta, bir kishiga oyiga {p} gacha.',
      reached: 'Umumiy chegaraga yetildi: yangi oy boshigacha bepul savol berilmaydi.', nocap: 'yo‘q' },
    ru: { h: 'Бесплатный вопрос в боте', off: 'Выключено (FREE_DAILY=off).', nocheck: 'Проверка подписки на канал не подключена: бесплатный вопрос не выдаётся.',
      answers: 'Ответов за месяц', users: 'Пользователей', today: 'Сегодня', spend: 'Расход на ИИ', cap: 'Общий лимит', atcap: 'Достигли лимита',
      note: 'Расход: известная цена из журнала + вызовы с неизвестной ценой по условной ставке ({u} за вызов; {n}). {d} в день, до {p} на человека в месяц.',
      reached: 'Общий лимит достигнут: до начала месяца бесплатные вопросы не выдаются.', nocap: 'нет' },
    en: { h: 'Free daily question in the bot', off: 'Switched off (FREE_DAILY=off).', nocheck: 'No channel membership check is registered: nothing free is given.',
      answers: 'Answers this month', users: 'People', today: 'Today', spend: 'AI spend', cap: 'Total cap', atcap: 'People at their cap',
      note: 'Spend: the ledger’s known cost + calls of unknown cost at an assumed rate ({u} a call; {n}). {d} a day, up to {p} a person a month.',
      reached: 'The total cap is reached: no free question until the month starts.', nocap: 'none' }
  };
  function FL(k) { return (FS[J.lang] || FS.uz)[k] || FS.uz[k] || k; }
  function freeDailyBlock(box) {
    J.api('/api/admin/free-daily').then(function (r) {
      if (!r.ok) { box.innerHTML = ''; return; }
      var d = r.data, m = d.month || {}, l = d.limits || {};
      var state = !d.on ? FL('off') : !d.membershipCheck ? FL('nocheck') : m.totalCapReached ? FL('reached') : '';
      box.innerHTML = '<h3 style="font-size:16px;margin:0 0 10px">' + esc(FL('h')) + (d.channel ? ' <span class="muted" style="font-weight:400">· ' + esc(d.channel) + '</span>' : '') + '</h3>' +
        (state ? '<p class="muted" style="margin:0 0 10px">' + esc(state) + '</p>' : '') +
        kv([[FL('answers'), n0(m.answers)], [FL('users'), n0(m.users)], [FL('today'), n0((d.today || {}).answers)],
          [FL('spend'), usd(m.usd)], [FL('cap'), l.totalUsd == null ? esc(FL('nocap')) : usd(l.totalUsd)], [FL('atcap'), n0(m.usersAtCap)]]) +
        '<p class="muted" style="font-size:12.5px;margin:8px 0 22px">' + esc(FL('note').replace('{u}', usd(l.unknownCallUsd)).replace('{n}', n0(m.unknownCalls)).replace('{d}', String(l.perDay)).replace('{p}', usd(l.userUsd))) + '</p>';
    });
  }
  function viewBuy() {
    shell('xaridlar', function (body, again) {
      body.innerHTML = '<div class="by-f"></div><div class="filters"><span class="seg">' + [7, 30, 90].map(function (d) { return '<button type="button" data-d="' + d + '" class="' + (d === buyDays ? 'on' : '') + '">' + d + ' ' + esc(t('adm.days')) + '</button>'; }).join('') + '</span></div><div class="by-b">' + skel() + '</div>';
      $$('[data-d]', body).forEach(function (b) { b.onclick = function () { buyDays = Number(b.dataset.d); again(); }; });
      freeDailyBlock($('.by-f', body));
      J.api('/api/admin/one-time-purchases?days=' + buyDays).then(function (r) {
        var box = $('.by-b', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var d = r.data;
        if (!d.available) { box.innerHTML = '<div class="empty-state">' + esc(t('adm.buy.none')) + '</div>'; return; }
        var tot = d.totals || [], all = tot.reduce(function (a, x) { return { count: a.count + x.count, stars: a.stars + x.stars, uzs: a.uzs + Number(x.price_uzs) }; }, { count: 0, stars: 0, uzs: 0 });
        box.innerHTML = kv([[t('adm.buy.count'), n0(all.count)], ['Stars', n0(all.stars) + ' ⭐'], [t('adm.buy.uzs'), n0(all.uzs) + " so'm"], [t('adm.buy.today'), n0(d.today.count)]]) +
          '<p class="muted" style="font-size:12.5px;margin:8px 0 16px">' + esc(t('adm.buy.note')) + '</p>' +
          table([t('adm.buy.product'), t('adm.buy.count'), t('adm.buy.units'), 'Stars', t('adm.buy.uzs')], tot.map(function (x) {
            return '<tr>' + td(t(PRODUCT_T[x.product] || x.product)) + td(n0(x.count)) + td(n0(x.units)) + td(n0(x.stars) + ' ⭐') + td(n0(x.price_uzs)) + '</tr>';
          })) + '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.buy.list')) + '</h3>' +
          table([t('adm.time'), t('adm.user'), t('adm.buy.product'), 'Stars', t('adm.buy.left'), t('adm.status')], (d.purchases || []).map(function (p) {
            var who = p.admin_id ? (p.full_name || '') + (p.username ? ' @' + p.username : '') + ' · #' + p.admin_id : (p.tg_first_name || '') + (p.tg_username ? ' @' + p.tg_username : '') + ' · tg ' + (p.telegram_user_id || '');
            return '<tr>' + td(dt(p.created_at)) + td(who) + td(t(PRODUCT_T[p.product] || p.product) + ' × ' + p.units) + td(p.stars != null ? p.stars + ' ⭐' : '—') +
              td(p.remaining == null ? '—' : String(p.remaining)) + td(p.refunded_at ? t('adm.buy.refunded') : t('adm.buy.ok')) + '</tr>';
          }));
      });
    });
  }

  /* ---------- Akkauntni o'chirish so'rovlari ---------- */
  var delTab = 'pending';
  function viewDel() {
    shell('ochirish', function (body, again) {
      body.innerHTML = tabs([['pending', t('adm.pending')], ['done', t('adm.done.t')], ['cancelled', t('adm.cancelled')]], delTab) + '<div class="dl-l">' + skel() + '</div>';
      $$('[data-tab]', body).forEach(function (b) { b.onclick = function () { delTab = b.dataset.tab; again(); }; });
      J.api('/api/admin/account-deletions?status=' + delTab).then(function (r) {
        var box = $('.dl-l', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.requests || [];
        // the tab already says the status: the last column is the action (pending) or the reason (declined)
        box.innerHTML = table([t('adm.time'), t('adm.user'), 'Telegram', delTab === 'cancelled' ? t('adm.reason') : ''], list.map(function (q) {
          return '<tr>' + td(dt(q.created_at)) + td(q.admin_id ? (q.full_name || '') + ' @' + (q.username || '') + ' · #' + q.admin_id : '—') +
            td((q.tg_first_name || '') + (q.tg_username ? ' @' + q.tg_username : '') + ' · ' + (q.telegram_user_id || '')) +
            (q.status === 'pending' ? '<td style="white-space:nowrap"><button class="pill sm" data-go="' + q.id + '">' + esc(t('adm.del.go')) + '</button> <button class="pill ghost sm" data-no="' + q.id + '">' + esc(t('adm.reject')) + '</button></td>' : td(q.reason || (q.handled_at ? dt(q.handled_at) : ''))) + '</tr>';
        }));
        $$('[data-go]', box).forEach(function (b) { b.onclick = async function () {
          if (!(await J.confirm(t('adm.del.q'), t('adm.del.go')))) return;
          busy(b, true); var x = await J.api('/api/admin/account-deletions/' + b.dataset.go + '/complete', { method: 'POST' });
          if (!x.ok) { busy(b, false); return J.toast(J.errMsg(x.data), 6000); } J.toast(t('adm.done')); again();
        }; });
        $$('[data-no]', box).forEach(function (b) { b.onclick = function () {
          var m = J.modal({ cls: 'sm', html: '<h2>' + esc(t('adm.reject')) + '</h2><div class="field" style="margin-top:14px"><label>' + esc(t('adm.reason')) + '</label><textarea class="inp rj"></textarea></div><button class="pill rj-go">' + esc(t('adm.reject')) + '</button>' });
          $('.rj-go', m.body).onclick = async function () {
            var reason = $('.rj', m.body).value.trim(); if (reason.length < 3) return;
            busy(this, true); var x = await J.api('/api/admin/account-deletions/' + b.dataset.no + '/cancel', { method: 'POST', body: { reason: reason } });
            if (!x.ok) { busy(this, false); return J.toast(J.errMsg(x.data)); } m.close(); J.toast(t('adm.done')); again();
          };
        }; });
      });
    });
  }

  /* ---------- DeepSeek Search / Fetch sinovi (2026-10-27) ---------- */
  function viewLab() {
    shell('sinov', function (body, again) {
      body.innerHTML = '<div class="card" style="margin-bottom:16px"><p style="margin:0 0 12px">' + esc(t('adm.lab.note')) + '</p><button class="pill lab-go" type="button">' + esc(t('adm.lab.run')) + '</button></div><div class="lab-b">' + skel() + '</div>';
      var box = $('.lab-b', body), go = $('.lab-go', body);
      function rank(r) { return r == null ? '<span class="muted">' + esc(t('adm.lab.miss')) + '</span>' : esc(r + t('adm.lab.place')); }
      function show(d) {
        if (!d.configured && !d.report) { box.innerHTML = '<div class="empty-state">' + esc(t('adm.lab.nokey')) + '</div>'; go.disabled = true; return; }
        var r = d.report;
        if (!r) { box.innerHTML = '<div class="empty-state">' + esc(t('adm.lab.none')) + '</div>'; return; }
        var s = r.summary || {};
        box.innerHTML = '<p class="muted" style="font-size:12.5px;margin:0 0 10px">' + esc(t('adm.lab.last')) + ': ' + esc(dt(r.finishedAt)) + '</p>' +
          kv([[t('adm.lab.s.ours'), s.oursFound + ' / ' + s.cases], [t('adm.lab.s.ds'), s.deepseekFound + ' / ' + s.cases], [t('adm.lab.s.top'), s.deepseekTop3 + ' / ' + s.cases], [t('adm.lab.s.fetch'), s.fetchWhole + ' / ' + (r.fetch || []).length], [t('adm.lab.s.req'), n0(s.requests)], [t('adm.lab.s.cost'), '$' + s.maxUsd]]) +
          '<p class="muted" style="font-size:12.5px;margin:8px 0 16px">' + esc(t('adm.lab.how')) + '</p>' +
          table([t('adm.lab.q'), t('adm.lab.expect'), t('adm.lab.ours'), t('adm.lab.ds1'), t('adm.lab.ds2'), t('adm.lab.top')], (r.search || []).map(function (x) {
            var ours = x.ours.how === 'pinned' ? esc(t('adm.lab.pinned')) : rank(x.ours.rank) + (x.ours.seen ? ' <span class="muted">' + esc(t('adm.lab.of')) + ' ' + n0(x.ours.seen) + '</span>' : '');
            var ds = (x.deepseek || []).map(function (q) { return q.error ? '<span class="muted">' + esc(q.error) + '</span>' : rank(q.rank); });
            var top = ((x.deepseek || [])[0] || {}).top || [];
            return '<tr>' + td(x.question) + td(x.expect.label) + td(ours, true) + td(ds[0] || '', true) + td(ds[1] || '', true) +
              td(top.map(function (y) { return esc(y.title) + (y.score != null ? ' <span class="muted">(' + Number(y.score).toFixed(2) + ')</span>' : ''); }).join('<br>'), true) + '</tr>';
          })) +
          '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.lab.fetch')) + '</h3>' +
          table([t('adm.lab.doc'), t('adm.lab.chars'), t('adm.lab.found'), t('adm.lab.ms')], (r.fetch || []).map(function (f) {
            return '<tr>' + td(f.label) + td(f.error ? '<span class="muted">' + esc(f.error) + '</span>' : esc(n0(f.chars) + ' / ' + n0(f.ourChars)), true) +
              td(f.error ? '—' : (f.found ? '✓ ' : '✗ ') + f.mustHave) + td(f.ms != null ? (f.ms / 1000).toFixed(1) + ' s' : '—') + '</tr>';
          }));
      }
      J.api('/api/admin/deepseek-tools-eval').then(function (r) { if (!r.ok) { box.innerHTML = errBox(r); return; } show(r.data); if (r.data.running) { go.disabled = true; go.textContent = t('adm.lab.running'); } });
      go.onclick = async function () {
        busy(go, true); go.textContent = t('adm.lab.running'); box.innerHTML = skel();
        var x = await J.api('/api/admin/deepseek-tools-eval', { method: 'POST' });
        busy(go, false); go.textContent = t('adm.lab.run');
        if (!x.ok) { box.innerHTML = errBox(x); return; }
        show({ configured: true, report: x.data.report });
      };
    });
  }

  /* ---------- Model solishtirish (2026-12-19): DeepSeek Flash / GPT-6 Luna / GPT-6.1 Terra ---------- */
  var MC_LABEL = { 'deepseek/deepseek-flash': 'DeepSeek Flash', 'openai/gpt-6-luna': 'GPT-6 Luna', 'openai/gpt-6.1-terra': 'GPT-6.1 Terra', 'openai/gpt-6-sol': 'GPT-6 Sol (hozir)', 'openai/gpt-6.2-sol': 'GPT-6.2 Sol' };
  function viewMc() {
    shell('modellar', function (body, again) {
      body.innerHTML = '<div class="card" style="margin-bottom:16px"><p style="margin:0 0 12px">' + esc(t('adm.mc.note')) + '</p><button class="pill mc-go" type="button">' + esc(t('adm.mc.run')) + '</button> <button class="pill ghost mc-re" type="button" hidden>' + esc(t('adm.mc.resume')) + '</button> <a class="pill ghost mc-dl" href="/api/admin/model-compare?download=1" download hidden>' + esc(t('adm.mc.dl')) + '</a></div><div class="mc-b">' + skel() + '</div>';
      var box = $('.mc-b', body), go = $('.mc-go', body), re = $('.mc-re', body), dl = $('.mc-dl', body), timer = null;
      var lab = function (m) { return MC_LABEL[m] || m; };
      var sc = function (x) { return x == null ? '—' : Number(x).toFixed(1); };
      var sec = function (ms) { return ms == null ? '—' : Math.round(ms / 1000) + ' s'; };
      function show(d) {
        if (!d.configured.openai && !d.report) { box.innerHTML = '<div class="empty-state">' + esc(t('adm.mc.nokey')) + '</div>'; go.disabled = true; return; }
        go.disabled = !!d.running;
        re.hidden = !d.resumable;
        go.textContent = d.running ? t('adm.mc.running') + '… ' + d.done + ' / ' + d.total : t('adm.mc.run');
        var r = d.report, html = '';
        if (d.running) html += kv([[t('adm.mc.step'), esc(d.step || '…')], [t('adm.mc.spent'), usd(d.spentUsd) + ' <span class="muted">(' + esc(t('adm.mc.cap')) + ' $' + d.maxUsd + ')</span>']]);
        if (!r) { box.innerHTML = html + (d.running ? '' : '<div class="empty-state">' + esc(t('adm.mc.none')) + '</div>'); return; }
        dl.hidden = !!d.running;
        var p = r.preflight || {};
        html += '<p class="muted" style="font-size:12.5px;margin:10px 0">' + esc(t('adm.mc.last')) + ': ' + esc(dt(r.startedAt)) + (r.finishedAt ? ' – ' + esc(dt(r.finishedAt)) : '') + (r.spentUsd != null ? ' · ' + esc(t('adm.mc.spent')) + ' ' + usd(r.spentUsd) : '') +
          (r.stopped ? ' · <b>' + esc(t('adm.mc.stopped')) + ': ' + esc(t('adm.mc.why.' + r.stopped)) + '</b>' : '') + (r.current && r.stopped ? ' · ' + esc(t('adm.mc.at')) + ': ' + esc(r.current) : '') + (d.error ? ' · ' + esc(d.error) : '') + '</p>';
        html += kv([[t('adm.mc.org'), esc(p.organization || (p.status ? 'HTTP ' + p.status : '—'))], [t('adm.mc.proj'), esc(p.project || '—')],
          [t('adm.mc.listed'), esc(Object.keys(p.listed || {}).map(function (k) { return k + (p.listed[k] ? ' ✓' : ' ✗'); }).join(', ') || '—')]]);
        var s = r.summary;
        if (s && s.chat) {
          html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.mc.chat')) + '</h3>' +
            table([t('adm.mc.model'), t('adm.mc.ans'), t('adm.mc.own'), t('adm.mc.usd'), t('adm.mc.ms'), t('adm.mc.acc'), t('adm.mc.cit'), t('adm.mc.full'), t('adm.mc.lang'), t('adm.mc.best'), t('adm.mc.guard')], Object.keys(s.chat).map(function (m) {
              var x = s.chat[m];
              return '<tr>' + td(lab(m)) + td(x.answered + ' / ' + x.asked) + td(String(x.answeredByModel)) + td(usd(x.avgUsd)) + td(sec(x.medianMs)) + td(sc(x.judge.accuracy)) + td(sc(x.judge.citations)) + td(sc(x.judge.completeness)) + td(sc(x.judge.language)) + td(String(x.judgeBest)) + td(String(x.guardVerified)) + '</tr>';
            })) + '<p class="muted" style="font-size:12.5px;margin:8px 0 0">' + esc(t('adm.mc.judgeNote')) + '</p>';
          html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.mc.con')) + '</h3>' +
            table([t('adm.mc.model'), t('adm.mc.planted'), t('adm.mc.find'), t('adm.mc.usd'), t('adm.mc.ms')], Object.keys(s.contracts).map(function (m) {
              var x = s.contracts[m];
              return '<tr>' + td(lab(m)) + td(x.plantedFound + ' / ' + x.planted) + td(x.findings + ' / ' + x.placed) + td(usd(x.avgUsd)) + td(sec(x.medianMs)) + '</tr>';
            }));
          html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.mc.op')) + '</h3>' +
            table([t('adm.mc.model'), t('adm.mc.ans'), t('adm.mc.own'), t('adm.mc.sections'), t('adm.mc.usd'), t('adm.mc.ms'), t('adm.mc.chars')], Object.keys(s.opinions).map(function (m) {
              var x = s.opinions[m];
              return '<tr>' + td(lab(m)) + td(x.written + ' / ' + x.docs) + td(String(x.answeredByModel)) + td(String(x.allSections)) + td(usd(x.avgUsd)) + td(sec(x.medianMs)) + td(n0(x.avgChars)) + '</tr>';
            }));
          if (s.monthly) {
            var v = r.volumes || {};
            html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.mc.month')) + '</h3><p class="muted" style="font-size:12.5px;margin:0 0 8px">' + esc(t('adm.mc.vol')) + ': chat ' + n0(v.chat) + ' · Telegram ' + n0(v.telegram) + ' · ' + esc(t('adm.mc.con').split(' (')[0]) + ' ' + n0(v.analysis) + ' · ' + esc(t('adm.mc.op')) + ' ' + n0(v.opinion) + '</p>' +
              table([t('adm.mc.model'), 'Chat + Telegram', t('adm.mc.con').split(' (')[0], t('adm.mc.op'), t('adm.mc.total')], Object.keys(s.monthly).map(function (m) {
                var x = s.monthly[m];
                return '<tr>' + td(lab(m)) + td(usd(x.chat)) + td(usd(x.analysis)) + td(usd(x.opinion)) + td('<b>' + usd(x.total) + '</b>', true) + '</tr>';
              }));
          }
        }
        var mem = (r.memory || []).filter(function (x) { return x.maxStallMs != null; });
        if (mem.length) {
          var worst = mem.slice().sort(function (a, b) { return b.maxStallMs - a.maxStallMs; }).slice(0, 8);
          html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.mc.stalls')) + '</h3>' +
            table([t('adm.mc.stepname'), t('adm.mc.stall'), t('adm.mc.stepms'), t('adm.mc.rss'), t('adm.mc.cause')], worst.map(function (x) {
              var p = x.profile && x.profile.block && x.profile.block[0];
              return '<tr>' + td(x.step) + td((x.maxStallMs / 1000).toFixed(1) + ' s') + td(sec(x.ms)) + td(x.rssMb == null ? '—' : x.rssMb + ' MB') + td(p ? p.at + ' (' + (p.ms / 1000).toFixed(1) + ' s)' : '—') + '</tr>';
            }));
        }
        box.innerHTML = html;
      }
      function load() {
        J.api('/api/admin/model-compare').then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          show(r.data);
          clearTimeout(timer);
          if (r.data.running && document.body.contains(box)) timer = setTimeout(load, 15000);
        });
      }
      load();
      async function start(resume) {
        busy(go, true); busy(re, true); go.textContent = t('adm.mc.running') + '…';
        var x = await J.api('/api/admin/model-compare', { method: 'POST', body: resume ? { resume: true } : {} });
        busy(re, false);
        if (!x.ok) { busy(go, false); go.textContent = t('adm.mc.run'); box.innerHTML = errBox(x); return; }
        load();
      }
      go.onclick = function () { start(false); };
      re.onclick = function () { start(true); };
    });
  }


  /* ---------- Xavfsizlik auditi (2026-12-22): GPT-6.3 Astra, src/services/security-audit.js ---------- */
  function viewSa() {
    shell('xavfsizlik', function (body) {
      body.innerHTML = '<div class="card" style="margin-bottom:16px"><p style="margin:0 0 12px">' + esc(t('adm.sa.note')) + '</p><button class="pill sa-go" type="button">' + esc(t('adm.sa.run')) + '</button> <button class="pill ghost sa-re" type="button" hidden>' + esc(t('adm.sa.resume')) + '</button> <a class="pill ghost sa-dl" href="/api/admin/security-audit?download=1" download hidden>' + esc(t('adm.sa.dl')) + '</a></div><div class="sa-b">' + skel() + '</div>';
      var box = $('.sa-b', body), go = $('.sa-go', body), re = $('.sa-re', body), dl = $('.sa-dl', body), timer = null;
      var st = function (x) { return x && x.status ? t('adm.sa.st.' + x.status) + (x.error ? ' (' + x.error + ')' : '') + (x.usd != null ? ' · ' + usd(x.usd) : '') : '—'; };
      function show(d) {
        var pv = d.preview || {}, r = d.report, html = '';
        if (!d.configured.openai && !r) { box.innerHTML = '<div class="empty-state">' + esc(t('adm.sa.nokey')) + '</div>'; go.disabled = true; return; }
        go.disabled = !!d.running || pv.secrets > 0;
        re.hidden = !d.resumable;
        dl.hidden = !r || !!d.running;
        go.textContent = d.running ? t('adm.sa.running') + '… ' + d.done + ' / ' + d.total : t('adm.sa.run');
        html += kv([[t('adm.sa.size'), n0(pv.estTokens) + ' <span class="muted">' + esc(t('adm.sa.tokens')) + '</span>'], [t('adm.sa.worst'), usd(pv.worstUsd)], [t('adm.sa.cap'), usd(d.maxUsd)], [t('adm.sa.secrets'), n0(pv.secrets)]]);
        if (d.running) html += kv([[t('adm.sa.step'), esc(d.step || '…')], [t('adm.sa.spent'), usd(d.spentUsd)]]);
        if (!r) { box.innerHTML = html + (d.running ? '' : '<div class="empty-state">' + esc(t('adm.sa.none')) + '</div>'); return; }
        html += '<p class="muted" style="font-size:12.5px;margin:10px 0">' + esc(t('adm.sa.last')) + ': ' + esc(dt(r.startedAt)) + (r.finishedAt ? ' – ' + esc(dt(r.finishedAt)) : '') + ' · ' + esc(t('adm.sa.spent')) + ' ' + usd(r.spentUsd) +
          (r.stopped ? ' · <b>' + esc(t('adm.sa.stopped')) + ': ' + esc(t('adm.sa.why.' + r.stopped)) + '</b>' : '') + (d.error ? ' · ' + esc(d.error) : '') + '</p>';
        html += table([t('adm.sa.group'), t('adm.sa.files'), t('adm.sa.p1'), t('adm.sa.found'), t('adm.sa.p2')], (r.groups || []).map(function (g) {
          return '<tr>' + td(g.name) + td(String((g.files || []).length)) + td(st(g.p1)) + td(g.findings ? String(g.findings.length) : '—') + td(st(g.p2)) + '</tr>';
        }));
        if (!d.running && r.finishedAt) {
          var f = r.findings || [];
          html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.sa.findings')) + (r.counts ? ' <span class="muted">(C ' + (r.counts.C || 0) + ' · H ' + (r.counts.H || 0) + ' · M ' + (r.counts.M || 0) + ' · L ' + (r.counts.L || 0) + ')</span>' : '') + '</h3>';
          html += f.length ? table([t('adm.sa.sev'), t('adm.sa.where'), t('adm.sa.what'), t('adm.sa.who'), t('adm.sa.verdict')], f.map(function (x) {
            var what = '<b>' + esc(x.title) + '</b><details><summary class="muted">…</summary><p>' + esc(x.scenario) + '</p><p class="muted">' + esc(x.whyNotBlocked) + '</p><pre style="white-space:pre-wrap;font-size:12px">' + esc(x.quote) + '</pre><p>' + esc(x.fix) + '</p></details>';
            return '<tr>' + td(x.severity) + td(x.file + (x.line ? ':' + x.line : '')) + td(what, true) + td(x.attacker) + td(t('adm.sa.v.' + x.verdict) + (x.verdictReason ? ' — ' + x.verdictReason : '')) + '</tr>';
          })) : '<p class="muted">' + esc(t('adm.sa.empty')) + '</p>';
          if ((r.dropped || []).length) {
            html += '<h3 style="font-size:16px;margin:22px 0 10px">' + esc(t('adm.sa.dropped')) + '</h3>' + table([t('adm.sa.what'), t('adm.sa.reason')], r.dropped.map(function (x) {
              return '<tr>' + td(x.id + ' · ' + x.title) + td(t('adm.sa.r.' + x.reason) + (x.why ? ' — ' + x.why : '')) + '</tr>';
            }));
          }
        }
        box.innerHTML = html;
      }
      function load() {
        J.api('/api/admin/security-audit').then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          show(r.data);
          clearTimeout(timer);
          if (r.data.running && document.body.contains(box)) timer = setTimeout(load, 15000);
        });
      }
      load();
      async function start(resume) {
        busy(go, true); busy(re, true); go.textContent = t('adm.sa.running') + '…';
        var x = await J.api('/api/admin/security-audit', { method: 'POST', body: resume ? { resume: true } : {} });
        busy(re, false);
        if (!x.ok) { busy(go, false); go.textContent = t('adm.sa.run'); box.innerHTML = errBox(x); return; }
        load();
      }
      go.onclick = function () { start(false); };
      re.onclick = function () { start(true); };
    });
  }

  /* ---------- marshrutlar ---------- */
  /* ---------- Kirish jurnali (data_access_log, src/privacy/access-log.js) ---------- */
  var accDays = 7;
  var ACC_TABLES = { requests: 'Murojaatlar navbati', ai_analyses: 'AI tahlil arxivi', service_orders: 'Pullik buyurtmalar', interview_recordings: 'Intervyu yozuvlari' };
  function viewAcc() {
    shell('kirish', function (body, again) {
      body.innerHTML = '<p class="muted" style="font-size:13px;margin-bottom:14px">' + esc(t('adm.acc.note')) + '</p><div class="filters"><span class="seg">' +
        [1, 7, 30, 90].map(function (d) { return '<button type="button" data-d="' + d + '" class="' + (d === accDays ? 'on' : '') + '">' + d + ' ' + esc(t('adm.days')) + '</button>'; }).join('') +
        '</span></div><div class="acc-b">' + skel() + '</div>';
      $$('[data-d]', body).forEach(function (b) { b.onclick = function () { accDays = +b.dataset.d; again(); }; });
      J.api('/api/admin/access-log?days=' + accDays).then(function (r) {
        var box = $('.acc-b', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        if (!list.length) { box.innerHTML = '<p class="muted">' + esc(t('adm.acc.none')) + '</p>'; return; }
        box.innerHTML = table([t('adm.time'), t('adm.acc.viewer'), t('adm.acc.owner'), t('adm.acc.table'), t('adm.acc.rows'), t('adm.acc.route')], list.map(function (x) {
          return '<tr>' + td(dt(x.created_at)) + td((x.viewer_name || '') + ' @' + (x.viewer_username || '') + ' · ' + x.viewer_role) +
            td((x.owner_name || '—') + ' · ' + t('adm.acc.kind.' + x.owner_kind) + ' #' + x.owner_id) + td(ACC_TABLES[x.table_name] || x.table_name) + td(n0(x.rows_seen)) + td(x.route || '') + '</tr>';
        }));
      });
    });
  }

  /* ---------- Ovozli buyruqlar (voice_command_events, src/voice/command-events.js) ---------- */
  var vcDays = 7;
  function viewVc() {
    shell('ovoz', function (body, again) {
      body.innerHTML = '<p class="muted" style="font-size:13px;margin-bottom:14px">' + esc(t('adm.vc.note')) + '</p><div class="filters"><span class="seg">' +
        [1, 7, 30, 90].map(function (d) { return '<button type="button" data-d="' + d + '" class="' + (d === vcDays ? 'on' : '') + '">' + d + ' ' + esc(t('adm.days')) + '</button>'; }).join('') +
        '</span></div><div class="vc-b">' + skel() + '</div>';
      $$('[data-d]', body).forEach(function (b) { b.onclick = function () { vcDays = +b.dataset.d; again(); }; });
      J.api('/api/admin/voice-commands?days=' + vcDays).then(function (r) {
        var box = $('.vc-b', body); if (!r.ok) { box.innerHTML = errBox(r); return; }
        var list = r.data.items || [];
        if (!list.length) { box.innerHTML = '<p class="muted">' + esc(t('adm.vc.none')) + '</p>'; return; }
        var pct = function (x) { return x == null ? '—' : Math.round(x * 100) + '%'; };
        var rows = list.map(function (x) {
          return '<tr>' + td(t('adm.vc.p.' + x.place)) + td(x.action) + td(n0(x.shown)) + td(n0(x.voice) + ' / ' + n0(x.text)) + td(n0(x.run)) + td(n0(x.ask)) + td(n0(x.as_question)) + td(n0(x.cancel)) + td(pct(x.questionShare)) + '</tr>';
        });
        var tt = r.data.total;
        if (tt) rows.push('<tr>' + td('<b>' + esc(t('adm.vc.total')) + '</b>', true) + td('') + td(n0(tt.shown)) + td('') + td(n0(tt.run)) + td(n0(tt.ask)) + td(n0(tt.as_question)) + td(n0(tt.cancel)) + td(pct(tt.shown ? tt.as_question / tt.shown : null)) + '</tr>');
        box.innerHTML = table([t('adm.vc.place'), t('adm.vc.action'), t('adm.vc.shown'), t('adm.vc.voice'), t('adm.vc.run'), t('adm.vc.ask'), t('adm.vc.asq'), t('adm.vc.cancel'), t('adm.vc.share')], rows);
      });
    });
  }


  /* ---------- Sud amaliyoti: Plenum qarorlari (src/plenum/, S1 of docs/design/sud-amaliyoti.md) ---------- */
  var plTimer = null, plQ = '';
  function viewPlenum() {
    shell('plenum', function (body, again) {
      clearTimeout(plTimer);
      body.innerHTML = '<p class="muted" style="font-size:13px;margin-bottom:14px">' + esc(t('adm.plenum.note')) + '</p><div class="pl-top">' + skel() + '</div>' +
        '<h3 style="margin:22px 0 10px;font-size:16px">' + esc(t('adm.plenum.list')) + '</h3><input class="inp pl-q" type="search" maxlength="100" style="max-width:360px;margin-bottom:12px"><div class="pl-list">' + skel() + '</div>';
      var top = $('.pl-top', body);
      J.api('/api/admin/plenum').then(function (r) {
        if (!r.ok) { top.innerHTML = errBox(r); return; }
        var c = r.data.counts || {};
        var when = function (d) { return d ? J.fmtDate(d) + ' ' + new Date(d).toTimeString().slice(0, 5) : '—'; };
        var html = kv([[t('adm.plenum.c.in_force'), n0(c.in_force)], [t('adm.plenum.c.oliy'), n0(c.oliy)], [t('adm.plenum.c.xojalik'), n0(c.xojalik)], [t('adm.plenum.c.qoshma'), n0(c.qoshma)],
          [t('adm.plenum.c.amendments'), n0(c.amendments)], [t('adm.plenum.c.bands'), n0(c.bands)], [t('adm.plenum.c.checked'), esc(when(c.checked_at))]]) +
          '<div class="btns" style="margin:14px 0 6px">' + (r.data.running ? '<span class="muted"><span class="spin"></span> ' + esc(t('adm.plenum.running')) + '</span>'
            : '<button class="pill ghost sm" type="button" data-m="dry20">' + esc(t('adm.plenum.dry20')) + '</button><button class="pill ghost sm" type="button" data-m="dry">' + esc(t('adm.plenum.dry')) + '</button><button class="pill sm" type="button" data-m="apply">' + esc(t('adm.plenum.apply')) + '</button>') +
          '</div><p class="muted" style="font-size:12.5px">' + esc(r.data.weekly ? t('adm.plenum.weekly') : t('adm.plenum.weeklyOff')) + '</p>';
        var runs = r.data.runs || [];
        if (runs.length) {
          html += '<h3 style="margin:18px 0 10px;font-size:16px">' + esc(t('adm.plenum.runs')) + '</h3>' + table([t('adm.plenum.r.when'), t('adm.plenum.r.mode'), t('adm.plenum.r.status'), t('adm.plenum.r.by'), t('adm.plenum.r.listed'), t('adm.plenum.r.nc'), t('adm.plenum.r.failed'), t('adm.plenum.r.time')],
            runs.map(function (x) {
              var rp = x.report || {}, f = (rp.failed || []).length;
              var partial = rp.lists && Object.keys(rp.lists).some(function (k) { return rp.lists[k].partial; });
              return '<tr>' + td(when(x.started_at)) + td(t('adm.plenum.mode.' + x.mode)) + td(t('adm.plenum.st.' + x.status) + (rp.error ? ' — ' + rp.error : '') + (partial ? ' · ' + t('adm.plenum.partial') : '')) + td(x.by || t('adm.plenum.auto')) +
                td(rp.listed != null ? n0(rp.listed) : '—') + td(rp.listed != null ? n0(rp.new) + ' / ' + n0(rp.changed) + ' / ' + n0(rp.unchanged) : '—') +
                td(f ? '<button type="button" class="link" data-f="' + x.id + '">' + n0(f) + '</button>' : '0', true) + td(rp.ms ? Math.round(rp.ms / 1000) + ' s' : '—') + '</tr>';
            }));
        }
        top.innerHTML = html;
        $$('[data-f]', top).forEach(function (b) {
          b.onclick = function () {
            var x = runs.filter(function (y) { return String(y.id) === b.dataset.f; })[0]; if (!x) return;
            var m = J.modal({ html: '<h2>' + esc(t('adm.plenum.failedList')) + '</h2><div class="pl-fail"></div>' });
            $('.pl-fail', m.body).innerHTML = table(['lex.uz', t('adm.plenum.r.failed')], (x.report.failed || []).map(function (f) { return '<tr>' + td('<a target="_blank" rel="noopener" href="https://lex.uz/uz/docs/' + esc(String(f.id)) + '">' + esc(String(f.id)) + '</a> ' + esc(f.title || ''), true) + td(f.why) + '</tr>'; }));
          };
        });
        $$('[data-m]', top).forEach(function (b) {
          b.onclick = async function () {
            var mode = b.dataset.m === 'apply' ? 'apply' : 'dry';
            if (mode === 'apply' && !(await J.confirm(t('adm.plenum.applyQ'), t('adm.plenum.apply')))) return;
            busy(b, true);
            var x = await J.api('/api/admin/plenum/sync', { method: 'POST', body: { mode: mode, limit: b.dataset.m === 'dry20' ? 20 : null } });
            busy(b, false);
            if (!x.ok) { J.toast(J.errMsg(x.data), 6000); return; }
            J.toast(t('adm.plenum.started')); again();
          };
        });
        // a run goes on in the background: look again until it is over
        if (r.data.running) plTimer = setTimeout(function () { if (location.hash === '#/boshqaruv/plenum') again(); }, 5000);
      });
      var q = $('.pl-q', body); q.placeholder = t('adm.plenum.search'); q.value = plQ;
      var qt; q.oninput = function () { clearTimeout(qt); qt = setTimeout(function () { plQ = q.value.trim(); list(); }, 350); };
      function list() {
        var box = $('.pl-list', body);
        J.api('/api/admin/plenum/decisions?q=' + encodeURIComponent(plQ)).then(function (r) {
          if (!r.ok) { box.innerHTML = errBox(r); return; }
          var ds = r.data.decisions || [];
          if (!ds.length) { box.innerHTML = '<p class="muted">' + esc(t('adm.plenum.none')) + '</p>'; return; }
          box.innerHTML = table(['№', t('adm.plenum.r.when'), '', t('adm.plenum.c.bands')], ds.map(function (d) {
            return '<tr>' + td(d.number || '—') + td(d.adopted_on ? J.fmtDate(d.adopted_on) : '—') +
              td('<button type="button" class="link pl-open" data-id="' + esc(String(d.lex_id)) + '"></button><br><small class="muted">' + esc(t('adm.plenum.court.' + d.court)) + (d.is_amendment ? ' · ' + esc(t('adm.plenum.amend')) : '') + '</small>', true) + td(n0(d.bands)) + '</tr>';
          }));
          $$('.pl-open', box).forEach(function (b, i) { b.textContent = ds[i].title_lat || ds[i].title_uz || ds[i].title_ru || ('#' + ds[i].lex_id); b.onclick = function () { openDecision(ds[i].lex_id, 'lat'); }; });
        });
      }
      list();
    });
  }
  async function openDecision(id, lang) {
    var r = await J.api('/api/admin/plenum/decisions/' + encodeURIComponent(id) + '?lang=' + lang);
    if (!r.ok) { J.toast(J.errMsg(r.data)); return; }
    var d = r.data.decision, lexId = lang === 'lat' ? d.lat_lex_id : lang === 'ru' ? d.ru_lex_id : d.lex_id;
    var m = J.modal({ html: '<h2 class="pl-h"></h2><p class="muted pl-m" style="font-size:13px"></p><div class="seg pl-lang" style="margin:10px 0">' +
      ['lat', 'uz', 'ru'].filter(function (l) { return r.data.langs.indexOf(l) > -1; }).map(function (l) { return '<button type="button" data-l="' + l + '" class="' + (l === lang ? 'on' : '') + '">' + { lat: 'O‘zb', uz: 'Ўзб', ru: 'Рус' }[l] + '</button>'; }).join('') +
      '</div><div class="pl-bands"></div>' });
    $('.pl-h', m.body).textContent = (lang === 'ru' ? d.title_ru : lang === 'uz' ? d.title_uz : d.title_lat) || d.title_lat || '';
    $('.pl-m', m.body).innerHTML = esc(t('adm.plenum.court.' + d.court) + ' · № ' + (d.number || '—') + ' · ' + (d.adopted_on ? J.fmtDate(d.adopted_on) : '—')) + (lexId ? ' · <a target="_blank" rel="noopener" href="https://lex.uz/uz/docs/' + esc(String(lexId)) + '">lex.uz ↗</a>' : '');
    var host = $('.pl-bands', m.body);
    r.data.bands.forEach(function (b) {
      var el = J.h('<div class="pl-band"><div class="kicker"></div><p></p><div class="pl-refs"></div></div>');
      $('.kicker', el).textContent = b.n ? b.n + '-band' : t('adm.plenum.preamble');
      $('p', el).textContent = b.text.replace(/^\d{1,3}\.\s+/, '');
      var refs = b.article_refs || [];
      if (refs.length) $('.pl-refs', el).innerHTML = '<small class="muted">' + esc(t('adm.plenum.refs')) + ':</small> ' + refs.map(function (x) { return '<span class="chip pl-ref">' + esc((x.act ? x.act + ' ' : '') + x.n) + '</span>'; }).join(' ');
      host.appendChild(el);
    });
    $$('[data-l]', m.body).forEach(function (b) { b.onclick = function () { m.close(); openDecision(id, b.dataset.l); }; });
  }

  var VIEWS = { plenum: viewPlenum, ovoz: viewVc, kirish: viewAcc, pilot: viewPilot, sinov: viewLab, modellar: viewMc, xavfsizlik: viewSa, ai: viewAi, xaridlar: viewBuy, qabul: viewReg, sifat: viewFb, manbalar: viewSrc, korpus: viewCov, audit: viewAudit, landing: viewLanding, chegirmalar: viewOffers, telegram: viewTg, advokatlar: viewAtt, xizmatlar: viewSvc, ochirish: viewDel };
  function guard(fn) { return function () { if (!J.isMaster()) { J.go('#/'); return; } fn.apply(null, arguments); }; }
  J.route(/^\/boshqaruv$/, guard(function () { J.viewAdmin(); }));
  J.route(/^\/boshqaruv\/([a-z]+)$/, guard(function (k) { (VIEWS[k] || J.viewAdmin)(); }));
})(window);
