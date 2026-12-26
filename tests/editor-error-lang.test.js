'use strict';
/**
 * Audit item 19 (2026-12-14): a person who reads the site in Russian sees the editor's errors in Russian.
 * src/editor/error-lang.js; the page sends its language (core.js J.api, header X-Lang).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('../src/editor/error-lang');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, '\n   ', e.message); }
}
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** A response that records what was sent. */
function fakeRes(status) {
  const res = { statusCode: status, sent: null };
  res.json = b => { res.sent = b; return res; };
  return res;
}
function run(lang, status, body) {
  const req = { get: h => (h === 'X-Lang' ? lang : undefined) };
  const res = fakeRes(status);
  let nexted = false;
  L.middleware(req, res, () => { nexted = true; });
  assert.ok(nexted);
  res.json(body);
  return res.sent;
}

(async () => {
  console.log('\neditor errors in the page\'s language (audit item 19)\n');

  await test('Russian page: a known message and an error sentence come in Russian, the code stays', () => {
    const out = run('ru', 400, { error: 'EMPTY_DOCUMENT', message: "Hujjat bo'sh.", quotaRefunded: true });
    assert.deepStrictEqual(out, { error: 'EMPTY_DOCUMENT', message: 'Документ пуст.', quotaRefunded: true });
    assert.strictEqual(run('ru', 400, { error: "Hujjat turi va ma'lumotlar kerak" }).error, 'Нужны вид документа и сведения');
  });

  await test('a message with a number keeps the number', () => {
    assert.strictEqual(L.translate("Bitta hujjatda ko'pi bilan 500 ta izoh.", 'ru'), 'В одном документе не больше 500 комментариев.');
    assert.strictEqual(L.translate("Ko'pi bilan 20 ta so'z.", 'ru'), 'Не больше 20 слов.');
    const n = (60000).toLocaleString('ru-RU');
    assert.strictEqual(L.translate(`Imlo tekshiruvi bir marta ${n} belgigacha. Hujjat qisqartirilmaydi — bo'limlab tekshiring.`, 'ru'),
      `Проверка орфографии — до ${n} знаков за раз. Документ не обрезается — проверяйте по разделам.`);
  });

  await test('Uzbek page, no header, a success reply or an unknown message: nothing changes', () => {
    const b = { error: 'EMPTY_DOCUMENT', message: "Hujjat bo'sh." };
    assert.deepStrictEqual(run('uz', 400, b), b);
    assert.deepStrictEqual(run(undefined, 400, b), b);
    assert.deepStrictEqual(run('ru', 200, { message: "Hujjat bo'sh." }), { message: "Hujjat bo'sh." });
    assert.deepStrictEqual(run('ru', 500, { error: 'failed', message: 'something new' }), { error: 'failed', message: 'something new' });
    assert.deepStrictEqual(run('ru', 404, { error: 'not_found' }), { error: 'not_found' });
  });

  await test('every Uzbek message the editor and the draft card can show has a Russian line', () => {
    const files = fs.readdirSync(path.join(__dirname, '../src/editor')).filter(f => f.endsWith('.js') && f !== 'error-lang.js')
      .map(f => `src/editor/${f}`).concat(['src/drafting/routes.js']);
    const found = new Set();
    for (const f of files) {
      let s = read(f);
      if (f === 'src/drafting/routes.js') { // only the draft card's route
        const a = s.indexOf("app.post('/api/draft/ai-generate'");
        s = s.slice(a, s.indexOf('\n  });\n', a));
      }
      const res = [/err\(\d+,\s*'\w+',\s*(["'`])((?:\\.|(?!\1).)*)\1/gu, /message:\s*(["'`])((?:\\.|(?!\1).)*)\1/gu,
        /new Error\((["'`])((?:\\.|(?!\1).)*)\1/gu, /error:\s*(["'`])((?:\\.|(?!\1).)*\s(?:\\.|(?!\1).)*)\1/gu, /^\s+\w+:\s*(["'`])((?:\\.|(?!\1).)*)\1,?$/gmu];
      for (const re of res) { let m; while ((m = re.exec(s))) {
        const t = m[2].replace(/\\'/gu, "'");
        if (/[a-z]{3}/u.test(t) && /\s/u.test(t) && /(?:bo'l|yo'q|kerak|ko'pi|o'z|Hujjat|Fayl|Izoh|tekshir|Faqat|yubor|ta'|qayta|so'z|Bu |Jonli|Havola|Hozir|Normalar|Savol|Tahlil|Imlo|Maxfiylik|AI javob|fikr|Fikr|yoki)/u.test(t)) found.add(t);
      } }
    }
    const missing = [...found].filter(t => {
      if (t.includes('${')) return !L.PATTERNS.some(([re]) => re.test(t.replace(/\$\{[^}]+\}/gu, '20')));
      return L.translate(t, 'ru') === t;
    });
    assert.deepStrictEqual(missing, [], 'no Russian for: ' + missing.join(' | '));
    assert.ok(found.size >= 30, `found ${found.size}`);
  });

  await test('wired: the page says its language, the server mounts it on the editor and the draft card; the draft route keeps its inner error to the log', () => {
    assert.ok(/headers: \{ 'X-Lang': J\.lang === 'ru' \? 'ru' : 'uz' \}/u.test(read('public/app/core.js')));
    assert.ok(/core\.js\?v=19/u.test(read('public/app/index.html')));
    assert.ok(read('src/api/server.js').includes("app.use(['/api/editor', '/api/draft/ai-generate'], require('../editor/error-lang').middleware);"));
    const d = read('src/drafting/routes.js');
    assert.ok(!/res\.status\(500\)\.json\(\{ error: e\.message \}\)/u.test(d.slice(d.indexOf("app.post('/api/draft/ai-generate'"), d.indexOf("app.post('/api/draft/ai-generate'") + 5000)));
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
