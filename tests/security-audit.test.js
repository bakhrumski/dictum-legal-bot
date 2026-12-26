'use strict';

// Security audit with GPT-6.3 Astra (src/services/security-audit.js): stub model only, no network, no cost.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const sa = require('../src/services/security-audit');
const { _internal: I } = sa;

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('  ok', name); } catch (e) { failed++; console.error('  FAIL', name, '\n   ', e && e.stack || e); }
}

const ROOT = path.join(__dirname, '..');
const read = (p) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (_) { return null; } };
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : (e.name.endsWith('.js') ? [path.join(d, e.name).split(path.sep).join('/')] : []));

function stubModel(answers) {
  const calls = [];
  return {
    calls,
    complete: async (req) => {
      calls.push(req);
      const a = answers(req, calls.length);
      if (a instanceof Error) throw a;
      return { text: typeof a === 'string' ? a : JSON.stringify(a), usd: 1.5, inTokens: 50000, outTokens: 20000, cachedTokens: req.label.endsWith('p2') ? 40000 : 0 };
    },
  };
}

(async () => {
  console.log('security-audit');

  await test('only src/ and scripts/ JavaScript files can be named; never .env', () => {
    assert.ok(I.safePath('src/auth/otp.js'));
    assert.ok(I.safePath('scripts/data-key.js'));
    for (const bad of ['.env', 'src/.env.js', '../etc/passwd.js', 'src/../.env', 'public/app/admin.js', 'src/auth/otp.json', '/src/auth/otp.js']) assert.ok(!I.safePath(bad), bad);
  });

  await test('every listed file and excerpt marker exists in the repository', () => {
    const a = sa.createSecurityAudit({ readSource: read, listSources: () => walk('src'), complete: async () => { throw new Error('no call'); } });
    const p = a.preview();
    assert.strictEqual(p.groups.length, 6);
    for (const g of p.groups) {
      const missing = g.files.filter(f => f.missing);
      assert.deepStrictEqual(missing, [], `${g.id}: ${JSON.stringify(missing)}`);
      assert.ok(!g.tooLong, `${g.id} too long`);
      assert.ok(g.estTokens < sa.INPUT_TOKEN_LIMIT, g.id);
    }
    assert.deepStrictEqual(p.secrets, [], 'the code to send looks secret-free');
    assert.ok(p.worstUsd < sa.DEFAULT_MAX_USD, `worst case $${p.worstUsd} stays under the cap`);
  });

  await test('excerpt runs from its marker to the end marker or the line count, with real line numbers', () => {
    const text = ['a', 'START x', 'b', 'c', 'END', 'd'].join('\n');
    assert.deepStrictEqual(I.excerpt(text, { from: 'START', to: 'END' }), { start: 2, lines: ['START x', 'b', 'c'] });
    assert.deepStrictEqual(I.excerpt(text, { from: 'START', lines: 2 }), { start: 2, lines: ['START x', 'b'] });
    assert.strictEqual(I.excerpt(text, { from: 'nope' }), null);
    const g = I.buildGroup({ id: 'x', name: 'X', focus: '', files: [{ path: 'src/a.js', from: 'START', to: 'END' }] }, () => text, []);
    assert.ok(g.code.includes('2| START x') && g.code.includes('4| c') && !g.code.includes('END'));
  });

  await test('environment variables go as names only, never values', () => {
    const names = I.envNamesOf(["const k = process.env.GPT_API_KEY || 'x';", 'process.env.OTHER_KEY; process.env.GPT_API_KEY']);
    assert.deepStrictEqual(names, ['GPT_API_KEY', 'OTHER_KEY']);
    const g = I.buildGroup({ id: 'p', name: 'P', focus: '', files: [], envNames: true }, () => null, names);
    assert.ok(g.code.includes('GPT_API_KEY, OTHER_KEY'));
  });

  await test('something that looks like a secret stops the run before any call', async () => {
    const leaky = (p) => (p === 'src/auth/otp.js' ? "const key = 'sk-" + 'A'.repeat(30) + "';" : read(p));
    const m = stubModel(() => ({ findings: [] }));
    const a = sa.createSecurityAudit({ readSource: leaky, listSources: () => [], complete: m.complete });
    await assert.rejects(() => a.run({}), (e) => e.code === 'SECRETS' && !/A{30}/u.test(e.message));
    assert.strictEqual(m.calls.length, 0);
    const hits = I.scanSecrets({ id: 'g', code: [
      "1| const t = '123456789:AA" + 'b'.repeat(33) + "'",
      '2| -----BEGIN RSA PRIVATE KEY-----',
      "3| const u = 'postgres://app:s3cretpass@db.example.com/x'",
      "4| const ok = process.env.DATABASE_URL || 'postgres://localhost/test'",
      "5| const tpl = `postgres://${user}:${pass}@${host}`",
    ].join('\n') });
    assert.deepStrictEqual(hits.map(h => h.kind), ['Telegram bot token', 'private key', 'password in a URL']);
  });

  await test('two passes per group; refuted and unquoted findings are dropped; the code prefix is the same in both passes', async () => {
    const otp = read('src/auth/otp.js').split('\n');
    const realLine = otp.find(l => l.trim().length > 10).trim();
    const m = stubModel((req) => {
      const p1 = req.label.endsWith('p1');
      if (req.label.includes(' auth ')) {
        return p1
          ? { findings: [
            { id: 'F1', severity: 'H', title: 'real quote, confirmed', file: 'src/auth/otp.js', line: 3, quote: realLine, attacker: 'anonymous', scenario: 's', why_not_blocked: 'w', fix: 'f', confidence: 'high' },
            { id: 'F2', severity: 'C', title: 'invented quote', file: 'src/auth/otp.js', line: 9, quote: 'eval(req.body.code)', attacker: 'anonymous', scenario: 's', confidence: 'high' },
            { id: 'F3', severity: 'M', title: 'refuted', file: 'src/auth/otp.js', line: 3, quote: realLine, attacker: 'user', scenario: 's', confidence: 'low' },
          ] }
          : { verdicts: [{ id: 'F1', verdict: 'confirmed', severity: 'C', reason: 'line 3' }, { id: 'F2', verdict: 'confirmed', severity: 'C', reason: '' }, { id: 'F3', verdict: 'refuted', severity: 'L', reason: 'requireAuth at line 1' }] };
      }
      return { findings: [] };
    });
    const saved = [];
    const a = sa.createSecurityAudit({ readSource: read, listSources: () => walk('src'), complete: m.complete, save: async (r, st) => saved.push(st) });
    const rep = await a.run({ maxUsd: 40, startedBy: 1 });
    assert.strictEqual(rep.status, 'done');
    // 6 first passes + 1 second pass (only auth had findings)
    assert.strictEqual(m.calls.length, 7);
    const p1 = m.calls.find(c => c.label === 'security-audit auth p1');
    const p2 = m.calls.find(c => c.label === 'security-audit auth p2');
    const cut = (u) => u.slice(0, u.indexOf('=== TASK ==='));
    assert.strictEqual(cut(p1.user), cut(p2.user), 'identical prefix for the prompt cache');
    assert.strictEqual(p1.system, p2.system);
    assert.ok(p1.maxOutputTokens === sa.PASS1_MAX_OUT && p2.maxOutputTokens === sa.PASS2_MAX_OUT);
    assert.deepStrictEqual(rep.findings.map(f => [f.id, f.severity, f.verdict]), [['auth-F1', 'C', 'confirmed']]);
    assert.deepStrictEqual(rep.dropped.map(d => [d.id, d.reason]).sort(), [['auth-F2', 'quote_missing'], ['auth-F3', 'refuted']]);
    assert.strictEqual(rep.spentUsd, 7 * 1.5);
    assert.ok(rep.groups.filter(g => g.id !== 'auth').every(g => g.p2 && g.p2.status === 'skipped'));
    assert.strictEqual(saved[saved.length - 1], 'done');
  });

  await test('the cap is checked before each call with its worst case; the run stops and can go on later', async () => {
    const m = stubModel(() => ({ findings: [] }));
    const a = sa.createSecurityAudit({ readSource: read, listSources: () => walk('src'), complete: m.complete });
    // a first pass may cost up to ~$2.4 (input + 40k output at $40/M): $5 allows two
    const rep = await a.run({ maxUsd: 5 });
    assert.strictEqual(rep.status, 'stopped');
    assert.strictEqual(rep.stopped, 'budget');
    assert.ok(m.calls.length >= 1 && m.calls.length < 6, String(m.calls.length));
    assert.ok(rep.spentUsd <= 5);
    assert.ok(a.resumable(rep));
    const before = m.calls.length;
    const rep2 = await a.run({ maxUsd: 40, resumeFrom: rep });
    assert.strictEqual(rep2.status, 'done');
    assert.strictEqual(m.calls.length, 6, 'already finished passes are not repeated');
    assert.strictEqual(new Set(m.calls.map(c => c.label)).size, 6, String(before));
  });

  await test('a failed call counts its worst case, a non-JSON answer is kept for reading, and one run at a time', async () => {
    let n = 0;
    const m = stubModel(() => { n++; return n === 1 ? Object.assign(new Error('OpenAI 500'), {}) : n === 2 ? 'Sorry, I cannot' : { findings: [] }; });
    const a = sa.createSecurityAudit({ readSource: read, listSources: () => [], complete: m.complete });
    const p = a.run({ maxUsd: 40 });
    await assert.rejects(() => a.run({}), (e) => e.code === 'RUNNING');
    const rep = await p;
    assert.strictEqual(rep.stopped, 'error');
    assert.strictEqual(rep.groups[0].p1.status, 'error');
    assert.strictEqual(rep.groups[1].p1.error, 'not_json');
    assert.strictEqual(rep.groups[1].p1.raw, 'Sorry, I cannot');
    assert.ok(rep.spentUsd > 4 * 1.5 + 1.5, 'the failed call counts more than a normal one');
    assert.ok(a.resumable(rep));
  });

  await test('a run cut by a restart is restored as stopped and resumable', async () => {
    const saved = { status: 'running', report: { status: 'running', groups: [{ id: 'auth', p1: { status: 'running' } }], spentUsd: 1, maxUsd: 40 } };
    const a = sa.createSecurityAudit({ readSource: read, listSources: () => [], complete: async () => ({}), load: async () => saved });
    const r = await a.restore();
    assert.strictEqual(r.status, 'stopped');
    assert.strictEqual(r.stopped, 'restart');
    assert.ok(a.resumable(r));
  });

  await test('the prompt names the fixed issues so they are not reported again, and asks for JSON with quotes', () => {
    const t = I.pass1Task(sa.GROUPS[0]);
    assert.ok(/S4 forgeable Google OAuth state/u.test(t) && /"quote"/u.test(t));
    // the repository is public: no open weakness is written into the prompt
    assert.ok(/^Already fixed/u.test(sa.KNOWN) && !/decision/iu.test(sa.KNOWN));
    assert.ok(/exactly as it appears/u.test(sa.SYSTEM));
    assert.deepStrictEqual(I.parseJson('```json\n{"findings":[]}\n```'), { findings: [] });
    assert.strictEqual(I.parseJson('no json'), null);
  });

  await test('server wiring: master only, same-origin on start, spend kept out of the customers\' daily ceiling', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/api/server.js'), 'utf8');
    assert.ok(/app\.get\('\/api\/admin\/security-audit',\s*requireMasterAdmin/u.test(src));
    assert.ok(/app\.post\('\/api\/admin\/security-audit',\s*require\('\.\.\/auth\/same-origin'\)\.requireSameOrigin,\s*requireMasterAdmin/u.test(src));
    assert.ok(/endpoint IS DISTINCT FROM \$2/u.test(src), 'the daily sum leaves the audit out');
    assert.ok(/onCost: \(usd, row\) =>/u.test(src), 'the in-process counter leaves the audit out');
    const ledger = fs.readFileSync(path.join(ROOT, 'src/ai/usage-ledger.js'), 'utf8');
    assert.ok(/costListener\(priced\.costUsd, row\)/u.test(ledger));
  });

  if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
  console.log('\nall passed');
})();
