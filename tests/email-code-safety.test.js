'use strict';

/**
 * Email verification codes (2026-12-14 audit, item 1):
 * - the bot's /start verify_ link hands out only codes made for the Telegram
 *   flow, never an email code from the same store;
 * - email codes have six digits;
 * - the workspace email check counts wrong codes and drops the token;
 * - asking for codes is rate limited.
 *
 *   node tests/email-code-safety.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { checkCode, deepLinkCode, MAX_TRIES } = require('../src/auth/verify-code');
const { verificationTokens } = require('../src/verification-store');
const { sendEmailCode, maskEmail, maskEmails } = require('../src/auth/email-code');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

(async () => {
  console.log('\nEmail code safety\n');

  await test('the verify_ deep link gives out a Telegram code but never an email code', async () => {
    const store = new Map();
    store.set('tg', { code: '1234', expiresAt: Date.now() + 60000, channel: 'telegram' });
    store.set('em', { code: '123456', expiresAt: Date.now() + 60000, channel: 'email', email: 'a@b.uz' });
    store.set('old', { code: '1234', expiresAt: Date.now() + 60000 });
    assert.strictEqual(deepLinkCode(store, 'tg').code, '1234');
    assert.strictEqual(deepLinkCode(store, 'em'), null, 'email code must not leave through the bot');
    assert.strictEqual(deepLinkCode(store, 'old'), null, 'an entry without a channel is not handed out');
    assert.strictEqual(deepLinkCode(store, 'nope'), null);
    store.set('late', { code: '1', expiresAt: Date.now() - 1, channel: 'telegram' });
    assert.strictEqual(deepLinkCode(store, 'late'), null);
    assert.ok(!store.has('late'), 'an expired entry is dropped');
  });

  await test('the bot and the Telegram code route use the channel', () => {
    const bot = read('src/bot/bot.js');
    assert.ok(bot.includes("require('../auth/verify-code').deepLinkCode(verificationTokens, deepToken)"));
    assert.ok(!/verificationTokens\.get\(deepToken\)/.test(bot));
    const server = read('src/api/server.js');
    assert.ok(server.includes("expiresAt: Date.now() + 5 * 60 * 1000, channel: 'telegram' }"));
  });

  await test('an email code has six digits and is stored for that email', async () => {
    const { token } = await sendEmailCode('Someone@Example.uz');
    const entry = verificationTokens.get(token);
    assert.ok(/^\d{6}$/.test(entry.code), entry.code);
    assert.strictEqual(entry.channel, 'email');
    assert.strictEqual(entry.email, 'someone@example.uz');
    verificationTokens.delete(token);
  });

  await test('wrong codes are counted and the token is dropped after MAX_TRIES', () => {
    const store = new Map();
    store.set('t', { code: '654321', expiresAt: Date.now() + 60000, channel: 'email', email: 'a@b.uz' });
    for (let i = 0; i < MAX_TRIES; i++) assert.strictEqual(checkCode(store, 't', '000000'), null);
    assert.ok(!store.has('t'));
    assert.strictEqual(checkCode(store, 't', '654321'), null, 'the right code no longer works');
  });

  await test('the workspace email check goes through checkCode', () => {
    const routes = read('src/workspace/routes.js');
    const block = routes.slice(routes.indexOf("'/workspace-account/email/verify'"), routes.indexOf("router.get('/workspaces'"));
    assert.ok(block.includes("require('../auth/verify-code').checkCode(verificationTokens, token, code)"));
    assert.ok(!block.includes('pending.code !== code'));
    assert.ok(block.includes("pending.channel !== 'email'") && block.includes('pending.email !== email'));
  });

  await test('asking for codes and checking the workspace email code are rate limited', () => {
    const server = read('src/api/server.js');
    assert.ok(/app\.use\(\['\/api\/send-email-code', '\/api\/send-verification-code'\], codeSendLimiter\)/.test(server));
    assert.ok(server.includes("'/api/workspace-account/email/verify'], credentialLimiter)"));
    const limiterAt = server.indexOf('codeSendLimiter);');
    assert.ok(limiterAt > 0 && limiterAt < server.indexOf("app.post('/api/send-email-code'"), 'the limiter is mounted before the route');
    assert.ok(limiterAt < server.indexOf("app.post('/api/send-verification-code'"));
  });

  await test('a person\'s email address never goes into the server log whole (audit item 25)', () => {
    assert.strictEqual(maskEmail('ali.valiyev@gmail.com'), 'a***@gmail.com');
    assert.strictEqual(maskEmail('not an address'), '***');
    assert.strictEqual(maskEmails('550 <ali@mail.uz>: rejected; bob@x.org'), '550 <a***@mail.uz>: rejected; b***@x.org');
    const src = read('src/auth/email-code.js');
    assert.ok(!/console\.(log|warn|error)\([^\n]*\$\{email\}(?![^\n]*NODE_ENV)/u.test(src.replace(/.*EMAIL_DEV_LOG_CODES.*NODE_ENV.*\n/u, '')), 'only the local developer log, off in production, prints it');
    assert.ok(src.includes("process.env.EMAIL_DEV_LOG_CODES === 'true' && process.env.NODE_ENV !== 'production'"));
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
