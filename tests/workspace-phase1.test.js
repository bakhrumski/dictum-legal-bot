'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { canCreateWorkspace, isActivePlatinum } = require('../src/workspace/authz');
const { createWorkspaceAiService, loadContext, normalizeQuestion, sha256 } = require('../src/workspace/ai-service');
const { issueRealtimeToken } = require('../src/workspace/realtime-auth');
const { projectRefFromDatabaseUrl, storageConfiguration } = require('../src/workspace/storage');
const { makeSlug, tokenHash } = require('../src/workspace/routes');
const { combineUsage } = require('../src/workspace/legal-answer-generator');
const { migrationFiles, stripOuterTransaction } = require('../src/database/migrations');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed++;
    console.error(`  ✗ ${name}\n      ${error.stack || error.message}`);
  }
}

const workspaceId = '11111111-1111-4111-8111-111111111111';
const userSubject = '22222222-2222-4222-8222-222222222222';

function transactionalPool(handler) {
  const client = {
    queries: [],
    async query(sql, params = []) {
      this.queries.push({ sql: String(sql), params });
      return handler(String(sql), params, this.queries);
    },
    release() {},
  };
  return { client, connect: async () => client, query: client.query.bind(client) };
}

(async () => {
  console.log('\nworkspace — entitlement and identity bridge\n');

  await test('Workspace Storage config is server-only and can infer the Supabase project URL', () => {
    assert.strictEqual(
      projectRefFromDatabaseUrl('postgresql://postgres.projectref:password@pooler.supabase.com:5432/postgres'),
      'projectref'
    );
    assert.deepStrictEqual(storageConfiguration({
      DATABASE_URL: 'postgresql://postgres.projectref:password@pooler.supabase.com:5432/postgres',
      SUPABASE_SERVICE_ROLE_KEY: 'server-secret',
    }), {
      supabaseUrl: 'https://projectref.supabase.co',
      serviceRoleKey: 'server-secret',
    });
    assert.throws(
      () => storageConfiguration({ SUPABASE_URL: 'https://project.supabase.co' }),
      (error) => error.code === 'workspace_storage_not_configured'
    );
  });

  await test('only active Platinum accounts qualify', () => {
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'platinum', tariff_expires_at: null }), true);
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'PlAtInUm', tariff_expires_at: new Date(Date.now() + 60000) }), true);
    // Since migration 025 every paid plan owns a Workspace (the name stays).
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'gold', tariff_expires_at: null }), true);
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'silver', tariff_expires_at: null }), true);
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'sinov', tariff_expires_at: null }), false);
    assert.strictEqual(isActivePlatinum({ tariff_plan: '', tariff_expires_at: null }), false);
    assert.strictEqual(isActivePlatinum({ tariff_plan: 'platinum', tariff_expires_at: new Date(Date.now() - 1) }), false);
  });

  await test('active Platinum users and Master Admins can create a Workspace', () => {
    const activePlan = { tariff_plan: 'platinum', tariff_expires_at: new Date(Date.now() + 60000) };
    assert.strictEqual(canCreateWorkspace({ ...activePlan, role: 'user' }), true);
    assert.strictEqual(canCreateWorkspace({ ...activePlan, role: 'master' }), true);
    assert.strictEqual(canCreateWorkspace({ ...activePlan, role: 'lawyer' }), false);
    assert.strictEqual(canCreateWorkspace({ ...activePlan, role: 'student' }), false);
    assert.strictEqual(canCreateWorkspace({ role: 'master', tariff_plan: 'gold', tariff_expires_at: null }), true);
    assert.strictEqual(canCreateWorkspace({ role: 'user', tariff_plan: 'silver', tariff_expires_at: null }), true);
    assert.strictEqual(canCreateWorkspace({ role: 'user', tariff_plan: 'sinov', tariff_expires_at: null }), false);
    // An internal workspace: master only, no plan needed.
    assert.strictEqual(canCreateWorkspace({ role: 'master', tariff_plan: null }, { internal: true }), true);
    assert.strictEqual(canCreateWorkspace({ role: 'user', tariff_plan: 'platinum', tariff_expires_at: null }, { internal: true }), false);
    assert.strictEqual(canCreateWorkspace({ role: 'student', tariff_plan: null }, { internal: true }), false);
  });

  await test('invitation tokens are stored as one-way hashes', () => {
    const raw = 'secret-invitation-token';
    const digest = tokenHash(raw);
    assert.ok(Buffer.isBuffer(digest));
    assert.strictEqual(digest.length, 32);
    assert.notStrictEqual(digest.toString('utf8'), raw);
    assert.deepStrictEqual(tokenHash(raw), digest);
  });

  await test('Realtime JWT bridges the existing account without exposing the signing secret', async () => {
    const keys = [
      'SUPABASE_JWT_SECRET', 'SUPABASE_JWT_SIGNING_SECRET',
      'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_JWT_PRIVATE_KEY', 'SUPABASE_JWT_ALGORITHM', 'SUPABASE_JWT_KEY_ID',
    ];
    const prior = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    const secret = 'workspace-test-secret-at-least-32-chars';
    process.env.SUPABASE_JWT_SIGNING_SECRET = secret;
    delete process.env.SUPABASE_JWT_PRIVATE_KEY;
    process.env.SUPABASE_JWT_ALGORITHM = 'HS256';
    delete process.env.SUPABASE_JWT_KEY_ID;
    process.env.SUPABASE_URL = 'https://example.supabase.co/';
    process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test-key';
    try {
      const db = { query: async () => ({ rows: [{ id: 42, supabase_subject: userSubject, username: 'tester' }] }) };
      const result = await issueRealtimeToken(db, 42);
      const claims = jwt.verify(result.token, secret, { algorithms: ['HS256'] });
      assert.strictEqual(claims.sub, userSubject);
      assert.strictEqual(claims.app_user_id, 42);
      assert.strictEqual(claims.role, 'authenticated');
      assert.strictEqual(claims.aud, 'authenticated');
      assert.ok(Number.isInteger(claims.iat));
      assert.ok(claims.exp - claims.iat <= 300);
      assert.strictEqual(result.supabaseUrl, 'https://example.supabase.co');
      assert.strictEqual(result.supabaseKey, 'sb_publishable_test-key');
      assert.ok(!JSON.stringify(result).includes(secret));
    } finally {
      for (const key of keys) {
        if (prior[key] === undefined) delete process.env[key];
        else process.env[key] = prior[key];
      }
    }
  });

  await test('Workspace AI usage includes both drafting and independent Lex QA', () => {
    const usage = combineUsage(
      { inTokens: 1200, outTokens: 400, cachedTokens: 300, costUsd: 0.0012 },
      { inTokens: 800, outTokens: 120, cachedTokens: 0, costUsd: 0.0004 }
    );
    assert.deepStrictEqual(
      { inTokens: usage.inTokens, outTokens: usage.outTokens, cachedTokens: usage.cachedTokens },
      { inTokens: 2000, outTokens: 520, cachedTokens: 300 }
    );
    assert.ok(Math.abs(usage.costUsd - 0.0016) < 1e-12);
  });

  await test('Workspace AI uses the same legal quality gates as the main JuristAI chat', () => {
    const generator = fs.readFileSync(path.join(__dirname, '..', 'src', 'workspace', 'legal-answer-generator.js'), 'utf8');
    const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'api', 'server.js'), 'utf8');
    for (const requirement of [
      'buildTopicPrompt', 'searchKorpus', 'verified_qa', 'useSearch: true',
      'buildFallbackPrompt', 'hydrateMentionedOfficialActChunks',
      'crossCheckLegalAnswer', 'verifyCitations', 'hydrateLexAnchors',
      'normalizeLegalAnswerCitations', 'buildLegalNextActions',
      'generateSourceSuggestions', 'getLegalPolicyVersions',
    ]) assert.ok(generator.includes(requirement), `Workspace AI is missing ${requirement}`);
    assert.ok(server.includes('generateWorkspaceAnswer = createWorkspaceLegalAnswerGenerator({'));
    assert.ok(server.includes('buildFallbackPrompt: buildGeminiFallbackPrompt'));
    assert.ok(server.includes('verifyCitations,'));
    assert.ok(server.includes('generateSourceSuggestions,'));
  });

  console.log('\nworkspace — shared AI reuse\n');

  await test('context fingerprints are stable and change when a document version changes', async () => {
    let versionId = '33333333-3333-4333-8333-333333333333';
    const db = {
      async query(sql) {
        if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision: '7', updated_at: '2026-08-22T10:00:00.000Z' }] };
        if (/FROM workspace_documents d/.test(sql)) {
          return { rows: [{ id: 'd1', title: 'Shartnoma', version_id: versionId, version_number: 1, content_text: 'Matn' }] };
        }
        if (/mi\.kind = ANY/.test(sql)) return { rows: [{ id: 'm1', kind: 'decision', title: 'Qaror' }] };
        if (/WITH query AS/.test(sql)) return { rows: [] };
        throw new Error(`Unexpected query: ${sql.slice(0, 80)}`);
      },
    };
    const first = await loadContext(db, workspaceId, null, '  Ish HAQI  ');
    const second = await loadContext(db, workspaceId, null, 'ish haqi');
    assert.strictEqual(normalizeQuestion('  Ish  HAQI '), 'ish haqi');
    assert.strictEqual(first.reuseKey, second.reuseKey);
    versionId = '44444444-4444-4444-8444-444444444444';
    const changed = await loadContext(db, workspaceId, null, 'ish haqi');
    assert.notStrictEqual(first.contextFingerprint, changed.contextFingerprint);
    assert.notStrictEqual(first.reuseKey, changed.reuseKey);
  });

  await test('context fingerprints change when the legal corpus revision changes', async () => {
    let revision = '11';
    const db = {
      async query(sql) {
        if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision, updated_at: null }] };
        if (/FROM workspace_documents d/.test(sql) || /mi\.kind = ANY/.test(sql) || /WITH query AS/.test(sql)) return { rows: [] };
        throw new Error(`Unexpected query: ${sql.slice(0, 80)}`);
      },
    };
    const first = await loadContext(db, workspaceId, null, 'Bir xil savol');
    revision = '12';
    const changed = await loadContext(db, workspaceId, null, 'Bir xil savol');
    assert.notStrictEqual(first.contextFingerprint, changed.contextFingerprint);
    assert.notStrictEqual(first.reuseKey, changed.reuseKey);
  });

  await test('relevant shared memory participates in reuse without self-invalidating the same question', async () => {
    let relevant = [{ id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', kind: 'research', title: 'Tadqiqot', content_markdown: 'Xulosa' }];
    const db = {
      async query(sql, params) {
        if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision: '1', updated_at: null }] };
        if (/FROM workspace_documents d/.test(sql) || /mi\.kind = ANY/.test(sql)) return { rows: [] };
        if (/WITH query AS/.test(sql)) {
          assert.strictEqual(params[3], sha256(normalizeQuestion('Ijara savoli')));
          return { rows: relevant };
        }
        throw new Error(`Unexpected query: ${sql.slice(0, 80)}`);
      },
    };
    const first = await loadContext(db, workspaceId, null, 'Ijara savoli');
    relevant = [];
    const changed = await loadContext(db, workspaceId, null, 'Ijara savoli');
    assert.notStrictEqual(first.reuseKey, changed.reuseKey);
  });

  await test('a canonical answer is reused with zero model calls and linked provenance', async () => {
    let generated = 0;
    const memory = {
      id: '55555555-5555-4555-8555-555555555555',
      content_markdown: 'Oldin tekshirilgan javob',
      content_json: { topic: 'mehnat', nextActions: [] },
    };
    const pool = transactionalPool(async (sql) => {
      if (/^BEGIN|^COMMIT|set_config|pg_advisory_xact_lock|UPDATE workspace_ai_threads/.test(sql.trim())) return { rows: [], rowCount: 0 };
      if (/FROM workspaces w/.test(sql)) return { rows: [{ id: workspaceId, role: 'member', tariff_plan: 'platinum', tariff_expires_at: null, deleted_at: null }] };
      if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision: '1', updated_at: null }] };
      if (/FROM workspace_documents d/.test(sql) || /mi\.kind = ANY/.test(sql) || /WITH query AS/.test(sql)) return { rows: [] };
      if (/FROM workspace_memory_items\s+WHERE/.test(sql)) return { rows: [memory] };
      if (/INSERT INTO workspace_ai_threads/.test(sql)) return { rows: [{ id: '66666666-6666-4666-8666-666666666666' }] };
      if (/INSERT INTO workspace_ai_runs/.test(sql)) return { rows: [{ id: '77777777-7777-4777-8777-777777777777' }] };
      if (/INSERT INTO workspace_ai_messages/.test(sql)) return { rows: [], rowCount: 2 };
      throw new Error(`Unexpected query: ${sql.slice(0, 100)}`);
    });
    const service = createWorkspaceAiService({ pool, generateAnswer: async () => { generated++; } });
    const result = await service.ask({ workspaceId, question: 'Ish haqi masalasi', userId: 42 });
    assert.strictEqual(generated, 0);
    assert.strictEqual(result.reused, true);
    assert.strictEqual(result.reply, memory.content_markdown);
    assert.deepStrictEqual(result.usage, { inTokens: 0, outTokens: 0, costUsd: 0 });
    const messageWrite = pool.client.queries.find((item) => /INSERT INTO workspace_ai_messages/.test(item.sql));
    assert.ok(messageWrite.sql.includes('memory_item_id'));
    assert.ok(messageWrite.params.includes(memory.id));
  });

  await test('an already-running identical request returns 202 state without creating an empty thread', async () => {
    let generated = 0;
    const pool = transactionalPool(async (sql) => {
      const trimmed = sql.trim();
      if (/^BEGIN|^COMMIT|set_config|pg_advisory_xact_lock/.test(trimmed)) return { rows: [], rowCount: 0 };
      if (/FROM workspaces w/.test(sql)) return { rows: [{ id: workspaceId, role: 'member', tariff_plan: 'platinum', tariff_expires_at: null, deleted_at: null }] };
      if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision: '1', updated_at: null }] };
      if (/FROM workspace_documents d/.test(sql) || /mi\.kind = ANY/.test(sql) || /WITH query AS/.test(sql)) return { rows: [] };
      if (/FROM workspace_memory_items\s+WHERE/.test(sql)) return { rows: [] };
      if (/UPDATE workspace_ai_runs/.test(sql)) return { rows: [], rowCount: 0 };
      if (/FROM workspace_ai_runs/.test(sql)) return { rows: [{ id: '88888888-8888-4888-8888-888888888888', thread_id: '99999999-9999-4999-8999-999999999999', status: 'running' }] };
      throw new Error(`Unexpected query: ${sql.slice(0, 100)}`);
    });
    const service = createWorkspaceAiService({ pool, generateAnswer: async () => { generated++; } });
    const result = await service.ask({ workspaceId, question: 'Bir xil savol', userId: 42 });
    assert.strictEqual(result.status, 'in_progress');
    assert.strictEqual(generated, 0);
    assert.ok(!pool.client.queries.some((item) => /INSERT INTO workspace_ai_threads/.test(item.sql)));
  });

  await test('a new answer is persisted once, attributed, costed and supersedes stale matching work', async () => {
    const runId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const threadId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const memoryId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    let generated = 0;
    const pool = transactionalPool(async (sql, params) => {
      const trimmed = sql.trim();
      if (/^BEGIN|^COMMIT|set_config|pg_advisory_xact_lock/.test(trimmed)) return { rows: [], rowCount: 0 };
      if (/FROM workspaces w/.test(sql)) return { rows: [{ id: workspaceId, role: 'member', tariff_plan: 'platinum', tariff_expires_at: null, deleted_at: null }] };
      if (/FROM juristai_private\.legal_corpus_state/.test(sql)) return { rows: [{ revision: '1', updated_at: null }] };
      if (/FROM workspace_documents d/.test(sql) || /mi\.kind = ANY/.test(sql) || /WITH query AS/.test(sql)) return { rows: [] };
      if (/SELECT \* FROM workspace_memory_items/.test(sql)) return { rows: [] };
      if (/UPDATE workspace_ai_runs/.test(sql)) return { rows: [], rowCount: 1 };
      if (/FROM workspace_ai_runs/.test(sql)) return { rows: [] };
      if (/INSERT INTO workspace_ai_threads/.test(sql)) return { rows: [{ id: threadId }] };
      if (/INSERT INTO workspace_ai_runs/.test(sql)) return { rows: [{ id: runId }] };
      if (/FROM workspace_ai_messages/.test(sql)) return { rows: [] };
      if (/INSERT INTO workspace_ai_messages/.test(sql) || /UPDATE workspace_ai_threads/.test(sql)) return { rows: [], rowCount: 1 };
      if (/INSERT INTO workspace_memory_items/.test(sql)) {
        return { rows: [{ id: memoryId, source_ai_run_id: runId, content_markdown: 'Yangi javob', content_json: { topic: 'mehnat', nextActions: [] } }] };
      }
      if (/UPDATE workspace_memory_items/.test(sql)) {
        assert.strictEqual(params[2], memoryId);
        assert.strictEqual(typeof params[3], 'string');
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected query: ${sql.slice(0, 100)}`);
    });
    const service = createWorkspaceAiService({
      pool,
      generateAnswer: async () => {
        generated++;
        return {
          reply: 'Yangi javob', provider: 'gpt-5.6-luna', topic: 'mehnat',
          rag: { chunks: 2 }, nextActions: [], citations: [], policyVersions: {},
          usage: { inTokens: 100, outTokens: 20, costUsd: 0.000044 },
        };
      },
    });
    const result = await service.ask({ workspaceId, question: 'Yangi mehnat savoli', userId: 42 });
    assert.strictEqual(generated, 1);
    assert.strictEqual(result.reused, false);
    assert.strictEqual(result.memoryItemId, memoryId);
    assert.strictEqual(result.usage.inTokens, 100);
    assert.ok(pool.client.queries.some((item) => /content_json ->> 'questionHash'/.test(item.sql)));
  });

  console.log('\nworkspace — migrations, RLS and API coverage\n');

  await test('migration runner sees only ordered immutable migration names', async () => {
    const files = await migrationFiles(path.join(__dirname, '..', 'migrations'));
    assert.deepStrictEqual(files, [
      '20260822_001_workspace_core.sql',
      '20260822_002_workspace_rls_realtime_storage.sql',
      '20260822_003_workspace_corpus_revision.sql',
      '20260825_004_workspace_entitlements_chat.sql',
      '20260825_005_workspace_master_owner.sql',
      '20260825_006_workspace_open_invitations.sql',
      '20260825_007_workspace_invitation_membership_guard.sql',
      '20260908_008_workspace_direct_messages.sql',
      '20260925_009_rag_eval.sql',
      '20260925_010_query_indexes.sql',
      '20260925_011_direct_message_update_guard.sql',
      '20260925_012_answer_votes.sql',
      '20261004_013_tariff_periods.sql',
      '20261006_014_test_budget_risk.sql',
      '20261006_015_document_scans.sql',
      '20261007_016_account_credentials.sql',
      '20261021_017_one_time_credits.sql',
      '20261022_018_playbooks.sql',
      '20261028_019_matters.sql',
      '20261028_020_agent_runs.sql',
      '20261028_021_voice_glossary.sql',
      '20261028_022_user_profile.sql',
      '20261028_023_tg_alphabet.sql',
      '20261028_024_sales_agents.sql',
      '20261028_025_workspace_all_paid_plans.sql',
      '20261028_026_client_type.sql',
      '20261028_027_pilot_feedback.sql',
      '20261028_028_interview_recordings.sql',
      '20261029_029_document_library.sql',
      '20261029_030_seal_e2b.sql',
      '20261029_031_agent_invites.sql',
      '20261029_032_seal_workspace.sql',
      '20261029_033_request_text_index.sql',
      '20261029_034_data_access_log.sql',
      '20261030_035_voice_command_events.sql',
      '20261030_036_doc_editor.sql',
      '20261101_037_doc_editor_comments.sql',
      '20261101_038_doc_editor_sharing.sql',
      '20261103_039_doc_editor_analyses.sql',
      '20261103_040_request_close.sql',
      '20261103_041_plenum.sql',
      '20261103_042_act_citator.sql',
      '20261103_043_lex_monitor.sql',
      '20261104_044_user_skills.sql',
      '20261104_045_workspace_library.sql',
      '20261104_046_workspace_kb.sql',
      '20261105_047_matter_portal.sql',
      '20261107_048_matter_messages.sql',
      '20261110_049_matter_client_files.sql',
      '20261110_050_doc_digests.sql',
      '20261204_051_free_daily.sql',
      '20261212_052_doc_editor_confidential.sql',
      '20261216_053_doc_editor_hide_list.sql',
      '20261218_054_bot_master_stats.sql',
      '20261219_055_model_compare_runs.sql',
      '20261222_056_security_audit_runs.sql',
      '20261225_057_voice_command_button.sql',
      '20261226_058_agenda.sql',
    ]);
    assert.strictEqual(stripOuterTransaction('BEGIN;\nSELECT 1;\nCOMMIT;'), 'SELECT 1;');
  });

  await test('all Workspace tables have RLS and authenticated policies', () => {
    const core = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260822_001_workspace_core.sql'), 'utf8');
    const security = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260822_002_workspace_rls_realtime_storage.sql'), 'utf8');
    const tables = [...core.matchAll(/CREATE TABLE public\.(workspace_[a-z_]+|workspaces)\s*\(/g)].map((m) => m[1]);
    assert.strictEqual(tables.length, 21);
    for (const table of tables) {
      assert.ok(security.includes(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`), `${table} has no RLS`);
    }
    assert.ok(security.includes("lower(COALESCE(a.tariff_plan, '')) = 'platinum'") || core.includes("lower(COALESCE(a.tariff_plan, '')) = 'platinum'"));
    assert.ok(security.includes("bucket_id = 'workspace-documents'"));
    assert.ok(security.includes("pubname = 'supabase_realtime'"));
    assert.ok(security.includes('ON realtime.messages FOR SELECT TO authenticated'));
    assert.ok(security.includes('ON realtime.messages FOR INSERT TO authenticated'));
    assert.ok(security.includes("realtime.messages.extension = 'presence'"));
    assert.ok(security.includes('realtime_topic_workspace_id'));
    assert.ok(security.includes('GRANT SELECT ON TABLE'));
    assert.ok(!security.includes('GRANT SELECT, INSERT ON public.workspace_document_files'));
    assert.ok(!security.includes('watchers_insert_writer_or_self'), 'Viewer must remain read-only');
    assert.ok(core.includes('ON DELETE SET NULL (source_ai_run_id)'));
    assert.ok(core.includes('REFERENCES public.workspace_ai_runs(workspace_id, id)'));
    assert.ok(core.includes('REFERENCES public.workspace_document_versions(workspace_id, id)'));
    const corpusRevision = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260822_003_workspace_corpus_revision.sql'), 'utf8');
    assert.ok(corpusRevision.includes('legal_corpus_state'));
    assert.ok(corpusRevision.includes('FOR EACH STATEMENT'));
    assert.ok(corpusRevision.includes('last_transaction'));
    const masterOwner = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260825_005_workspace_master_owner.sql'), 'utf8');
    assert.ok(masterOwner.includes("a.role IN ('user', 'master')"));
    assert.ok(masterOwner.includes("lower(COALESCE(a.tariff_plan, '')) = 'platinum'"));
    const openInvitations = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260825_006_workspace_open_invitations.sql'), 'utf8');
    assert.ok(openInvitations.includes('num_nonnulls(target_email, target_username) <= 1'));
    assert.ok(openInvitations.includes('(NEW.target_email IS NULL AND NEW.target_username IS NULL)'));
    const invitationGuard = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260825_007_workspace_invitation_membership_guard.sql'), 'utf8');
    assert.ok(invitationGuard.includes('Account is already a workspace member'));
    assert.ok(invitationGuard.includes('wm.workspace_id = NEW.workspace_id'));
  });

  await test('direct messages are readable only by the two people on the row', () => {
    const dm = fs.readFileSync(path.join(__dirname, '..', 'migrations', '20260908_008_workspace_direct_messages.sql'), 'utf8');
    assert.ok(dm.includes('CREATE TABLE IF NOT EXISTS public.workspace_direct_messages'));
    assert.ok(dm.includes('ALTER TABLE public.workspace_direct_messages ENABLE ROW LEVEL SECURITY;'));
    // Both parties read; nobody else on the team does, however senior.
    assert.ok(dm.includes('juristai_private.current_app_user_id() IN (sender_id, recipient_id)'));
    assert.ok(dm.includes('ON public.workspace_direct_messages FOR SELECT TO authenticated'));
    // You write as yourself, to a member of this workspace, and never to
    // yourself, and only while the workspace is open for writing.
    assert.ok(dm.includes('sender_id = juristai_private.current_app_user_id()'));
    assert.ok(dm.includes('juristai_private.is_workspace_member_of(workspace_id, recipient_id)'));
    assert.ok(dm.includes('juristai_private.can_write_workspace(workspace_id)'));
    assert.ok(dm.includes('CHECK (sender_id <> recipient_id)'));
    // A read receipt is an UPDATE, so Realtime needs the whole old row to test
    // the SELECT policy against.
    assert.ok(dm.includes('REPLICA IDENTITY FULL'));
    assert.ok(dm.includes("tablename = 'workspace_direct_messages'"));
    assert.ok(dm.includes('ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_direct_messages;'));
    assert.ok(dm.includes('GRANT SELECT, INSERT, UPDATE ON public.workspace_direct_messages TO authenticated;'));
    // The membership helper must not be readable by the anonymous role.
    assert.ok(dm.includes('REVOKE ALL ON FUNCTION juristai_private.is_workspace_member_of(uuid, integer) FROM PUBLIC;'));
  });

  await test('direct-message routes are scoped to the workspace and to the sender', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'workspace', 'routes.js'), 'utf8');
    for (const endpoint of [
      "router.get('/workspaces/:workspaceId/direct-threads'",
      "router.get('/workspaces/:workspaceId/direct-messages/:memberId'",
      "router.post('/workspaces/:workspaceId/direct-messages/:memberId'",
      "router.patch('/workspaces/:workspaceId/direct-messages/:memberId/read'",
    ]) assert.ok(routes.includes(endpoint), `missing route ${endpoint}`);
    // Sending needs the same role the room chat needs; reading does not.
    assert.ok(routes.includes('await requireCounterpart(db, workspaceId, userId, memberId);'));
    // The sender is the session, never a field the caller supplies.
    assert.ok(routes.includes('[workspaceId, userId, memberId, sealing.sealText(body, sealing.aad.dm(workspaceId))]'), 'the body sealed (E5)');
    assert.ok(!routes.includes('req.body.senderId'));
    // Only the recipient's own rows are marked read.
    assert.ok(routes.includes('WHERE workspace_id=$1 AND recipient_id=$2 AND sender_id=$3'));
    assert.ok(routes.includes('O‘zingizga shaxsiy xabar yozib bo‘lmaydi'));
  });

  await test('the private pane reads the API rather than fixtures', () => {
    const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ai-dashboard.js'), 'utf8');
    const data = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'ai-dashboard-data.js'), 'utf8');
    assert.ok(!/privMsgs\s*:/.test(data), 'the demo private thread must be gone');
    assert.ok(!/groupMsgs\s*:/.test(data), 'the demo group thread must be gone');
    assert.ok(client.includes("'/direct-threads'"));
    assert.ok(client.includes("'/direct-messages/'"));
    assert.ok(client.includes("table: 'workspace_direct_messages'"));
    // Opening the section is what reads a thread, not loading the page.
    assert.ok(client.includes("if (state.tab !== 'chat') return Promise.resolve();"));
    // A Viewer may read both threads and write to neither.
    assert.ok(client.includes("live.workspace.role !== 'viewer'"));
  });

  await test('Phase 1 routes and fatal migration guard are mounted without legacy FK rewrites', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'workspace', 'routes.js'), 'utf8');
    const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'api', 'server.js'), 'utf8');
    for (const endpoint of [
      '/workspaces', '/invitations', '/tasks', '/timeline', '/comments', '/links',
      '/documents', '/versions', '/assistant/ask', '/assistant/runs', '/memory',
      '/document-uploads', '/document-download-url',
      '/workspace-realtime/token',
      '/workspace-account/email/verify',
    ]) assert.ok(routes.includes(endpoint), `missing route ${endpoint}`);
    assert.ok(server.includes('runVersionedMigrations(pool)'));
    assert.ok(server.includes('mountWorkspaceRoutes(app'));
    assert.ok(server.includes('email_verification_source'));
    assert.ok(server.includes('emailWasVerified'));
    assert.ok(server.includes("emailWasVerified = storedCode.channel === 'email'"));
    assert.ok(!server.includes('!!(cleanEmail)'));
    assert.ok(!server.includes('Drop ALL FK constraints referencing admins'));
    assert.ok(!server.includes('WHERE con.contype = \'f\' AND ref.relname = \'admins\''));
  });

  await test('Workspace frontend replaces Jamoa and keeps live collaboration client-side', () => {
    const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
    const frontend = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'workspace.js'), 'utf8');
    const styles = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'workspace.css'), 'utf8');
    const redesignStyles = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'redesign-v2.css'), 'utf8');
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'workspace', 'routes.js'), 'utf8');
    assert.ok(dashboard.includes('id="workspaceApp"'));
    assert.ok(dashboard.includes('./js/workspace.js'));
    // The bottom-bar label carries db-tab-label and a data-r hook since the
    // dashboard shell redesign; match the label, not its exact attributes.
    assert.ok(/<span class="tab-label[^"]*"[^>]*>Workspace<\/span>/.test(dashboard), 'the bottom bar keeps a Workspace tab');
    assert.ok(dashboard.includes("hasPendingWorkspaceInvite ? 'jamoa'"), 'pending invitations must resume in Workspace after login');
    assert.ok(frontend.includes("channel.on('postgres_changes'"));
    assert.ok(frontend.includes("channel.on('presence'"));
    assert.ok(frontend.includes("apiForm('/workspaces/'+state.workspace.id+'/document-uploads'"));
    assert.ok(frontend.includes("'/document-download-url'"));
    assert.ok(!frontend.includes("storage.from('workspace-documents').upload"), 'file upload must not depend on Realtime setup');
    assert.ok(routes.includes('uploadWorkspaceObject(objectPath'));
    assert.ok(routes.includes('createWorkspaceDownloadUrl(objectPath'));
    assert.ok(frontend.includes('var COPY = {'));
    assert.ok(frontend.includes('uz: {') && frontend.includes('ru: {') && frontend.includes('en: {'));
    assert.ok(!frontend.includes('setInterval('), 'Workspace live sync must not poll');
    assert.ok(styles.includes('[data-theme="dark"] .workspace-app'));
    assert.ok(styles.includes('.ws-save-bar { position: static;'), 'task actions must not cover following sections');
    // The canvas heads each timeline row with the matter over the person who
    // carries it; the title wraps and the name is the part that must not run
    // past its column.
    // The owner line is ws-tl-whoname since the ai-dashboard layout; its
    // ellipsis lives in dashboard.css with the rest of the canvas row styles.
    const dashboardStyles = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'dashboard.css'), 'utf8');
    assert.ok(frontend.includes('ws-tl-whoname'), 'timeline rows need an ellipsis boundary on the owner');
    assert.ok(/\.ws-tl-whoname\s*\{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/.test(dashboardStyles),
      'the owner name truncates instead of running past its column');
    assert.ok(frontend.includes('matterAndOwner'), 'the timeline column is labelled as the canvas labels it');
    assert.ok(styles.includes('appearance: none;'), 'Workspace selects should use the shared dropdown treatment');
    assert.ok(frontend.includes('function enhanceDropdowns(scope)'), 'all Workspace selects need custom dropdown enhancement');
    assert.ok(frontend.includes("optionButton.dataset.action = 'dropdown-option'"), 'custom dropdowns need selectable options');
    assert.ok(styles.includes('.ws-dropdown-menu {'), 'custom dropdown menus need dashboard-native styling');
    assert.ok(styles.includes('.ws-native-select {'), 'native select popovers must stay visually hidden');
    assert.ok(!frontend.includes('onclick="event.stopPropagation()"'), 'modal controls must keep delegated click handling');
    assert.ok(styles.includes('.ws-task-row { width: 100%; min-width: 0;'), 'task rows must span the same grid width as their list header');
    assert.ok(frontend.includes("day: 'Kunlik'"), 'Uzbek timeline controls need the daily zoom label');
    assert.ok(frontend.includes("['day','week','month','quarter']"), 'timeline must expose all four zoom levels');
    assert.ok(frontend.includes(`data-from-key="task:'+esc(task.id)+'" data-to-key="member:`), 'each task matter must link directly to its assigned members');
    assert.ok(frontend.includes('function updateGraphEdges(stage)'), 'graph links must be recalculated while nodes move');
    // The spec's connector: card bottom centre to avatar top centre, both
    // control points on the vertical midpoint.
    assert.ok(frontend.includes('function matterCordPath(card, member)'), 'cords must use the one connector the design specifies');
    assert.ok(frontend.includes("'M'+x1+','+y1+' C'+x1+','+mid+' '+x2+','+mid+' '+x2+','+y2"), 'the curve is a symmetric S through the vertical midpoint');
    assert.ok(!frontend.includes('graphConnector'), 'the edge-anchored connector is gone');
    // The canvas's row is the title over 'owner · tag · deadline', with the
    // status and the AI control at the end. The description it has no line for
    // stays on the task itself.
    // The list row is the canvas's <article class="ws-matter">: title, then
    // owner · tag · deadline, then the state and the AI control.
    assert.ok(frontend.includes('<article class="ws-matter" data-action="open-task"'), 'the list row must be the one the canvas draws');
    assert.ok(frontend.includes("var dueColor=due.tone==='overdue'?'var(--danger)'"), 'the deadline carries its own colour');
    assert.ok(frontend.includes("color:'+dueColor+'"), 'the deadline colour is applied to the deadline itself');
    assert.ok(frontend.includes('ws-matter-ask'), 'each row opens Workspace AI on its matter');
    assert.ok(frontend.includes('renderWorkloadPanel'), 'the list view carries who is carrying how much');
    // The canvas moves a matter's people with it, not behind it: the 50ms
    // position-history trail was replaced by a fixed offset, and the drop now
    // separates every node rather than only matter from matter.
    assert.ok(!frontend.includes('GRAPH_FOLLOW_LAG_MS'), 'graph followers must track the card, not trail it');
    assert.ok(frontend.includes('function separateGraphNodes(stage, fixed, options)'), 'a drop must leave nothing on the stage overlapping');
    // A drag offsets the constellation with a transform and redraws the cords
    // from remembered coordinates: writing left/top and measuring every node
    // back out of the document costs a layout per node per frame.
    assert.ok(frontend.includes('function graphAnchorSnapshot(stage)'), 'cords must be redrawn without measuring the board again');
    assert.ok(frontend.includes('translate(-50%, -50%) translate3d('), 'a drag must not lay the page out on every move');
    // Releasing eases the board into its new arrangement instead of snapping.
    assert.ok(frontend.includes('function settleGraphNodes(stage, targets, snapshot)'), 'the board must settle rather than jump');
    // A graph drawn while its tab is hidden is laid out against a stage with
    // no width; clamping into that stacks every node on the left edge.
    assert.ok(frontend.includes('if(width<200||height<100)return null;'), 'separation must not run on an unmeasured stage');
    assert.ok(frontend.includes('function graphMeasured()'), 'the graph must be drawn again once it has a real width');
    assert.ok(frontend.includes("data-layout-viewport="), 'the stage records the width it was laid out for');
    assert.ok(frontend.includes('GRAPH_SETTLE_MS=220'));
    assert.ok(frontend.includes("matchMedia('(prefers-reduced-motion: reduce)')"), 'the settle must honour the OS motion setting');
    assert.ok(!frontend.includes('graphNodeCenter(stage,node)') || frontend.includes('function updateGraphEdges(stage)'), 'the settled board may still measure once');
    // Drawing the board untangles it too, not only moving a card.
    assert.ok(frontend.includes('separateGraphNodes(root.querySelector('+String.fromCharCode(39)+'.ws-graph-stage'+String.fromCharCode(39)+'))'), 'the first paint must separate the board as well');
    assert.ok(frontend.includes('GRAPH_SEPARATION_GAP=12'), 'the canvas separates nodes by 12px');
    assert.ok(frontend.includes('GRAPH_CARD_W=168,GRAPH_CARD_H=158'), 'the matter card is the 168x158 the canvas draws');
    // The spec's band: cards at y=14, avatars at y=198, gutters 14 inside a
    // group and 46 between groups, tightening twice before the band wraps.
    assert.ok(frontend.includes('var edge=10,gap=14,groupGap=46;'), 'the band uses the spec gutters');
    assert.ok(frontend.includes('var cardTop=14,nodeTop=cardTop+GRAPH_CARD_H+56;'), 'cards sit at 14 and avatars at 228');
    assert.ok(frontend.includes("if(!fits(gap,groupGap)){gap=10;groupGap=30;}"), 'gutters tighten before wrapping');
    assert.ok(frontend.includes(String.fromCharCode(34)+'5 5'+String.fromCharCode(34)) && frontend.includes('stroke-dasharray='), 'cords carry the spec stroke on the path itself');
    // One matter, one owner, one cord — not a mesh to every related member.
    assert.ok(frontend.includes('ownerOf[String(task.id)]=related.length?related[0]:null;'), 'a matter has one owner');
    assert.ok(frontend.includes('ws-graph-ask'), 'the matter card carries the control that opens Workspace AI on it');
    assert.ok(styles.includes('.ws-graph-matter-foot'), 'the card footer carries the milestone and document pills');
    assert.ok(styles.includes('scrollbar-width: none;'), 'graph scrolling must remain usable without visible scrollbars');
    assert.ok(styles.includes('#tabJamoa::before'), 'Workspace containers and their pseudo-elements must stay transparent');
    assert.ok(frontend.includes("COPY.uz.dateFormat = 'kk.oo.yyyy'"), 'Workspace dates need the Uzbek numeric format');
    assert.ok(frontend.includes('function datePickerField('), 'Workspace date fields need the shared custom date picker');
    assert.ok(styles.includes('.ws-date-menu {'), 'Workspace date popovers need dashboard-native styling');
    assert.ok(!frontend.includes('type="date"'), 'browser-localized native date popovers must not be used');
    assert.ok(frontend.includes("document.body.classList.toggle('workspace-chat-open'"), 'open team chat must reserve space for the bottom navigation');
    assert.ok(styles.includes('.ws-workspace-layout.chat-open .ws-filters'), 'chat-open filters need their own responsive row');
    assert.ok(styles.includes('white-space: nowrap; cursor: pointer;'), 'view labels must not wrap when chat is open');
    assert.ok(redesignStyles.includes('body.workspace-chat-open .bottom-tab-bar'), 'open chat must move or hide the redesigned bottom navigation');

    const invitePage = fs.readFileSync(path.join(__dirname, '..', 'public', 'workspace-invite.html'), 'utf8');
    assert.ok(invitePage.includes('Ushbu hisob bilan qo‘shilish'), 'invite acceptance must require explicit account confirmation');
    assert.ok(invitePage.includes('Boshqa hisob bilan kirish'), 'invitees must be able to switch accounts before acceptance');
    assert.ok(!invitePage.includes("return request('/api/workspace-invitations/'+encodeURIComponent(token)+'/accept"), 'invite inspection must not auto-accept a bearer link');
    assert.ok(routes.includes('workspace_already_member'), 'the API must reject invitations accepted by existing members');
    assert.ok(routes.includes('acceptingAccount'), 'invite inspection must identify the currently authenticated account');
    assert.ok(routes.includes("zoomLevels: ['day', 'week', 'month', 'quarter']"), 'timeline API must advertise daily zoom');
    assert.ok(frontend.includes('workspace-ai-next-action'), 'Workspace AI must expose the main legal next-step flow');
    assert.ok(frontend.includes("api('POST','/jurist-feedback'"), 'Workspace AI must use the platform feedback loop');
    assert.ok(frontend.includes("data-action=\"ai-thread\""), 'Workspace AI must expose shared conversation history');
    assert.ok(frontend.includes('downloadAiAnswer'), 'Workspace AI answers must keep the platform download action');
    assert.ok(routes.includes('LEFT JOIN workspace_memory_items mi'), 'loaded Workspace AI history must restore saved answer metadata');
    assert.ok(dashboard.includes('sourceAiRunId: continuation.sourceAiRunId || null'), 'generated next-step documents must link back to their Workspace AI run');
  });

  await test('generated Workspace documents preserve their source AI run in version one', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'workspace', 'routes.js'), 'utf8');
    assert.ok(routes.includes("req.body.sourceAiRunId ? uuid(req.body.sourceAiRunId, 'sourceAiRunId') : null"));
    assert.ok(routes.includes('(workspace_id,document_id,version_number,content_text,content_json,source_ai_run_id,created_by)'));
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  if (failed) process.exitCode = 1;
})();
