'use strict';

/**
 * Astra audit S3, S4, S5 (static checks on the server's auth flows) and S6
 * (direct-message update guard, on real Postgres when TEST_DATABASE_URL is
 * set; see tariff-race.db.test.js).
 *
 *   node tests/auth-flows.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'api', 'server.js'), 'utf8');
const between = (from, to) => { const i = server.indexOf(from); assert.ok(i >= 0, from); return server.slice(i, server.indexOf(to, i + from.length)); };

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.message}`); failed++; }
}

(async () => {
  console.log('auth flows');

  await test('S3: register/common accepts a Telegram id only with the code sent to that Telegram chat, typed in the starting browser', () => {
    const route = between("app.post('/api/register/common'", "// Build a unique username");
    assert.ok(/requireSameOrigin/.test(server.slice(server.indexOf("app.post('/api/register/common'"), server.indexOf("app.post('/api/register/common'") + 200)));
    assert.ok(/verifyCode\(regSessions, 'register', req\.body\.reg_token, req\.body\.otp_code, req\)/.test(route));
    assert.ok(/String\(v\.telegramUserId \|\| ''\) !== tgUserId/.test(route));
    assert.ok(!/=== regSession\.otp/.test(route), 'no comparison with a stored "APPROVED"');
    // single use, per flow and per browser: src/auth/telegram-confirm.js (tests/account-credentials.db.test.js)
    const tc = fs.readFileSync(path.join(__dirname, '..', 'src', 'auth', 'telegram-confirm.js'), 'utf8');
    assert.ok(/s\.used = true;\s*store\.delete\(String\(token\)\)/.test(tc));
  });

  await test('S13: /api/recover/init tells nobody whether an account exists and sends no Telegram message (the recover_ link it sent never worked)', () => {
    const route = between("app.post('/api/recover/init'", "\n});");
    assert.ok(/res\.status\(410\)/.test(route), route);
    assert.ok(!/pool\.query|sendMessage|verificationTokens|not_found/.test(route), 'no lookup, no message, no token');
    assert.ok(!/fetch\(['"]\/api\/recover\/init/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'login.html'), 'utf8')), 'the login page does not call it');
  });

  await test('#23: self-registration and Google sign-in start a new session id, as /api/login does', () => {
    const reg = between("app.post('/api/register/common'", "// ========== TARIFF SELECTION");
    assert.ok(/require\('\.\.\/auth\/login-routes'\)\.startSession\(req, admin\)/.test(reg), 'register/common uses startSession');
    assert.ok(!/req\.session\.isAuthenticated = true/.test(reg), 'no hand-set session in register/common');
    const cb = between("const expected = req.session && req.session.googleOAuth", "// ========== ACCOUNT RECOVERY");
    assert.ok(/startSession\(req, user\)/.test(cb), 'Google callback uses startSession');
    assert.ok(!/req\.session\.isAuthenticated = true/.test(cb), 'no hand-set session in the Google callback');
    const lr = fs.readFileSync(path.join(__dirname, '..', 'src', 'auth', 'login-routes.js'), 'utf8');
    assert.ok(/async function startSession[\s\S]*?await regenerate\(req\)/.test(lr));
  });

  await test('#23: a failed registration or plan read shows no internal error text', () => {
    const reg = between("app.post('/api/register/common'", "// ========== TARIFF SELECTION");
    assert.ok(!/error\.message\s*\}/.test(reg) && !/\+ error\.message/.test(reg), 'register/common 500 has no error.message');
    const me = between("app.get('/api/tariff/me'", "// GET /api/tariff/usage-report");
    assert.ok(!/error: err\.message/.test(me), 'tariff/me 500 has no err.message');
  });

  await test('S4: Google OAuth state is random, stored in the session, single use and compared in constant time', () => {
    const start = between("app.get('/auth/google', ", "\n});");
    assert.ok(/crypto\.randomBytes\(24\)\.toString\('hex'\)/.test(start));
    assert.ok(/req\.session\.googleOAuth = \{ state, mode, ts: Date\.now\(\) \}/.test(start));
    assert.ok(!/Buffer\.from\(JSON\.stringify\(\{ mode/.test(start), 'no forgeable base64 state');
    const cb = between("app.get('/auth/google/callback'", "const clientId");
    assert.ok(/delete req\.session\.googleOAuth/.test(cb));
    assert.ok(/crypto\.timingSafeEqual/.test(cb));
    assert.ok(/10 \* 60 \* 1000/.test(cb));
  });

  // 2026-10-03: users could not sign in with Google.
  await test('Google sign-in starts on the host Google returns to, so the session holding the state is there', () => {
    const { canonicalAuthRedirect, oauthRedirectUri } = require('../src/auth/oauth-host');
    const env = { APP_URL: 'https://juristai.uz' };
    assert.strictEqual(oauthRedirectUri(env), 'https://juristai.uz/auth/google/callback');
    assert.strictEqual(canonicalAuthRedirect({ host: 'www.juristai.uz', originalUrl: '/auth/google?mode=register' }, env), 'https://juristai.uz/auth/google?mode=register');
    assert.strictEqual(canonicalAuthRedirect({ host: 'dictum.onrender.com', originalUrl: '/auth/google' }, env), 'https://juristai.uz/auth/google');
    assert.strictEqual(canonicalAuthRedirect({ host: 'juristai.uz', originalUrl: '/auth/google' }, env), null, 'already there: no loop');
    assert.strictEqual(canonicalAuthRedirect({ host: 'evil.example', originalUrl: '/somewhere-else' }, env), null, 'only the sign-in path is carried');
    assert.strictEqual(oauthRedirectUri({ RENDER_EXTERNAL_HOSTNAME: 'dictum.onrender.com' }), 'https://dictum.onrender.com/auth/google/callback');
    const start = between("app.get('/auth/google', ", "\n});");
    assert.ok(start.indexOf('canonicalAuthRedirect') < start.indexOf('req.session.googleOAuth'), 'the host move comes before the state is stored');
  });

  await test('every Google failure is logged with its reason and shown on the login page', () => {
    const cb = between("app.get('/auth/google/callback'", "\n});");
    for (const reason of ['no code', 'state check failed', 'token exchange failed', 'profile without id', 'new account refused']) {
      assert.ok(cb.includes(reason), reason);
    }
    const login = fs.readFileSync(path.join(__dirname, '..', 'public', 'login.html'), 'utf8');
    for (const code of ['google_failed', 'google_cancelled', 'sinov_used']) assert.ok(new RegExp(`${code}:`).test(login), code);
    assert.ok(/box\.classList\.add\('show'\)/.test(login), 'the message is made visible (.error-message is display:none without .show)');
  });

  await test('an existing account signs in through the Telegram code whatever its trial state', () => {
    const tg = fs.readFileSync(path.join(__dirname, '..', 'src', 'auth', 'telegram-auth-routes.js'), 'utf8');
    const route = tg.slice(tg.indexOf("const existing = await pool.query('SELECT id, bepul_used, role, full_name, username FROM admins WHERE telegram_user_id = $1'"), tg.indexOf('// Sinov abuse: same device fingerprint'));
    assert.ok(route.length > 50);
    assert.ok(!/bepul_used\) return res\.status\(409\)/.test(route), 'the owner of a used trial is not refused');
    assert.ok(/await startSession\(req, existing\.rows\[0\]\)/.test(route));
  });

  await test('Google sign-in is closed unless GOOGLE_AUTH_ENABLED=true: buttons hidden, routes refuse', () => {
    assert.ok(/process\.env\.GOOGLE_AUTH_ENABLED === 'true'/.test(server));
    for (const route of ["app.get('/auth/google', ", "app.get('/auth/google/callback'"]) {
      const body = between(route, "\n});");
      // The login page is /login.html, or /app/kirish.html when APP_HOME=/app/.
      assert.ok(/if \(!googleAuthEnabled\(\)\) return res\.redirect\((?:'\/login\.html\?error=google_disabled'|LOGIN_PAGE \+ '\?error=google_disabled')\)/.test(body.slice(0, 400)), route);
    }
    assert.ok(/const LOGIN_PAGE = APP_HOME\.startsWith\('\/app'\) \? '\/app\/kirish\.html' : '\/login\.html';/.test(server), 'LOGIN_PAGE falls back to /login.html');
    const login = fs.readFileSync(path.join(__dirname, '..', 'public', 'login.html'), 'utf8');
    const googleButtons = login.match(/<[^>]*\/auth\/google\?mode=[^>]*>/g) || [];
    assert.ok(googleButtons.length >= 2 && googleButtons.every(b => /data-auth="google" hidden/.test(b)), 'every Google button starts hidden');
    assert.ok(/id="googleRegBtn"[^>]*data-auth="google" hidden/.test(login));
    assert.ok(/fetch\('\/api\/auth\/options'\)/.test(login) && /google_disabled:/.test(login));
  });

  await test('S5: recovery codes lock after five wrong tries', () => {
    assert.ok(/const RECOVERY_MAX_TRIES = 5;/.test(server));
    const verify = between("app.post('/api/password-recovery/verify'", "\n});");
    assert.ok(/pending\.tries >= RECOVERY_MAX_TRIES/.test(verify) && /verificationTokens\.delete\('recovery_' \+ token\)/.test(verify));
  });

  await test('S5: password reset, role or password change and deletion end old sessions', () => {
    assert.ok(/DELETE FROM user_sessions WHERE \(sess->>'adminId'\) = \$1::text/.test(server));
    const reset = between("app.post('/api/password-recovery/reset'", "\n});");
    assert.strictEqual((reset.match(/await revokeSessionsFor\(/g) || []).length, 1, 'the code path');
    assert.ok(/resetWithLink\(/.test(reset), 'the link path: src/auth/recovery.js');
    const rec = fs.readFileSync(path.join(__dirname, '..', 'src', 'auth', 'recovery.js'), 'utf8');
    assert.ok(/DELETE FROM user_sessions WHERE \(sess->>'adminId'\) = \$1::text/.test(rec), 'the link path ends sessions too');
    assert.ok(/if \(roleChanged \|\| \(password && password\.length > 0\)\) await revokeSessionsFor\(id, req\.sessionID\)/.test(server));
    assert.ok(/DELETE FROM admins WHERE id = \$1', \[adminId\]\);\s*await revokeSessionsFor\(adminId\)/.test(server));
  });

  if (!process.env.TEST_DATABASE_URL) {
    console.log('  (S6 database cases skipped: TEST_DATABASE_URL not set)');
  } else if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
    console.error('refusing to run against what looks like a hosted database');
    process.exit(1);
  } else {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    const { pool } = require('../src/database/db');
    const tag = `dm${Date.now()}`;
    const ids = (await pool.query(
      `INSERT INTO admins (username, password, full_name, role, tariff_plan) VALUES
         ($1, 'x', 'A', 'user', 'platinum'), ($2, 'x', 'B', 'user', 'platinum') RETURNING id`,
      [`${tag}a`, `${tag}b`])).rows.map(r => r.id);
    const [a, b] = ids;
    const client = await pool.connect();
    const as = async (actor, sql, params) => {
      await client.query('BEGIN');
      await client.query("SELECT set_config('juristai.actor_id', $1, true)", [String(actor)]);
      try { const r = await client.query(sql, params); await client.query('COMMIT'); return r; }
      catch (e) { await client.query('ROLLBACK'); throw e; }
    };
    const ws = (await as(a, `INSERT INTO workspaces (name, slug, owner_id, created_by) VALUES ('DM', $1, $2, $2) RETURNING id`, [tag, a])).rows[0].id;
    await as(a, `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`, [ws, b]);
    const dm = (await as(a, `INSERT INTO workspace_direct_messages (workspace_id, sender_id, recipient_id, body) VALUES ($1, $2, $3, 'asl') RETURNING id`, [ws, a, b])).rows[0].id;
    const upd = (actor, set) => as(actor, `UPDATE workspace_direct_messages SET ${set} WHERE id = $1`, [dm]);

    await test('S6: the recipient cannot rewrite the text', () => assert.rejects(upd(b, "body = 'soxta'"), /recipient may only mark/));
    await test('S6: nobody can change the parties', async () => {
      await assert.rejects(upd(b, `sender_id = ${b}, recipient_id = ${a}`), /cannot change/);
      await assert.rejects(upd(a, `recipient_id = ${a}`), /cannot change|two_parties/);
    });
    await test('S6: the sender cannot mark it read', () => assert.rejects(upd(a, 'read_at = now()'), /only the recipient marks/));
    await test('S6: the recipient marks read, the sender edits', async () => {
      await upd(b, 'read_at = now()');
      await upd(a, "body = 'tahrir'");
      const row = (await pool.query('SELECT body, read_at FROM workspace_direct_messages WHERE id = $1', [dm])).rows[0];
      assert.strictEqual(row.body, 'tahrir');
      assert.ok(row.read_at);
    });
    client.release();
    await pool.end();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
