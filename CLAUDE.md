# JuristAI — notes for Claude Code

JuristAI is an Uzbek legal assistant: a Telegram bot plus the juristai.uz web
app (new app at `/app/`, master admin at `/app/#/boshqaruv`; the old
`dashboard.html` is still served). The repository is `bakhrumski/dictum-legal-bot` (the name predates the
brand). One Node process runs both: `index.js` loads `src/api/server.js`, which
starts Express and the bot.

The owner writes in Uzbek; answer in Uzbek unless asked otherwise.

## Working agreement

- **Branches and services (since 2026-10-20, owner's decision):**
  - `staging` → Render service **"juristai-staging"**, which now serves
    **juristai.uz** (the new design: landing + `/app/`). Database: Supabase
    `juristai-staging-pro` (it started as a copy of production and is now the
    live database). The Telegram bots run here too. **A push to `staging` is
    a release** to juristai.uz.
  - `main` → Render service **"JuristAI"** (the old design, no custom domain,
    the old production database). It lags behind `staging` and is brought up
    to date only by a `staging` → `main` PR. It must not run the same
    Telegram bot token as "juristai-staging" (two pollers get 409 Conflict).
- **After every push, check whether the branch has an open PR.** If it has
  none, open one and give the link. A push without a visible PR has been
  missed more than once; do not assume.
- **What may go live on `staging` is split by what the change touches:**
  - Frontend only (`public/**` — HTML, CSS, client JS, images, fonts, media):
    push or merge to `staging` yourself once verified, then report it.
  - Anything else — `src/**`, `migrations/**`, `scripts/**`, auth, payments,
    tariffs, database, `package.json`, config, tests, docs: work on a branch,
    open a PR into `staging` and **ask before merging**. The answer pipeline
    (`/api/legal-chat`) is not changed without the owner's consent.
  - `staging` → `main` PRs: **ask before merging**.
- The live database is read-only for Claude: queries only, no writes.
- If the branch's PR has already been merged, restart the branch from
  `origin/staging` (or `origin/main` for a `main` PR) before new work; never
  stack commits on merged history.
- Verify visual work in a real browser at desktop and phone widths (~390px)
  before calling it done. Report what was checked, and say plainly what was
  not (e.g. no real iPhone available — Safari behaviour was simulated).
- The owner's design rules for the new app: no coloured left-stripe cards;
  a coloured text background only in light blue.
- **Every change must make something easier for a real person** (owner,
  2026-10-30, "har bir promptda inobatga olishing kerak"): a client, a
  lawyer, an agent or the owner must get fewer steps, less time, less risk
  or less to read. Before building, say who gains what and how; when a
  request (or a stage of a design) would only add a link to what the person
  can already reach, or a feature nobody will feel, say so plainly and
  propose the version that removes the real step. Report the gain with
  every change, not only what was built. (Lesson: V5 answered "hujjatlarimni
  och" in Telegram with a link to the site - the person still had to leave
  the bot; the useful version shows the documents in the bot itself.)

## Commands

```bash
npm start                 # server + bot (needs .env; see below)
npm test                  # core suite: phase1 + rag-search — must pass
npm run test:workspace    # Workspace API + frontend contract
npm run test:all          # broad suite
```

There is no linter. Cloud sessions get `node_modules` from the SessionStart
hook in `.claude/hooks/session-start.sh`.

Known state of the suites (Sept 2026):
- `npm test` passes (58 + 5).
- `tests/authz-matrix.test.js` needs a running server on :3000 and aborts
  otherwise — expected, not a regression.
- `tests/provider-resilience.test.js` and `tests/legal-regressions.test.js`
  (A-H, 2026-10-04 retest) use stub providers only; no real cost.
- `tests/workspace-phase1.test.js` passes. It asserts exact code strings
  from the Workspace frontend, so a redesign that renames a class will fail
  it; update the assertion to the current design rather than reverting the
  code.

## Roadmap

- **Legora darajasi (2026-10-27, owner: "oxirgi bosqichga olib borishimiz
  kerak"):** `docs/roadmap/legora-darajasi.md` is the single list of stages
  and PRs. Tick it and add a journal line with every merge. The current
  design is `docs/design/matter-va-agent-runs.md` (Matter, `agent_runs`, the
  planner agent); no code starts until the owner answers its section 8.
  Adaptive account and self-improvement (2026-10-28, owner): design
  `docs/design/adaptiv-akkaunt.md` (draft) - personal adaptation (profile
  from text-free signals, visible and editable, matter facts the person
  confirmed) apart from platform improvement (only through a lawyer queue
  and the reviewed evaluation set); sources and the claim guard never
  adapt, no fine-tuning on user data. Accepted (#509); the owner's answers
  are in its section 9. PR A1 (2026-10-28): migration 022 (`user_signals`,
  `user_profile`), `src/adaptive/profile.js` - a signal is a code only
  (area, lex.uz act id + title, script, lang, service, built-in playbook
  key), never the text of a question, answer or document; recorded after a
  web-chat reply is sent (`answerRecorder` on `/api/legal-chat`; the route
  only sets `res.locals.answerTopic`), after a delivered Telegram answer to a
  linked account, and when an agent run ends done; the profile is computed
  with no AI (half-life 60 days, signals kept `USER_SIGNALS_DAYS` 180,
  `manual` wins, `paused` records nothing, `ADAPTIVE=off`); account deletion
  removes it. PR A2 (2026-10-28): `src/adaptive/routes.js` - GET/PUT
  `/api/adaptive/profile` (`manual`: answerLength, script, hidden areas /
  acts, partyRoles from a fixed role list - the side is only ever set by
  the person), `POST .../pause`, `POST .../clear`, `GET /api/adaptive/signals`
  (own codes, newest first); page `#/moslashish` (`public/app/adaptive.js`,
  a tile on Hisob). `effectiveOf` drops hidden items and puts what the person
  set on top. Nothing uses the profile yet (A3 UI, A6/A7 answer and search later).
- **Focus before sales (2026-12-04, owner):** two products are sold - the
  document editor and the AI chat. Design `docs/design/fokus-2-mahsulot.md`
  (accepted; the owner's answers in its section 10). Order: B1 (the bot's
  free daily question: 1 a day for a channel subscriber, at most $1 of AI a
  user a month) -> F1 (home page two doors, one right panel in the editor,
  every finding marked at once; frontend only) -> F2 (a lex.uz norm and its
  status under every remark, no score, parties and requisites never sent,
  free re-check for 7 days) -> F3 (translation uz / ru / en and the
  two-column bilingual document) -> F4 (adaptation: formatting only, with
  no AI; content never changes by itself) -> F5 (Word gaps, by demand).
  The editor stays free; AI actions are metered as "hujjat" and "savol".
  Prices do not change until unit costs are measured. Payment (Click /
  Payme) is not connected.

## Layout

- `src/api/server.js` — Express app and most routes.
- `src/bot/` — Telegram bot. `src/agents/` — agent flows.
  Both bots talk to Telegram through `src/bot/telegram-client.js` (2026-12-17):
  node-telegram-bot-api 2.x is a rewrite with no 0.x API, so this file keeps
  the 0.x calls the code makes (sendMessage(chatId, text, opts), onText,
  processUpdate, startPolling, getFileLink, sendDocument(chatId, file, opts,
  fileOpts), ...) on 2.x's `Api` and `longPoll`, and keeps 0.x's error shape
  ("ETELEGRAM: 400 Bad Request: ..."). Add a missing 0.x method there, never
  require 'node-telegram-bot-api' elsewhere. `tests/telegram-client.test.js`.
- `src/rag/` — legal corpus ingest and hybrid search (lex.uz).
  `src/rag/legal-claim-guard.js` checks every legal answer (Telegram, web
  chat, Workspace) before it is sent: a term, amount, percentage or rate
  must be in the cited source text and confirmed by a verifier for that
  situation and those parties, else it is withheld and named; a verifier
  that fails leaves claims unverified, never passed. Since 2026-10-04 it also
  checks what an article is cited FOR (a basis the source contradicts, or an
  article not in context, is withheld), never lets "not found in the searched
  sources" read as "not in the law", and removes empty headings / cuts a
  truncated answer to its last full sentence. `citationCheck` is the format
  check only; `semanticCheck` is the guard's verdict.
  `src/rag/document-explain.js` (2026-10-07) is the document explanation:
  text PDFs carry `[Sahifa n]` marks (never billed, `contentChars`), the
  long-document digest (shared with opinion and chat) keeps attribution,
  qualifiers, exceptions and recommendation authors and names parts it could
  not read, and the answer is checked with no AI call for figures, dates,
  pages and clauses not in the source (mechanical only: never meaning or
  legal correctness, and every answer says so). Page marks never move a
  unit or a threshold (contentChars) but stay in the provider input and its
  cost. A document not read whole (a digest part failed or was cut) is not
  the service: explanation, opinion and chat analysis are marked partial at
  the top and their units released; a whole reading whose answer was cut is
  marked partial and paid. The "AI izohi" is held to the same rules and is
  optional (an empty or placeholder note is not shown). The mechanical check
  removes nothing: the main text and the AI note are checked by the same
  criteria (figures, dates, pages, clauses, and status / consequence /
  ranking / "now" phrases the source does not use, unless denied,
  conditional or a synonym of the source's word) and flagged "check by hand
  against the source" - a missing word is never proof of an error, and no
  section is shown as verified (`check.verified` is always false).
  Long documents (2026-10-07, after a 51 398-char DOCX had all 5 digest parts
  stop at the 1 600-token cap): parts of 8 000 chars (grown only so 13 cover
  120 000), a compact one-line-per-item digest, the cap unchanged; a part cut
  at the cap is re-read once in halves within `DIGEST_LIMITS` (4 extra calls,
  75 s, 8 at a time); a part still cut is not used at all (not even its
  fragment) and is named; no part read whole -> no final call, 422
  `DOCUMENT_NOT_READ`, units released (explanation, opinion, chat
  analysis). Ledger: stage `document_digest` vs `document`, `finish_reason`,
  `truncated`, `call_detail`, `ai_requests.doc_coverage` (coverage is
  technical: all_read / some_excluded / none_read, `not_recorded` when the
  column is missing - never "complete"; the writers drop a column they
  cannot write rather than lose a row). The request budget is atomic under
  parallel calls: a call slot and its cost (bound, else the list-price
  `planUsd`) are taken in the same step as the check; a call with neither
  is limited by count only, so `AI_REQUEST_MAX_COST_USD` is not a hard
  dollar cap (VoiceLab credits unconfirmed). Past `AI_REQUEST_MAX_MS` no
  call starts; running calls finish and are written.
  Scope (2026-10-08, the #421 live run lost "including X", "declared and
  unpaid", criteria, a condition precedent, cumulative remedies and
  contradictory clauses): the digest and final prompts keep scope words,
  conditions precedent, a defined term's criteria and every remedy of one
  breach; `scopeLines` picks the document's own lines with scope words (no
  AI, max 25) and `conflictCandidates` finds same-matter sentences with
  different figures across the whole document (no AI) - both go to the
  final call as input only, with the list's limit stated (candidates,
  selected, not fitted, shortened); scope words the answer drops are
  flagged. The stage `trace` (digest, scope lines, raw answer) is returned
  only on `trace: true` to an account that is master in the database, with
  `no-store`, never logged or stored (dashboard: the master-only "🔬
  Diagnostika" toggle under the attached document, then "JSON yuklab olish";
  kept in the tab's memory only; `window.__JAI_TRACE = true` still works);
  `scripts/explain-trace.js` reports word-for-word presence per stage -
  never that meaning was kept or lost.
  Relations (2026-10-08, the #422 live run moved periods, conditions and
  statuses to other acts): `src/rag/clause-relations.js`, no AI, warning
  only - a period or date tied to another act, an act denied/done where
  the source says otherwise (filing is not registration), reversed order,
  "or" for "and", possible damage stated as caused, a definition's
  threshold as a penalty, a defined term missing criteria; the digest line
  is `<clause> | <who> → <act> | shart: | muddat: | istisno: | oqibat:`,
  and the trace script reports per key clause which relation slots each
  stage keeps. The key-line list (max 40 lines, still 6 000 chars) also
  takes relation lines and sends a line the model already has word for
  word as a reference (`[matnda]` / `[dayjestda]`), not a repeat. A denial
  or an "if" counts only for its own claim (a period, amount or act inside a
  conditional is still checked; only the condition itself is hypothetical);
  results on the synthetic `evalSet` (`scripts/explain-relations-eval.js`)
  hold for that set only. Digest fit: parts cut at a clause start, the
  overlap marked `[KONTEKST]`, and a part predicted (no AI, uncalibrated,
  `predictedTokens` in the ledger detail) at or over the cap read as halves
  from the start within the same `maxExtraCalls`. A trace carries the
  page's `traceTag`, the `requestId` and the document's sha256; the page
  drops an old trace on a new chat, session, file or switch-off
  (`createVerifyMaster` is the one database check). Clauses are joined
  as repeats only when nothing but their list number differs
  (`repeatKey`); a part may run on to its line end (<= 5%, never one more
  chunk), and a clause still cut between parts makes coverage
  `read_with_splits` (never `all_read`), named in the digest text.
  DOCX tables (2026-10-08, `src/ocr/docx-text.js`): read row by row with
  system markup (`⟦Jadval N · M-qator⟧`, `⟨header⟩`, `⟨↑ …⟩`, `⟨bo'sh⟩`),
  falling back to mammoth if any text would be lost; the markup is never
  billed (`contentChars` strips it, the server signs its own measure into
  the doc ticket as `chars`, `billableChars` uses it; without a ticket the
  markup counts). Digest -> answer signals, two periods for one matter,
  "may" stated as "must" and a table value on another row are mechanical
  signals only (they flag, they do not correct; two periods are a mismatch
  candidate, never a confirmed contradiction); the ticket binds the size to
  the exact text (sha256) - another text is re-measured; when the table
  reader misses a word, mammoth's text is used and the tables are reported
  `lost` (extract `tableStructure`, ticket, `coverage.tables`, a note under
  the answer); a row reading is never called proof of correct cells;
  contradiction candidates need the same object, role,
  base, act and stage; `[Qism n/m]` labels are not figures.
  Second live run (2026-10-09): digest parts are sized by predicted OUTPUT
  tokens (500 + 1.2 per word, fitted to that run's uncut calls, cut calls as
  lower bounds only; uncalibrated) to 75 % of the cap; a document that needs
  more than 13 parts, or a part still at the cap, is `density.fit 'over'` -
  limits never grow to fit. Cut parts are re-read by an uncalibrated
  priority (referred annex/table, rows, figures), each decision in
  `coverage.reread`. DOCX fallback causes are read from the XML (codes to
  ticket/coverage; the words to a DB master only, `no-store`;
  `scripts/docx-table-check.js` runs locally). The word check counts a
  word that differs only by a space or a line break (mammoth drops `w:br`:
  "shartnomaga1-ilova") as `separatorOnly`, not lost - only when the other
  side holds the same letters and digits as neighbouring spare words; any
  other word, number or repetition missing still sends the text to mammoth. Digest -> answer and period
  checks compare only the answer sentence on the same clause; a weak match
  is "mos band aniqlanmadi", never a change. Key lines carry a source id
  bound to the document (`[S12·a3f9]`, src/rag/source-quotes.js): the server
  quotes the document's own sentence (found verbatim, never a digest line)
  under the model's sentence, refuses ids it did not issue, and runs the
  mechanical checks on the model's words without the quotes - a quote is not
  a check of the explanation; no extra AI call. A bracket may list ids or a
  range (`[S1·k, S2·k]`, `[S3·k – S9·k]`, opened id by id, a range over
  `RANGE_MAX` named, never dropped); only system ids leave the figure check;
  a table-row source is the whole row with headers and empty/merged cells;
  `check.quotes.usage` lists issued / used / repeated / refused /
  unprocessed / unused ids and the page adds `quotesOpened` to the trace. Quality is unconfirmed until the lawyer-reviewed
  benchmark (`docs/quality/explain-benchmark.md`) runs.
  Evaluation-only runners (never loaded by the server; dry run, no network
  by default): `scripts/explain-ab.js` (#430, digest vs full text) and
  `scripts/provider-eval.js` (2026-10-11: comet + DeepSeek, GLM, Kimi, Qwen
  on 3 synthetic documents, `docs/quality/provider-eval-plan.md`; `--task
  opinion` runs the legal opinion prompt, which lives in
  `src/rag/legal-opinion.js` shared with the route, with an empty KONTEKST); both
  share one budget module (`scripts/lib/eval-budget.js`). Live needs the
  owner's confirmation file and approval of the run sha.
  The explanation's final call goes to DeepSeek `deepseek-flash` with a
  6 000-token cap, then GPT-6 Luna at 8 000, then Gemini
  (`src/ai/explain-router.js`; `EXPLAIN_PROVIDER=default` for the lane
  routing below).
  Live lex.uz search runs a second, bounded round (2026-10-13,
  `LEX_FOLLOWUP` weak / always / off): one cheap call reads what round one
  found and names up to 4 missing acts as lex.uz terms (never a number
  alone, never another site), searched within `LEX_FOLLOWUP_MAX_MS`; any
  failure keeps round one.
  Every lex.uz round has a deadline (2026-10-22, after a Telegram answer
  used ~29 s of AI calls and still reached the 120 s limit before its claim
  check): the request's time (`AI_REQUEST_MAX_MS`) minus
  `LEX_ANSWER_RESERVE_MS` (60 s) for the answer and its checks; no shorter
  cap unless `LEX_LIVE_MAX_MS` is set (owner: answer quality before speed);
  one page is waited for at most `LEX_FETCH_MAX_MS` (30 s); a search past
  the deadline returns what it found. Other `searchLexUz` callers pass no
  deadline and are unchanged.
  Queries (2026-10-22: one question ran 18 searches, 13 found nothing):
  lex.uz finds 2-3 words near each other in the law's word forms and lists
  the newest acts first. The plan searches the question's terms three at a
  time with negative/progressive verbs as verbal nouns (`nominalizeVerb`:
  "bajarmadi" -> "bajarmaslik"), "<2 words> nizom", and codes / laws by
  lex.uz's form filter (`actForm` code 3964 / law 3968, `code-search` +40 in
  ranking); the planner is told the same rules; text searches are in-force
  only (`status=Y`, <= 100 chars); a phrase that found nothing is searched
  once more as its first and last two words, connectors dropped
  (`relaxedQueries`). Live on 10 questions that day: 0 of 110 old
  deterministic searches found acts, 110 of 128 new ones; the AI planner's
  new prompt was not measured (no key here).
  Memory (2026-10-24: with those queries finding acts, one question read 63
  pages, ~60 MB of HTML, in parallel; locally 57 -> 515 MB, the 512 MB
  Render instance went down and the answer never came): at most
  `LEX_FETCH_CONCURRENCY` (2) pages are read at once, the cache keeps the
  text without the page's HTML (`LEX_DOCUMENT_CACHE_LIMIT` 64), and one
  round reads at most `LEX_ROUND_MAX_READS` (48) uncached pages (a shared
  `readBudget`). Same question after: 16 documents kept, 233 MB peak with
  `--max-old-space-size=320` (301 MB without: V8 collects late).
  2026-10-26 (502 on juristai.uz: the log ended at "Downloaded 7665 KB", an
  8 MB decree page with annexes, then npm start): one page at a time
  (`LEX_FETCH_CONCURRENCY` 1), a page over `LEX_PAGE_MAX_KB` (7000: the Tax
  Code is 6 MB) is not read - the download stops - and a plain search
  result over `LEX_PAGE_MAX_KB_OTHER` (2000) neither; codes / laws found by
  form, registry and pinned acts get the larger limit; the cache holds at
  most `LEX_DOCUMENT_CACHE_MAX_CHARS` (8 M) of text. A 6 MB page read costs
  ~100 MB outside the heap; the round's live heap fit in 128 MB.
  Relevance (2026-10-24, owner: quality first; most kept acts only
  mentioned a word): an act form's bonus and lex.uz's row rank count only for
  an act whose title is about the question; an act whose title is not needs
  5 of the question's words (a code or law found by its form, 2); roots meet
  by their start; complaint words are not counted; then one cheap call
  (`buildLexRelevancePrompt`, stage `source_relevance`) keeps the acts that
  govern the question - an unreadable reply or a failure keeps the list,
  `LEX_RELEVANCE_JUDGE=off` stops it. The judge was not measured here.
  Lessons of 22-24 Oct 2026 (lex.uz behaviour, memory, time, reading the AI
  requests table, Telegram/Render settings) with how each was measured:
  `docs/lessons/2026-10-lexuz-va-javob-zanjiri.md` (Uzbek);
  `scripts/lex-round-probe.js` replays one lex.uz round locally (live lex.uz,
  no AI): time, event-loop block, peak memory, pages, documents kept.
  Answer sections (2026-10-24, owner: "Huquqiy asos" repeated Tahlil and
  Xulosa): two, **Tahlil** (opens with the deciding norm - name, number,
  article, the quote - and applies it, each norm once) and **Xulosa** (1-2
  sentences, the direct answer and next step, never repeating Tahlil), in
  every legal-answer prompt (`buildTopicPrompt` for chat and Telegram, the
  search prompt, the Gemini fallback, advanced RAG, playbook 1.5.0);
  `tests/answer-layout.test.js`.
  Exception first (2026-10-27, owner: an IT Park answer cited VMQ-589 band 5
  and said no exemption exists; band 17 of its regulation grants one): an
  act the server identified itself (pinned, or the number asked) opens its
  excerpt with `SAVOLGA ENG YAQIN QATOR (<unit>)` - the line with the most
  question roots (5-letter starts, common words out, the unit's heading
  counted), +2 for an exception or a right (`findKeyLine`, no AI; not on
  general questions, where it misled: a Labour Code strike line for unpaid
  wages); every legal-answer prompt has `exceptionRule` - an exception or a
  right in the sources comes first, "no exception" only after reading all
  sources. `tests/answer-key-line.test.js`.
  Answer polish (2026-10-27, owner): a citation with no known part is
  "N-modda" alone, never "tegishli qism" (prompts, `citationLocatorLabel`;
  a cached "..., tegishli qism" link still survives); a verified quote's link
  names its act and unit (`quoteSourceLabel`: "VMQ-589, 17-band · lex.uz ↗");
  the claim guard puts the sources holding an exception first for an
  absence claim (VMQ-589 band 17 had fallen past the 14 000-character
  evidence limit) and its notice names such a claim as a claim, still saying
  "not found is not absent from the law" (`tests/claim-guard-exception.test.js`).
  Answer layout (2026-10-13, `src/rag/answer-structure.js`, no AI): a `> «...»` quote of the
  law is kept only when its words are in a retrieved source word for word
  (spaces, case, apostrophe forms aside; "..." parts in order in one
  source), shown in the source's own words with a "lex.uz ↗" link that
  highlights it, else removed and counted (`rag.quotes`); quote lines are
  set aside while citations are linked. The `KEYINGI SAVOLLAR:` block (max
  2) leaves the answer: web chat `followUpQuestions` buttons, Telegram a
  short list, Workspace drops it.
  A number linked to the wrong act (2026-11-21, owner: an answer named
  "Valyuta tartibga solish to'g'risida"gi Qonun and its link read a law about
  teachers): the model had written a wrong O'RQ number after the title, and
  `official-citation-hydrator.js` looked the NUMBER up on lex.uz and linked
  what it found - its guard passed because the sentence and that law's title
  shared "Respublikasining", which stands twice in the title and was counted
  as two words. Now: when the answer names a title right before the number
  (`namedTitleBefore`, same sentence, <= 60 chars between), the act found
  must share that title's words (5-letter starts, distinct, generic words
  such as Respublika / qonun / kodeks / kiritish out) or it is not linked
  and is reported in `mismatched`; with no title named, two DISTINCT telling
  words or a matching year as before. Such a number is also taken out of the
  answer (`stripMismatchedIdentifiers`: the occurrence after the named title
  only - its brackets with it, or out of a fuller bracket; the hydrator
  returns `answer` / `removed` and web chat, the master's analysis, Telegram
  and Workspace AI go on with it); a number lex.uz did not show at all is
  not proof of an error and stays. A registry law kept with its number alone ("684") is
  an O'RQ number (`isRegistryLaw`, doc_id `...-qonun`): the label read
  "(684)" and a written "O'RQ-684" was cut in two. `tests/citation-hydrator.test.js`.
  A cut answer (2026-11-05, owner: a document analysis ended in "Javob
  uzildi"): the web chat's stream writes `: ping` every 15 s (a proxy closing
  an idle stream during a long digest); a failed answer (cut stream, network,
  5xx) gets "Qayta urinish" (`retryBtn` in chat.js) - the same message, the
  chat's documents (`C.docs`) and the confirmed cost, nothing uploaded or
  typed again; a document service cut before its first word is released, not
  charged (`commitUsage` settles a missing text as empty). The user bubble
  writes its text into its own line, not over the file chip.
  `tests/chat-retry.test.js`.
  Broken sentences and language (2026-11-06, owner's screenshot of a
  Russian analysis: "Это значит, что п. Для вас ...", and an Uzbek request
  answered in Russian): the claim guard's `sentences` does not end a
  sentence after an abbreviation (п., ст., ч., абз., гл., стр., №, art. ...)
  or a single letter - "3.4 ..." was a claim of its own, withheld, and "п."
  was left; `lexLangForText` leaves quoted parts out and lets the script with
  more letters decide (one quoted Russian word no longer makes an Uzbek
  request Russian). `tests/claim-guard-abbrev.test.js`.
  A deploy (2026-11-06, the owner's DOCX analysis read "Javob uzildi" right
  after a staging release): Render sends SIGTERM on every deploy and kills the
  process after its shutdown delay (30 s unless `maxShutdownDelaySeconds`,
  <= 300 s); `src/api/lifecycle.js` waits `SHUTDOWN_WAIT_MS` (default 25 s,
  5-290 s, keep it below the delay) for the open answer streams
  (`trackStream`), and one still open at the end gets `{ type: 'error',
  code: 'SERVER_RESTART' }` with its units released ("limit qaytarildi" only
  when units were held) - the page shows it with "Qayta urinish"; the staff
  event feed (`wait: false`) is ended at once; the editor's live documents are
  saved first and their sockets closed with 1012 (the page reconnects by
  itself). Telegram answers in progress are not tracked yet.
  `tests/server-lifecycle.test.js`.
  `src/rag/question-aspects.js` splits a question into deadline,
  compensation, evidence and remedy and runs a light corpus search for each
  (Telegram, web chat, Workspace).
- `src/privacy/crypto.js` (2026-10-29, data protection stage 1 / E1,
  `docs/design/shifrlash-1-bosqich.md`, accepted with all proposals): AES-256-GCM
  at rest, key ring `DATA_KEYS` = {"v1":"<32 bytes base64>"} + `DATA_KEY_ACTIVE`
  (env only; `scripts/data-key.js` makes one; the owner keeps an offline copy -
  a lost key is lost data). `seal`/`open` (text `enc:<id>:…`), `sealJson`/`openJson`
  ({"enc":…} for JSONB), `sealBytes`/`openBytes`; the AAD
  `<table>.<column>:<row id>` binds a value to its place; plain values pass
  through (columns switch row by row); a bad ring stops the server at start,
  an unset one is a warning (stored unencrypted). E2a (2026-10-29): sealed now -
  `document_scans.text` (AAD `document_scans.text:<admin>:<hash>`) and the
  interview audio, transcripts, consent and summary; `scripts/seal-backfill.js`
  seals older rows (dry run by default, `--apply` is the owner's). E2b
  (2026-10-29, migration 030): `tg_conversations` turns / context (AAD by
  chat), `matters.summary` and `matter_items.note` (a note's title is "Yozuv",
  not its first words, while sealing is on), `agent_runs` input / plan / result
  and `agent_run_steps.output` (the run store opens every row it returns;
  answers, the Telegram target and row tags are read, opened, changed, sealed
  and written back only while unchanged; `openResult` for the matter export),
  `service_orders.intake_data` and `attorney_consultation_requests.case_summary`
  (row first, then the sealed value, in one transaction; `openOrder` for the
  master's list and the quote message), `answer_feedback` and `chat_messages`
  (AAD by author), `agent_traces` (AAD by request and agent); `answer_cache`
  since E4. Not sealed: the Workspace (E5). E3 (2026-10-29,
  `src/privacy/redact.js`, no AI): before a text call leaves for a provider,
  passport / JShShIR / STIR (next to its word) / phone / card (Luhn) / account /
  email / car plate / the account holder's own full name and names after
  "F.I.Sh." / "fuqaro" become `[PASPORT_1]`-style placeholders, put back in the
  provider's answer (so word-for-word quote checks still see the original);
  amounts, dates, articles and act codes are never touched; one map per
  usage-ledger request (memory only), the call's ledger `detail.redacted` holds
  counts. Hooked in `callOpenAI` (every provider behind it), `callGemini` and
  the explanation router (`createWrapper`). E4 (2026-10-29): also
  `callOpenAIStream` (each streamed piece restored, a placeholder split
  across pieces held until whole: `createStreamRestorer`) and the hybrid
  pipeline (`callWithFallback`, `content` messages); the legal-answer
  pipeline (`/api/legal-chat`, `/api/rag/*`, the Telegram bot) is redacted
  only with `REDACT_LEGAL_CHAT=on` (default off until the owner has read the
  20-question before/after) or a database master's `X-JAI-Redact: on|off`
  for one request (that request skips the answer cache). A name found after
  "F.I.Sh." / "fuqaro" is hidden wherever else it is written. Before/after:
  `scripts/redaction-eval.js` (dry: rules on `docs/quality/redaction-eval/cases.json`,
  20 synthetic questions; live: each asked off / on through a running
  server as a master, `REDACTION_EVAL_LIVE=yes`, `--approve <runSha>`,
  `--out`; the comparison is mechanical - articles, acts, placeholders left,
  length - a lawyer reads the pairs). `answer_cache.reply` is sealed (AAD
  `answer_cache.reply:<key>`, in `seal-backfill.js`); `opinion_cache` is
  created but never written, so nothing to seal. Not yet: embeddings /
  rerank, images and audio. `REDACT_AI=off` stops it all.
  E5 (2026-10-29, migration 032, `src/workspace/sealing.js`): Workspace task
  comments, room chat, direct messages, Workspace AI questions / answers /
  context snapshots and document version text / JSON are sealed (AAD by
  Workspace and its task / thread / document; the 20 000 / 4 000 limits moved
  to the routes); uploaded files are sealed before Storage (the row keeps the
  original size and sha256) and downloaded through the server
  (`GET /api/workspaces/:id/document-files/:fileId/content`, opened, checked
  against the sha256; the page's `document-download-url` now returns that
  path; without DATA_KEYS a Storage-signed URL as before); the members'
  direct Storage INSERT policy is dropped. Realtime was already a signal
  (both pages re-read through the API); its rows now carry sealed text.
  `seal-backfill.js` covers the columns and, with `--files`, the Storage
  files. Not sealed: task titles / descriptions and `workspace_memory_items`
  (searched in SQL; §3.2 - the memory item's title is the question's first
  240 characters and its body the answer). Fixed on the way: every new
  Workspace AI answer failed at finalization (`reused_memory_item_id` got
  text) and the memory-reuse path had uneven VALUES rows.
  `tests/sealing-workspace.db.test.js`.
  E6a (2026-10-29, migration 033, §3.2 and §9 answers 1 / 6): web chats
  (`ai_chat_sessions.messages`, AAD by account, `src/privacy/chat-sessions.js`)
  are sealed; the list reads the readable title - identifiers hidden by the
  redaction rules - and a stored `message_count`, never the messages; the
  bot's Telegram turn is appended by read-modify-write under FOR UPDATE. The
  human queue's `requests.request_text` / `response_text` (AAD by request id;
  the bot inserts the row, then writes the sealed text in the same
  transaction) and `ai_analyses.request_text` (AAD by author) are sealed, with
  a blind index `request_bidx` (`src/privacy/blind-index.js`: HMAC of
  5-character word roots, both alphabets folded, key derived from DATA_KEYS
  with HKDF - `DATA_BIDX_KEY_ID`, else the first id in sort order, so a
  rotation does not move it) that the staff search uses with ILIKE for old
  plain rows (whole roots, every word; never part of a word). Learning sets
  (mentor feedback, verified QA, the legal dataset) are written with
  identifiers hidden. `seal-backfill.js` covers them (index and count
  included; `--tables` limits a run). `tests/sealing-e6.db.test.js`.
  E6b (2026-10-29, migration 034, §5 / §6 / §9 answer 4): the access log
  (`src/privacy/access-log.js`, table `data_access_log`) - a staff account
  (master, lawyer, student) opening another person's sealed data leaves one
  row per person: who, whose ('account' / 'telegram_user'), table, route,
  rows seen, when - never the text; one's own data and ordinary accounts are
  not logged; `ACCESS_LOG=off`. Hooked: the human queue (list, single,
  export), the AI analysis archive, paid service orders, interview
  recordings. Boshqaruv -> "Kirish jurnali" (`/app/#/boshqaruv/kirish`,
  `GET /api/admin/access-log`, master only). "Not to DeepSeek"
  (`src/privacy/provider-choice.js`): the Moslashish page's checkbox sets
  `user_profile.manual.noDeepseek` (off by default, kept by "clear" and a
  pause); while on, `tryDeepSeek`, the hybrid pipeline and the explanation
  router skip DeepSeek for that account (the lane's GPT-6, then Gemini
  answer); a Telegram request carries its linked account in
  `shared.accountId` (the ledger's user is unchanged). The landing, the tariff
  FAQ and the Moslashish page name the providers (DeepSeek - China; OpenAI,
  Google - USA; VoiceLab - Uzbekistan) and the switch.
  `tests/e6b-access-provider.db.test.js`.
  E7 (2026-10-29, design §10): the landing's "Ma'lumotingiz qanday
  himoyalanadi" (`#shifrlash`, inside `#xavfsizlik`) is hidden until
  `GET /api/landing-config` says `privacy.encryptionAtRest` (DATA_KEYS) and
  `privacy.redactAi` are on; its footnote names the services redaction covers
  (`redactChat` only with `REDACT_LEGAL_CHAT=on`). Four steps in a loop - you
  write (caret), personal data hidden (beam + `.slot.flip` to `[SHAXS_1]` /
  `[PASPORT_1]` on light blue), stored encrypted (flip to an `enc:v1:` line +
  `.stamp`), opened only for you (flip back) - with `mdot` / `barin` on the
  rail; only the landing's existing keyframes; reduced motion or the footer
  switch shows the final state still. The redaction rule also takes the 2026
  alphabet's "F.I.Ş.". `tests/landing-privacy.test.js`.
  `tests/privacy-crypto.test.js`, `tests/document-library.db.test.js`,
  `tests/sealing-e2b.db.test.js`, `tests/privacy-redact.test.js`,
  `tests/redaction-eval.test.js`.
- U1 of the UX audit (2026-11-06, `docs/design/ux-audit-2026-11.md`, accepted
  with all proposals: U1 -> U5a -> U2-U4 -> U5b, then P2): one search by NAME
  (`src/search/routes.js`, no AI, no unit, `SEARCH=off`): `GET /api/search?q=`
  - every word of the query in the name, both Latin alphabets and apostrophe
  forms folded (in SQL and `uz-alphabet.fold`), LIKE wildcards escaped, <= 6
  a kind - over own chats, own library documents, editor documents owned or
  shared, matters owned or of a live Workspace, own agent runs (by the title
  a matter saved them under); a message, a document text, a summary or a
  result is never read. `GET /api/recent`: the last 8 of every kind together
  (a plan never approved left out). Page (`public/app/find.js`): the side
  field "Qidirish" under "Yangi suhbat" and Ctrl/⌘K open one window (section
  names matched in the page, then the server's rows; arrows, Enter, Esc; a
  document opens Hujjatlar filtered by its name, a table review its page,
  another agent result `J.openRun`'s window from matters.js); the home page's
  "So'nggi suhbatlar" is "Davom ettirish" (`J.recentBlock`; the recent chats
  when it cannot load). "Hujjatlarim" is "Hujjatlar" (`#/hujjatlarim?yuklangan
  | muharrir | natijalar`): uploaded documents, the editor's documents (the
  editor's back link opens that tab) and the person's agent results
  (`GET /api/agent/runs`). `tests/search.db.test.js`.
- U2 of the UX audit (2026-11-07, frontend only, `public/app/start.js`): the
  first visit asks nothing before the first question. The plan picker is
  forced only when no Sinov is waiting (`J.trialWaiting`: kind none and
  `trialAvailable`); the Sinov has no period and the server creates it on
  first use (`resolveEntitlement` createTrial) - the tariff rules, the
  free-access gate and the quotas are unchanged; the usage box reads "Sinov
  0 / 5 · 5 ta bepul savol" with a "Tariflar" link. A person with nothing yet
  (`/api/recent` empty) sees "Nimadan boshlaysiz?" - Savol berish (the home
  composer, an example), Hujjatni tekshirish (`#/tahlil`), Hujjat yozish
  (`#/tayyorlash`) - instead of the field chips, task cards, Telegram banner
  and the empty list (hidden while the list loads; an unreadable list keeps
  the old page; staff and role previews never). The alphabet offer waits for
  the first work (`JAIAlphabet.offerGate`, a chat or any recent item) and in
  the app is a row under the top bar (`offerHost`), never over the content;
  the landing keeps the floating bar. Empty chats / uploaded documents /
  results pages: one sentence and one button. `tests/first-visit.test.js`.
- U3 of the UX audit (2026-11-07, frontend only, `public/app/docact.js`): one
  door for a document - "Nima qilaylik?". A file read in a composer (home or
  chat; the home page takes a drop anywhere into its composer), a file
  dropped on Hujjatlar (read once, kept, `J.bindDocDrop`) or a list row's
  button gets one card: Oddiy tilda tushuntirish / To'liq tahlil (the
  `explain` / `risk` skills through the normal send - the server's 409
  DOC_COST_CONFIRM still shows the price first), Savol berish (the box asks),
  Muharrirda ochish (by the library id: `/api/analyze/extract` `docId` now
  kept by `J.readFile`, or the scanId; hidden without one), Firma qoidalari
  bilan tekshirish and Boshqa hujjatlar bilan solishtirish (`J.docHandoff`:
  playbook.js / tabular.js take the document as read - text or library id -
  with no second upload). Each row names its result and price (analysis
  units by max(pages/10, chars/40 000), "1 savol", "bepul", "har hujjatga 1
  savol"); the card appears only with nothing typed and no skill and goes on
  typing or sending; nothing runs by itself. `J.chatWithDoc` opens a new chat
  with the document (a service sent, else waiting in the box).
  `tests/doc-actions.test.js`.
- U4 of the UX audit (2026-11-07, frontend only, `public/app/tools.js`): the
  menu is five items for everyone - Savol (home and chats), Hujjatlar, Ishlar,
  Asboblar, Advokatlar; staff add Navbat, an agent Mijozlarim, a portal client
  Yuristdagi ishlarim, a master Boshqaruv; the menu no longer changes by role
  ("Barcha bo'limlar" left the menu; `#/rol/*` routes and the lean home stay).
  "Asboblar" (`#/asboblar`) holds every other section as a card - what it
  does, an example, the price (or the lock: "Silver tarifidan" on Sinov /
  none, "Tarifingizda yo'q" otherwise) - with the role view's sections first
  (`J.ROLE_VIEWS[rv].nav` order); old routes (#/tahlil, #/jadval, #/playbook,
  #/firma ...) open as before and mark "Asboblar" (`J.TOOL_ROUTES`). Phone
  (<= 900 px): a bottom bar Savol / Hujjatlar / Ishlar / Ko'proq (opens the
  side menu), hidden in the editor; the main area keeps room for it. Names:
  Ko'nikma -> Tayyor buyruq(lar), Playbook -> Firma qoidalari bilan
  tekshirish, Jadvalli tahlil -> Ko'p hujjatni solishtirish (page titles,
  matter run labels; search still finds the old names). The usage box: "Bu
  oy: N savol qoldi · M ta hujjat tahlili", "1 tahlil = 10 sahifagacha", the
  end date, no "minutes not counted" line. "Shaxsiy / Jamoa" got tooltips.
  `tests/menu-tools.test.js`.
- F1a of the focus design (2026-12-04, frontend only; the owner approved the mockups: three menu items, the task
  cards off the home page, the phone panel from below): the menu is Savol, Hujjatlar, Asboblar for everyone
  (`NAV` in `public/app/app.js`; staff still add Navbat, an agent Mijozlarim, a portal client Yuristdagi ishlarim,
  a master Boshqaruv); Ishlar and Advokatlar are cards on Asboblar (`TOOLS` in `tools.js`, first in the full view;
  `#/ishlar` and `#/advokatlar` open as before and mark Asboblar; "Hujjatlar" is also marked in the editor); the
  phone bar is Savol / Hujjatlar / Asboblar / Ko'proq. The home page (`views.js`) is two doors in both variants:
  "Savol" (the composer) and "Hujjat" (`doorHtml` / `wireDoor`: a dashed block, "Fayl yuklash", "Yangi hujjat") -
  the task cards, the full view's field chips and the lean bar's "Barcha bo'limlar" link are gone. One file
  dropped anywhere on the page (outside the composer) or picked opens in the editor (`J.editorImportFile` in
  `editor.js`, `POST /api/editor/import`); several files, a scan (`scanned`) or a picture go to the composer as
  before, where "Nima qilaylik?" and the OCR price are (U3); a file dropped on the composer itself is still a
  question attachment. U2's "Nimadan boshlaysiz?" block is removed (`J.startBlock`): a person with nothing yet
  sees the same doors with an example question in the box and no field chips, Telegram banner or empty list
  (`freshHome`). The door does not name translation until F3 exists. `tests/menu-tools.test.js`,
  `tests/first-visit.test.js`, `tests/doc-actions.test.js`.
- F1b / F1c of the focus design (2026-12-04, frontend only): the editor has ONE right panel (the dock in
  `public/app/editor.js`: `TABS`, `showTab`, `syncDock`) with tabs Tekshiruv / So'rash / Izohlar and the firm
  clauses as an icon button on the strip; the top bar keeps Ulashish, Versiyalar, Yuklab olish and one
  "Tekshiruv (n)" button shown only while the dock is closed. The old side panels are moved into the dock as they
  are (their own headers hidden by CSS) and a MutationObserver on their `hidden` keeps one tab at a time, so code
  that shows a panel itself (a card's "So'rash" -> `J.editorAskAt`, the toolbar's comment button, the cursor on
  commented words) switches the tab. Wide screens (>= 1100 px) open it on Tekshiruv; below that it is a bottom
  sheet (52vh, the text keeps room under it, a card's words scroll to the top - `J.editorSpot` no longer hides a
  docked panel). "Tekshiruv" is the free rule check, the paid legal check ("AI tahlil", `editor-ai.js`) and AI
  spelling in one column (`display:contents` + `order`: technical -> legal box -> spelling before a run, the
  legal findings first once there is a result). The legal box shows the price before its one button
  (`.../analysis/quote` fetched while the tab is visible; a size that changed since asks again) and the result
  has no score, no "strengths" and no summary - cards by severity with "Taklifni ko'rish" and "So'rash"; the last
  result is loaded at page open so the count is right with the dock closed. F1c: every located finding of the
  tab is marked in the text at once in light blue (`paintMarks`: `AI.marks()` + `CHK.marks()` -> the bundle's
  `setFindRanges`, <= 300; the bundle is NOT rebuilt - a rebuild is not byte-reproducible), the card's own place
  is the darker spot; the find bar borrows the list (`onOpen` / `onClose` in `editor-find.js`) and the marks come
  back when it closes; marks show only while Tekshiruv is the open tab and are decorations (never saved, shared
  or printed); an accepted / rejected / fixed finding leaves its panel's list, so its mark and the count go.
  Not in F1: the norm line, its status, "Noto'g'ri" and the free re-check (F2), the Tarjima tab (F3).
  `tests/editor-word-set1.test.js` (F1b, F1c), `tests/editor-ask.test.js`, `tests/workspace-kb.db.test.js`.
- F2-0 of the focus design (2026-12-04, measurement only - the server loads none of it; the owner approved the
  live run, $0.49 of $2 spent): `scripts/editor-analysis-eval.js` (dry by default; live needs
  `EDITOR_EVAL_LIVE=yes`, `--live`, `--budget-usd` <= 2, `--out` outside the repo, `--approve <run sha>`; the
  shared `scripts/lib/eval-budget.js`) on the five synthetic contracts of `scripts/lib/synthetic-contracts.js`
  (11-28 pages, rebuilt the same every run, 7 planted clauses each - a mechanical yardstick, never a legal
  judgement). Three ways through DeepSeek `deepseek-flash`: A today's `analyzeDocumentText(forEditor)` (digest
  over 14 000 chars), B the same prompt part by part (<= 8 000 chars, cut at headings), C parts whose lines carry
  our id (`[S12·a3f9]`) - the model returns the id, no score, missing clauses from one outline call. Result
  (`docs/quality/editor-analysis-eval.md`): A placed 5 of 61 findings and 3 of its 52 proposals could be applied
  (the model quotes the digest, not the document; 33 of 35 planted clauses were named but not placed); B 156 / 156
  but noisy (125 "missing" clauses); C 110 / 110, no invalid id in 223 findings over two runs, half the cost
  ($0.00087 a page against $0.00177), 24 s against 39 s. In each of the two runs one C answer in 31 was broken JSON (a key without its
  opening quote, JSON mode did not stop it): `repairKeys` mends only that, else the part is asked again.
  Decided for F2b: way C, the editor's check does not call the digest; more than 12 findings are not hidden; the
  F2d cache key is the section (heading to heading), not a packed part. Not measured: legal correctness of any
  finding, real contracts, the GPT-6 fallback. `tests/editor-analysis-eval.test.js`.
- F2b of the focus design (2026-12-04; the owner: "F2b ni uchinchi yo'l bilan boshla"): the editor's legal check
  reads through `src/editor/legal-check.js` (`check(text, { callAI })`; no digest, corpus or lex.uz): the text in
  parts cut at headings (<= 8 000 chars, 4 at a time), every line under an id of ours bound to the document
  (`[S12·a3f9]`; a line over 600 chars is cut at its sentence ends, each piece its own id); the model returns
  the id, and the server copies the document's own line into `excerpt` with `occ` (how many times the same words
  stand before it) - an id the run did not issue or of another part is refused and counted, a finding is placed by
  its id or not shown. The prompts are the ones measured in F2-0 (the measurement script imports them: its way C
  now runs this reader): at most 6 risks a part, no score, no praise, nothing "missing" from a part; missing
  clauses from ONE call that sees the outline (every heading, clause openings shortened to fit 9 000 chars), at
  most 5. An unreadable answer gets the one key repair, then the part is asked once more; a part still unread is
  named in `coverage.unread` (part, its heading, why). Result `version: 2, mode: 'lines'`: risks sorted by
  severity then document order (<= 40 kept, `more` counted), `cites` when a finding names an article number
  (the model's own - the card says "tekshirilmagan" until F2a verifies norms), `score: null`, no compliance
  list. Route (`src/editor/analysis.js`): the document's language from its letters (`docLang`, never the
  interface language); no part read -> 502; some unread -> 200 `partial: true`, stored with 0 units and
  `refundUsage('editor_partial_read')`; `POST .../analysis/:aid/flag { item }` ("Noto'g'ri": the finding read
  from the stored result by its id, `answer_feedback` source `editor`, the daily limit of answer ratings).
  `analyzeDocumentText(forEditor)` and `shape` stay for the contract review agent and results stored before
  (the page shows both). Page (`editor-ai.js`): the first 12 cards, the rest behind "Yana N ta" (marks in the
  text follow the cards in sight), the unread part named with "Birlik qaytarildi", "Noto'g'ri" on every card
  (one tap, remembered per browser), missing clauses labelled as the AI's view, placing by occurrence
  (`locate(ed, excerpt, occ)`). Live (DeepSeek, synthetic contracts): the reader placed 117 of 117 findings with
  35 of 35 planted clauses on five contracts ($0.058), and one check through the local server took 12-16 s,
  4 ledger rows, $0.011 for 11 pages. Not checked: legal correctness of any finding, the GPT-6 fallback, a
  mid-line id on a real long paragraph with live AI, the route's partial path with live AI (a stub model).
  `tests/editor-legal-check.test.js`, `tests/editor-legal-check.db.test.js`.
- F2a of the focus design (2026-12-12): the norm behind a finding and its status - `src/editor/norms.js`
  (`verify(result, { callAI, articles, retrieve, citator })`, `apply`). A SECOND request the page makes after the
  findings are on the screen (`POST /api/editor/docs/:id/analysis/:aid/norms`: commenter or above, no unit, nothing
  of the page trusted, once per analysis - stored in the same sealed row, one run at a time in the process, a
  failure 502 and nothing stored, a result of the older shape or `EDITOR_NORMS=off` -> null). For at most 6
  findings - those that name an article first (`cites`; risks, then missing clauses), then the most serious risks
  that name none (the model is told to name an article only when sure, and in one live run named none):
  (1) sources, no AI - the article the finding names, from our corpus by act and number
  (`articleNumberSearch(numbers, { lawHint: detectLawHint(text) })`; a bare number with no act is never looked
  up; the corpus keeps an article as its parts with the part number as text, so the rows are put in numeric order
  and read as ONE source, <= 3 000 chars); else a search of the SAME corpus by the finding's words (the server
  passes `hybridSearch`, else `textOnlySearch`; never the chat's `retrieveLegalContext` - measured locally it went
  out to live lex.uz and took 65 s for three findings) for at most 3 findings; a stored Q&A answer or a Plenum band
  is not a norm; (2) ONE call for all findings: at most one of that finding's OWN sources with a quote - a source
  of another finding, an unknown id, a quote with "..." or one that is not the source's words (case, spaces, quote
  marks and both Latin alphabets folded) is dropped; (3) no AI - `citatorFor`: in force / not in force as lex.uz
  showed it, the article's last change, a copy of ours older than that change; an act with no row is "unchecked",
  never "in force"; what replaced a repealed act is never guessed. A finding that named an article and got no
  basis is `{ state: 'unverified' }` and the card says "AI fikri - manba topilmadi" with no link; one that named
  none gets no line; `differs` when the verified article is not the one the finding wrote. Page: one waiting
  line, then under the card the act and article as a lex.uz link, "Amalda" / "⚠ Kuchini yo'qotgan" / "Holati
  tekshirilmagan", the act's words on light blue (`data-noalpha`), the article's change date, a stale-copy
  warning; one line says a quote shows the words are in the act, not that they are applied rightly. Live (local
  server, DeepSeek, the real Civil Code part 2 read from lex.uz into the local corpus): a rightly named article
  (FK 544) verified by its own words, a wrongly named one (FK 600) not shown as a norm, a finding that named none
  given FK 540 by the corpus search; the norms request about 1 s and one call ($0.002). Not checked: the production
  corpus and its embeddings (locally the search was text-only), legal aptness of a quote, the GPT-6 fallback.
  The contract review agent keeps its own `law` step. `tests/editor-norms.test.js`, `tests/editor-norms.db.test.js`.
- F2c of the focus design (2026-12-12, design §6 items 1-4): what of a contract does not leave for an AI provider
  when the editor works on it - `src/privacy/doc-privacy.js`, rules only, no AI. (1) The requisites block (a
  heading such as "Tomonlarning rekvizitlari" / "Адреса и реквизиты сторон" - not a clause that names requisites -
  up to the next numbered section or annex, at most 80 lines) and loose signature lines are WITHHELD: the reader
  (`legal-check.check(text, { skip })`) sends one mark where they stood, tells the model the section exists, and
  still counts a finding's occurrence over the WHOLE document (the page has those lines). (2) The parties' names
  read from the document - the name beside a legal form, short or written in full, on either side; the people who
  sign ("direktor … nomidan", "в лице …", a sole trader) - and the person's own words (`hide`, <= 20) go as
  `[TOMON_n]` / `[SHAXS_n]` / `[MAXFIY_n]` through the request's redaction (`usageLedger.current().shared.redactTerms`,
  read by the wrapper of `src/privacy/redact.js`) and come back as written. A company's name is hidden INSIDE its
  quotes (`"[TOMON_1]" MChJ`): a hidden value never holds a quote mark, a backslash or a line break (`jsonSafe`) -
  put back into a JSON answer, a quoted name broke the JSON (found by the routes test). Two words or more: anywhere,
  any case; one word of 6+ letters: as written (`exact`), any case between quotes; shorter: only between quotes
  (`quoted`). A term of 5+ characters may carry an ending ("MChJning", "Valiyevga", "Комбината") that stays outside
  the placeholder. (3) A text that is SHORTENED before it is sent (the outline's clause openings, the norms
  request's clause and issue) has its names replaced first (`withRedaction.text`, passed as `hideText`): cut first,
  half a name goes out and no rule hides it; the norms' corpus search (an embedding provider outside the
  redaction) gets no name and no placeholder. (4) The quote (`POST .../analysis/quote { hide, sendRequisites }`)
  returns `privacy` - the values that will be replaced, by kind, the withheld block with its size and last line -
  and the page shows it ABOVE the price ("Yuborishdan oldin yashiriladi: N ta ma'lumot", the list, a box to add a
  word - kept per document in `localStorage jai-ed-hide-<id>` - and "Bu bo'limni ham tekshirish", the person's way
  out when the block was read wrongly; its account and tax numbers are then hidden by the standing rules, which
  now also read them written in groups after their word). The run stores what it hid with the result
  (`result.privacy`: counts, the block, the terms - the norms request hides the same); a request whose scope is
  missing is refused (503 `PRIVACY_UNAVAILABLE`), never sent plain. (5) "Maxfiy hujjat" (migration 052
  `doc_editor_documents.confidential`, `PUT /api/editor/docs/:id/confidential`, owner only, told to the live
  session): the check, its norms and AI spelling set `shared.noDeepseek` for that request - the lane's next
  provider answers; the side chat "So'rash" goes through `/api/legal-chat`, which this switch does not reach, so
  for such a document it is OFF with the reason said (connecting it needs the owner's consent to change the answer
  chain). AI spelling (`src/editor/spell.js`): requisites paragraphs not sent, the parties' names hidden, and a
  paragraph over 5 000 characters is no longer sent cut. `EDITOR_PRIVACY=off`: as before F2c. Live (local server,
  DeepSeek, the synthetic lease): 13 s, 12 of 12 findings placed, the ledger's calls carry TOMON / SHAXS / MAXFIY
  counts, no finding about a token or the withheld block, no "requisites missing"; with the switch on no row went
  to DeepSeek. Not recognised (said on the page: "the list is what is hidden"): a company written without quotes,
  a surname alone, a name split by a sentence end across two line units. Not checked: the GPT-6 / Gemini path of a
  confidential document with live keys, real contracts. `tests/doc-privacy.test.js`,
  `tests/editor-privacy.db.test.js`.
- "Hujjatlarim" (2026-10-29, owner: every uploaded document stays for later
  actions until the person deletes it; migration 029): `document_scans` is the
  person's library - a text Word/PDF read by `/api/analyze/extract` (it now
  returns `docId`) and every OCR scan are kept (`library`, `expires_at`
  'infinity', never shortened by matters, never purged; `DOC_LIBRARY_MAX` 500,
  then the old 7-day cache with `libraryFull`); one row per account and file.
  Services use a document by its id through `resolveScans` (`scanId(s)`; a
  `text` kind is billed as text, not as a scan; `last_used_at`). The text never
  goes back to the browser. `/api/documents` (list without text, rename,
  delete for good), page `#/hujjatlarim` and the "Hujjatlarim" picker in the
  composer's attach menu and on Hujjat tahlili (`public/app/library.js`).
- Drafted documents (2026-11-03, owner: a filled "Olib qo'yish bayonnomasi"
  mixed Cyrillic template text with Latin values, was not justified and had
  every "(imzo)" / "(kun, oy)" a line below its place):
  `src/drafting/doc-layout.js`, no AI. `/api/draft/export` renders a
  template with `renderOrderly` - an Uzbek document in the script the values
  were typed in (Latin when none; a Russian document, quoted names and
  brand-like words untouched; o‘ g‘ / ’ in one form), a date field as "2026
  yil 30 sentyabr", values trimmed, the template's own words right before /
  after a value dropped from it. Every draft export (`sendExport`, template
  and AI draft) runs `layoutCaptions`: a caption-only line goes under its
  blank in a borderless `table.jai-sign` row (date / place pairs side by
  side, "1. ____ Name" lines), a signer is one row role / (imzo) / name; and
  the Word file is `legal: true` - body paragraphs justified with a 1 cm
  first-line indent (`html-to-docx` `bodyPara`; headings, lists, tables and
  centred / right lines keep theirs; the editor's export is unchanged).
  The template importer's prompt asks for one field a blank, one date field,
  values without the template's words and captions as their own lines.
  `tests/doc-layout.test.js`.
- Court practice (2026-11-03, owner; design `docs/design/sud-amaliyoti.md`,
  accepted: S1 Plenum corpus -> S2 Plenum lines in the answer's Tahlil (the
  owner consented) -> S3 citator -> S4 monitoring; S5 court decisions later).
  S1 (`src/plenum/`, migration 041, no AI, no embeddings): the Supreme Court
  and former Higher Economic Court Plenum decisions in force, listed by
  lex.uz's own search (`query=plenumining`, `body_id` 2328 / 2342, the
  "Keyingisi" post-back, one page at a time with `PLENUM_PAUSE_MS`), each
  read in three editions (Cyrillic id, Latin `-id`, Russian id; "Текст акта
  приводится на узбекском языке" is named, not a failure), split into bands
  (`splitBands`: 0 the preamble, a list inside a band stays in it) with the
  abbreviations the decision defines and the articles each band names
  (`articleRefs`: an abbreviation, the code / named law before the number,
  ranges, primes, "va"; an unknown act stays null). Kept apart from
  `legal_chunks` (`plenum_decisions`, `plenum_bands`, `plenum_sync_runs`) -
  no answer uses them until S2. A run is `dry` (writes only its report) or
  `apply` (new / changed by the Uzbek edition's sha256; unchanged = one
  page; not listed any more -> `in_force = false` only when both lists were
  read whole); one at a time (advisory lock). Boshqaruv -> "Sud amaliyoti"
  (`/app/#/boshqaruv/plenum`, `/api/admin/plenum*`, master with the role read
  again): counts, runs with the unread ones, the stored decisions, one
  decision's bands in each edition; `scripts/plenum-ingest.js` the same from
  a shell. `PLENUM_SYNC=weekly` refreshes after the first apply (Sunday
  night, Tashkent); `PLENUM=off`. Measured locally on live lex.uz: 217
  decisions, 0 unread, 196 s, 11 284 bands, 14 MB. `tests/plenum.test.js`.
  S2 (2026-11-03, `src/plenum/answer.js`, `acts.js`, no AI): after retrieval
  `retrieveLegalContext` (web chat and Telegram) takes the (code, article)
  pairs of the retrieved chunks (`actKey`: one key per code in any script or
  abbreviation, the abbreviation read by the edition - uz ЖК Criminal, ru ЖК
  Housing; a non-code act is no pair) and picks Plenum bands (in force, not
  amending, not the preamble) naming the same article of the same code that
  share a rare question root (<= 3 % of the edition's bands; weight
  log(bands / bands with it) >= 6; the counts read once per edition, kept 6 h,
  text not kept); <= 2 bands from different decisions, <= 1 500 chars; the
  edition: ru answer ru, Cyrillic question uz, else lat. They go after the
  law's text as "SUD AMALIYOTI — PLENUM TUSHUNTIRISHI (qonun emas...)" and
  into `citationChunks` (`doc_type 'plenum'`, no `article_numbers`), so the
  quote check, its link ("Oliy sud Plenumining 26-son qarori (20.11.2023),
  24-band · lex.uz ↗") and the claim guard read them; `plenumRule` in
  `promptRules`: one line in Tahlil after the norm, only when it applies,
  never "the Plenum said nothing". `meta.plenum` ids and pairs only;
  `PLENUM_ANSWERS=off`. Selection is mechanical (`scripts/plenum-pick.js` on
  `docs/quality/plenum-eval/cases.json`, 20 synthetic, `reviewed: false`).
  `tests/plenum-answer.test.js`.
  S3 citator (2026-11-03, `src/citator/`, migration 042 `act_citator`, no AI,
  no extra request): `fetch-lex.setPageObserver` (set in server.js) gets every
  page `fetchLexDocument` reads (live search, hydration, the weekly corpus
  freshness run) and `store.createRecorder` writes one row in the background
  (abs lex id; lex.uz's status banner as `in_force`; `PUBLICATION_ORIGIN`'s
  latest date `last_change`; each unit's latest `CHANGES_ORIGINS` note - date
  and amending act - in `units`, unreadable notes counted); not for a
  historical edition, once per page per 30 min, the page not kept.
  `answer.citatorFor` for each act the final answer links: status (no row =
  `unchecked`, never in force), last change, the cited units' changes, our
  copy (`legal_chunks` last read; live = current; `stale` when lex.uz changed
  a cited unit, else the act, after it), Plenum decisions naming that article
  of that code. Web chat: `citator` in the reply (and `rag.citator` for the
  cache), one line under each source in "Manbalar" (`citeLine` in chat.js; ⚠
  only for not in force / stale). Telegram: `D.citatorNote` appends only
  ⚠ not in force / stale and ℹ a cited unit changed within
  `CITATOR_RECENT_DAYS` (180), <= 4 lines. Dates are lex.uz's publication
  dates, not the day a change took effect. `CITATOR=off`. `tests/citator.test.js`.
  S4 monitoring (2026-11-03, `src/monitor/`, migration 043, no AI): once a
  Tashkent day after `MONITOR_HOUR` (9), for each open matter whose owner has
  a linked Telegram and has not switched it off (`lex_monitor_settings`): the
  acts its chats' answers (citator, lex.uz links) and agent results link, ids
  and article numbers only (`lex_monitor_watch`; chats opened in memory,
  summary and notes never read); acts whose citator row is over 20 h old are
  read again (one at a time, `LEX_MONITOR_MAX_READS` 40, `LEX_MONITOR_PAUSE_MS`,
  the live page size limit); compared with what the owner was last told
  (first sight = baseline, no news): not in force now, a watched article's
  newer change note, a newer amending publication for an act watched without
  articles, a Plenum decision fetched since naming a watched article of that
  code. One message a person a day (`lex_monitor_digests`): matter title, act,
  what changed, link, never the matter's text; buttons "📂 Ishlarim" and
  `lxm_off` (`lxm_on` back, in bot.js); the baseline moves only after a sent
  message, a failed send frees the day. Site: the Moslashish card
  (`GET / PUT /api/lex-monitor`); on again = a new baseline, no backlog.
  Master: `POST /api/admin/lex-monitor/run`. Owner only, not Workspace
  members. `LEX_MONITOR=off`. `tests/lex-monitor.db.test.js`.
- Firm knowledge base (2026-11-04, owner; design `docs/design/firma-bilim-bazasi.md`,
  accepted: firm = Workspace, owner / member write and viewer reads; K1a
  skills on the server -> K1b firm library of templates / playbooks / skills
  -> K2a firm documents sealed, split into bands with a blind index -> K2b
  search page and the editor's "Firma bandlari" -> K3 Workspace AI with them
  (the owner consented); K4 chat later with its own consent, K5 embeddings
  later; 2 000 documents / 2 GB a Workspace). K1a (migration 044,
  `src/skills/routes.js`): a person's chat skills in `user_skills` (name, the
  instructions sealed AAD `user_skills.ins:<id>`), own only (404 otherwise),
  `SKILLS_MAX` 40 under an advisory lock, `/api/skills` GET / POST / PUT /
  DELETE and `POST /api/skills/import` (the browser's `localStorage
  jai-skills` moved up once at sign-in by `J.skills.load` in `J.loadMe`; the
  browser id kept as `client_id`, so a second move adds nothing; a list that
  did not fit stays in the browser); writes same-origin; account deletion
  removes them; `SKILLS=off` -> the app uses the browser list as before.
  `tests/user-skills.db.test.js`.
  K1b (migration 045, `src/workspace/library.js`): the firm library
  `workspace_library_items` (kind template / playbook / skill, `content` the
  body as sealed JSON, AAD `workspace_library.content:<ws>:<id>:<v>`), every
  change keeping the previous one in `workspace_library_versions` (20 kept,
  restore keeps the current first), a stale `version` 409; `/api/library`
  (every active Workspace of the caller), `/api/workspaces/:id/library`
  GET / POST (`{ from: { kind, id } }` reads one's own item from its owner
  table - another's 404; one source shared to a Workspace once, 409
  `already_shared`) / PUT / DELETE (archive) / versions / restore; owner and
  member write, viewer reads, a stranger 404, an inactive Workspace hidden;
  writes in the Workspace transaction, the activity-log trigger
  (`library_item`) drops `content`. Use: firm skills in `J.skills.all`
  (scope 't', the "/" menu, the Jamoa tab), firm playbooks reviewed by their
  `rules`, firm templates opened and exported by `ws:<id>` (drafting's
  `getTemplateFor`, membership checked); the page helper is `J.firm` in
  `public/app/ws-save.js`. `WS_LIBRARY_MAX` 200 a kind, `WS_LIBRARY=off`.
  `tests/workspace-library.db.test.js`.
  K2a (migration 046, `src/workspace/kb.js`, no AI, no embeddings): firm
  documents `workspace_kb_documents` (no text: name, source, size, tags) and
  `workspace_kb_chunks` (bands sealed AAD `workspace_kb_chunks.text:<ws>:<doc>:<n>`,
  `bidx` the blind index of their roots, GIN). `/api/workspaces/:id/kb` GET /
  POST (`{ from: { kind: library | editor | workspace_doc, id } }`: the
  member's own Hujjatlarim document, an editor document they may read, a
  document of this Workspace; the text copied then, not followed; the same
  text 409 `already_added`) / DELETE (archived, bands deleted), `/kb/search`
  (`{ q }`: every root first, then half the roots marked `partial` when few;
  3 a document, 30 in all; the passage, page and clause of the hit itself -
  page marks are kept in the sealed band and never shown), `/kb/:doc/chunks/:n`.
  `splitChunks`: clause numbers and paragraphs, ~2 000 chars. Owner / member
  add, viewer searches, stranger 404; 2 000 documents / 2 GB a Workspace
  (`WS_KB_MAX_DOCS`, `WS_KB_MAX_BYTES`); no DATA_KEYS -> plain text and ILIKE.
  `WS_KB=off`. `tests/workspace-kb.db.test.js`.
  K2b (`public/app/firm-kb.js`): page `#/firma` (search: document, clause,
  page, passage with the query's roots on light blue, `partial` marked, the
  whole band in a window; Hujjatlar: list, owner / member add from
  Hujjatlarim and remove), "Firma bazasiga" on each Hujjatlarim document
  (`J.kbAdd`), the editor's "Firma bandlari" panel (`J.editorKb`: search,
  insert the band at the cursor, add this document); nav `#/firma` in the
  lawyer and firm role views and the full view, locked on Sinov. Search
  since K2b: a Cyrillic band is indexed in Latin too and a Cyrillic query is
  written in Latin (`cyrToLat`), 4-letter word starts are indexed, the hit is
  the line with the most query roots (its own clause number counts); without
  DATA_KEYS the roots are kept unhashed (`plain-index`). Measured on
  `docs/quality/kb-search-eval/cases.json` (12 synthetic documents, 20
  queries, `scripts/kb-search-eval.js`, unreviewed): 19 / 20 found, 17 first,
  the miss a synonym (K5).
  K3 (2026-11-04, the owner consented): `loadContext` in
  `src/workspace/ai-service.js` asks `kb.forContext` (no AI, access already
  checked: whole matches first, partial only when none, <= 5 bands / 8 000
  chars) and adds `contextBlock` ("FIRMA HUJJATI (qonun emas): <name>,
  <clause>-band, <page>-bet") after the Workspace documents; the bands are in
  the reuse fingerprint (`firmBands`). The generator adds `FIRM_RULE` when the
  block is there (not a legal basis, name the document and clause, never
  mixed with the law, say when it seems to contradict the law) and puts
  `quoteChunks` (doc_type 'firm', no URL, no article numbers) into the final
  quote check only - the claim guard and the lex.uz cross-check read the law
  as before; a kept firm quote reads "— Firma: <name>, <clause>-band"
  (`answer-structure` `firmNote`). `WS_KB_AI=off` stops the AI part only.
  K4 (2026-11-04, the owner consented; `src/workspace/kb-chat.js`, no AI, no
  extra unit): the web chat's opt-in "Firma bazasi" source - the composer chip
  (`J.chatKb` in `firm-kb.js`: shown only for an active Workspace with
  documents, one firm toggles, several a menu, kept in `localStorage
  jai-chat-kb`, the "Manba" line reads "lex.uz + firma bazasi") sends
  `firmWorkspaceId`; `/api/legal-chat` checks access (viewer and above, the
  Workspace active; else `no_access`, the answer from lex.uz as before),
  takes `forContext` bands and adds `contextBlock` + `FIRM_RULE` after the
  prompt; the firm bands go to the final quote check only (cross-check,
  claim guard and citator read the law); with bands the answer cache is
  neither read nor written and a korpus / verified-QA answer is grounding,
  never returned as is; the reply's `firm` (and the saved chat) holds names,
  clauses and pages, never band text; the page shows it under the answer.
  Not chosen = unchanged. `WS_KB_CHAT=off`. `tests/workspace-kb-chat.db.test.js`.
- `src/ai/model-pricing.js` — **single source of truth for model prices**;
  every spend path, hybrid-pipeline included, reads it. Each price carries
  its source and check date; VoiceLab credits convert at the owner's
  purchase, 1,200,000 credits = $90 (`VOICELAB_CREDIT_USD` overrides).
- `src/ai/usage-ledger.js` — per-request AI usage: every user request
  (Telegram message, API request) has a request_id, and every AI call made
  for it — intent, embeddings, rerank, answer, cross-check, claim check,
  retries, fallbacks, OCR, STT, TTS — is one `llm_spend_log` row with stage,
  provider, requested and returned model, usage, latency, status and a cost
  marked provider_reported / calculated / estimated / unknown (unknown is
  NULL, never $0). Wrap a new provider call in `usageLedger.track()`.
  Master views: `/api/admin/ai-usage/{requests,requests/:id,report}` and the
  dashboard's "AI so'rovlar" panel.
- `src/ai/provider-health.js` — provider errors are classified from status
  AND the provider's own code/message (a 429 is quota or rate limit, a 402
  says why), permanent vs transient, with a per-process circuit breaker; an
  open breaker or a spent per-request budget (`AI_REQUEST_*`) is one
  `skipped` ledger row, no call. Rerank pairs of one question are one
  `batch_id`, not retries; `RERANKER=off` turns HF rerank off.
  `docs/ai-routing.md` is the routing map (there is no Claude adapter).
  Report days are Asia/Tashkent.
- Models: GPT-6 since 2026-09-23. `MODELS` in server.js defaults to
  premium and standard `gpt-6-sol`, cheap and chat `gpt-6-luna`, each
  env-overridable (`MODEL_PREMIUM`…). Premium is deliberately not
  `gpt-6-astra`: at 10/50 per 1M it breaks the paid plans' worst-case
  margins. The unit costs in `subscription-tiers.js` were measured on
  GPT-5.6 and need re-measuring on GPT-6. Routers pass an explicit `lane`
  to `callOpenAI`, because one id can serve two lanes (gpt-6-sol).
- `src/ai/deepseek.js` — DeepSeek `deepseek-flash` is the FIRST choice for
  every text call (2026-10-12, owner's decision after the provider
  evaluation): chat (streamed too), Telegram, legal opinion, document
  analysis, digests, helpers - hooked in `callOpenAI` / `callOpenAIStream`
  (`tryDeepSeek`) and the hybrid pipeline's `callOpenAIModel`. Thinking off;
  the cap sent is the caller's x2 (`DEEPSEEK_MAX_TOKENS_FACTOR`, at most
  `DEEPSEEK_MAX_TOKENS_CAP` 16 000). A failure goes to the lane's GPT-6, then
  Gemini; VoiceLab text lanes are skipped while DeepSeek routes them; explicit
  `voicelab/` / `openai/` ids keep their provider. Not for images, OCR,
  vision or embeddings. On when `DEEPSEEK_API_KEY` is set; `DEEPSEEK_ROUTING=off`
  (env) turns it off. Each call is a ledger row with a bound (peak price,
  `model-pricing.js`). Users' text and documents go to api.deepseek.com.
- `src/ai/voicelab.js` — VoiceLab LLM switch (OpenAI-compatible Chat
  Completions at `api.voicelab.uz`). Off unless `LLM_PROVIDER=voicelab` and
  `VOICELAB_API_KEY` are set; turning it off is an env change, not a deploy.
  Lanes: cheap → aisha-comet, standard → aisha-orbit, premium and vision →
  aisha-halo (ids as the VoiceLab console lists them), each
  overridable (`VOICELAB_MODEL_*`), limited with `VOICELAB_LANES`. A VoiceLab
  failure falls back to the previous provider unless `VOICELAB_FALLBACK=false`.
  Hooked at five places only: `callOpenAI` / `callOpenAIStream` and
  `triggerAiScreening` in server.js, `callOpenAIModel` in hybrid-pipeline.js,
  `callVisionOCR` in ocr/routes.js. Embeddings are deliberately not routed —
  changing them means re-embedding the corpus. Prices come from
  `model-pricing.js` (list prices, 2026-09-23), overridable with
  `VOICELAB_PRICES` (JSON, USD/1M). Orbit spent whole helper budgets on hidden
  reasoning (completion = reasoning = 1024 tokens, empty text), so retrieval
  grade and query plan run on the cheap lane (`RAG_CORRECTIVE_MODE`,
  `LEX_PLANNER_LANE`, `standard` to revert); no max_tokens floor
  (`VOICELAB_MIN_MAX_TOKENS` off) and no reasoning parameter, none being
  documented; reasoning text is never used as an answer. Such an error
  carries the billed usage and token counts into the ledger. `MODEL_TELEGRAM` sets the Telegram
  answer model on its own (e.g. `voicelab/aisha-comet`), so the bot can be
  trialled without moving the website.
  Explicit ids pick a provider for side-by-side tests: `voicelab/<model>`
  (VoiceLab, needs only the key, never falls back) and `openai/<model>`
  (bypasses VoiceLab), e.g. `/api/admin/model-ab?a=voicelab/aisha-comet&b=openai/gpt-5.6-luna`.
- `src/ai/deepseek.js` (first for text since #442; `deepseek-flash` is
  V4.1 Flash since 2026-09-10; `deepseek/deepseek-v4-pro` and
  `deepseek/deepseek-flash-thinking` - thinking on, effort high - by explicit
  id only) and `src/ai/zai.js` (GLM, explicit `zai/glm-5.3-flash`
  only): see `docs/ai-routing.md`. Legal opinion: paid plans on
  `openai/gpt-6-sol`; `OPINION_MODEL`, `OPINION_MODEL_<PLAN>` and
  `OPINION_FALLBACK_MODEL` pick the models. A provider error is scrubbed of
  the key before it is logged.
  DeepSeek Search / Fetch (2026-10-27, owner: a Boshqaruv button; evaluation
  only, nothing in the pipeline uses them): `/app/#/boshqaruv/sinov` ->
  `POST /api/admin/deepseek-tools-eval` (master, `no-store`, one run at a
  time, 503 without `DEEPSEEK_API_KEY`), `src/services/deepseek-tools-eval.js`:
  5 questions with a known governing act - our lex.uz search pages (the
  pipeline's plan: AI planner terms, code / law by form, relaxation; no act
  downloaded) vs DeepSeek Search with `site:lex.uz` (place among 10) - and
  Fetch of VMQ-589, the Civil and Tax Codes (whole? the deciding line?);
  13 requests, each a ledger row (stage admin_test) priced per successful
  request (`REQUEST_PRICES`, $0.75 / 1 000, billed from 2026-11-01).
  A master can try any of them on the platform with no env change: the
  dashboard's "🧪" picker (`public/js/test-model.js`) sends
  `X-JAI-Test-Model`, applied by `src/ai/test-model.js` only for a database
  master and that one request (digest excluded); customers never see it.
- `src/ai/voicelab-speech.js` — Telegram voice via VoiceLab (`@voicelab/sdk`).
  STT: a voice note is transcribed, echoed back ("🎙 Savolingiz: …") and
  answered by the agent like typed text; on by default with the key
  (`VOICELAB_STT=off` to stop), and on failure the note goes to the human
  queue as before. TTS: a question asked by voice is also answered as a voice
  note in `VOICELAB_TTS_VOICE_ID` (off without it). TTS returns WAV; it is
  transcoded to OGG/Opus with `ffmpeg-static` so Telegram shows a voice
  bubble, else sent as WAV audio. Master-only checks:
  `/api/admin/voicelab/voices?language=uz`, `/api/admin/voicelab/tts?text=…`.
  Since 2026-11-11 (owner: ElevenLabs for voice messages, Gemini for
  transcription) the engines are chosen by two small modules. `src/ai/tts.js`:
  ElevenLabs (`src/ai/elevenlabs-speech.js`: `ELEVENLABS_API_KEY` +
  `ELEVENLABS_VOICE_ID`, model `ELEVENLABS_TTS_MODEL` default `eleven_v3`,
  `language_code` sent only with `ELEVENLABS_TTS_LANGUAGE`, MP3 transcoded to
  OGG/Opus, ledger row `elevenlabs/<model>` with characters and an unknown
  dollar cost) once it is configured, VoiceLab until then and as the
  fallback (`TTS_PROVIDER`, `TTS_FALLBACK=off`, `ELEVENLABS_TTS=off`); the
  bot's `sendVoiceReply` uses it; a master hears an engine first with
  `GET /api/admin/tts/preview?text=&provider=&voice=&model=&language=`.
  The answer's text goes to api.elevenlabs.io. Which ElevenLabs model reads
  Uzbek well was NOT checked here (its docs are unreachable from this
  environment) - the owner judges by ear. `src/ai/stt.js`: with
  `STT_PROVIDER` unset, Gemini 3.5 Transcribe first whenever
  `GEMINI_API_KEY` is set (it is, for OCR) and VoiceLab behind it;
  `STT_PROVIDER=voicelab` puts VoiceLab back first. The Gemini reply parser
  was never checked against a live call (`/api/admin/stt/compare` shows the
  raw reply); a failure falls to VoiceLab.
  (2026-12-25: every voice call had failed with "fetch failed" since cheerio
  1.2 / undici 7.30 (#639) - the upload set its own Content-Length, which
  Node's fetch doubled; never set Content-Length on a `fetch`. An iPhone
  records audio/mp4, not on Gemini's list: decoded to WAV first. Failures
  name the step and cause, and a master reads them on the page:
  `src/voice/dictate-messages.js`.) Moslashish names Google and
  ElevenLabs (USA) for voice; the interview consent says "Google yoki
  VoiceLab, DeepSeek". `tests/tts.test.js`, `tests/gemini-transcribe.test.js`.
- Telegram: a linked staff account's own messages (role master, lawyer or
  student — `src/bot/telegram-roles.js`) are never treated as questions. A
  linked customer (role `user`) or an unknown role is an ordinary user. An
  account counts as linked by `telegram_chat_id` (/link) or, in a private
  chat, by `telegram_user_id` (registration, the site's Telegram linking).
  Account actions (2026-10-20, `src/agents/account-tools.js`): typed or
  spoken (voice -> `src/ai/stt.js` -> the same agent), "limitim qancha?",
  "tariflar", "oxirgi savollarim", "akkauntni ulash", "ilovani och", "nima
  qila olasan?" are fixed read-only tools (intent `hisob_amal` + `action`;
  phrase list first, then the intent model; an unknown action is answered as
  a question): the caller's own balance, the catalogue, their last 5 bot
  questions, links. No AI call, no quota; nothing is paid or granted - such
  a step stays a link the person confirms on the site. "Akkauntni o'chir"
  (`delete_account`) is never a legal question: the bot explains what is
  removed, a button files one pending request per Telegram user
  (`src/services/account-deletion.js`, table `account_deletion_requests`),
  and a master carries it out or declines it with a reason in
  `/app/#/boshqaruv/ochirish`: personal fields scrubbed, web chats deleted,
  sessions revoked, bot texts replaced; tariff, usage and payment rows kept
  without personal data; staff accounts refused.
  A document order waits for its details 30 minutes (`DOC_INTAKE_TTL_MIN`,
  `intakeAt` stamped by `setConversationState`; 2026-10-22: a legal question
  asked 2.5 hours after choosing "Da'vo arizasi" was taken as the order's
  details); after that, or on its "❌ Bekor qilish" (`docin_cancel`), the
  next message is a new one. The intake texts name both ways (AI draft now,
  lawyer priced by the lawyer, nothing paid until agreed).
  Also since 2026-10-20 (landing promises): a linked account's bot Q&A is
  appended to its web chats (`src/services/telegram-history.js`, topic
  'telegram', one per Tashkent day); a paid document order in the bot can be
  drafted by AI as .docx for 1 `draft` unit (button `tgdraft_ai`); Workspace
  task status changes and due-today/tomorrow reminders go to linked members
  by the bot (`src/workspace/telegram-notify.js`, hourly, deduplicated in
  `workspace_telegram_reminders`, title/status/date only,
  `WS_TELEGRAM_NOTIFY=off`); a voice recording's summary can be sent to the
  user's own Telegram (`POST /api/voice/send-telegram`). Voice minutes are
  not metered (`/api/voice/balance` says so; no "X minutes" anywhere).
  Linking (2026-10-21 audit): `ulink_` refuses a Telegram held by another
  account in either column (the way out is `/unlink` in that chat) and
  detaches the account's old chat; `/unlink` clears both columns (private
  chat only); `/link` is private-only with 5 tries / 15 min; the site's
  link status reads the columns. A linked account gets the plan in the bot
  when granted and 3 days / 1 day before it ends (`src/services/plan-notify.js`,
  `tariff_expiry_notices`, `PLAN_NOTIFY=off`). Dictation: the chat's 🎙 button
  -> `POST /api/voice/dictate` (<= 2 min, measured, not metered, rate-limited,
  `VOICE_DICTATION=off`); the text lands in the box, never sent by itself.
  Recordings transcribe only with `VOICE_NOTES_ENABLED=true` (customers also
  `VOICE_NOTES_USERS=true`) and an STT engine; the page says which is missing.
  Channel gate (2026-11-04, `TELEGRAM_CHANNEL_GATE_ENABLED=true`, `REQUIRED_CHANNEL`
  default @bakhrom_abdimuminov): `checkChannelMembership` keeps "could not
  check" (`member: null`, e.g. the bot not an admin of the channel) apart
  from "not a member" - a subscriber was told "Hali obuna bo'lmadingiz";
  on an error `TELEGRAM_CHANNEL_GATE_ON_ERROR` open (default: let through,
  masters told at most once an hour) or closed (the button then says the
  check failed, never "not subscribed"); the site's free-access check keeps
  its old verification and writes nothing on an error. `/kanal` (master):
  the channel as Telegram sees it, the bot's role there, one's own status,
  the last error and what to do.
  Account help (login/OTP/password) is matched only on unambiguous account
  words, never "hisob…" in a legal question ("hisoblash" once routed wage
  questions to password reset). `/testmode` (master only, in memory, auto-off after 12 h) lifts that for one
  chat so the owner can try the bot, voice included, from his own account.
  Since 2026-10-13 a master in /testmode asks with no Sinov, limit or credit,
  like the test account below (`resolveMasterTestMode`): master role read
  from the database, own private chat, the 12 h session as the window, its
  own budget `TG_MASTER_TESTMODE_BUDGET_USD` ($5); `TG_MASTER_TESTMODE_UNLIMITED=off`
  restores the limits. Since 2026-10-22 (owner) that master also gets the AI
  draft and the claim agent with no unit and no Stars (`masterDraftTest`):
  nothing reserved or committed, the calls under the same test budget; a
  spent budget falls back to the ordinary rules.
  Separately, one ordinary (role `user`) account can be a test account
  (`src/bot/test-account.js`, `TG_TEST_ACCOUNT_*`): by the Telegram user id
  linked in `admins.telegram_user_id`, never a username; no daily limit or
  credit, but every check, the one-answer-at-a-time reservation and the
  per-request limits stay; its spend (ledger rows of its chat) has its own
  budget ($5 default, unknown cost priced at an assumed rate, never $0) after
  which the ledger refuses new calls; ends 48 h after `TG_TEST_ACCOUNT_SINCE`.
  Status: `/api/admin/telegram-test-account?username=…` (master only).
- Tariffs v2 (2026-10-04, `docs/tariffs-v2.md`): `src/rag/tariff-ledger.js`
  is the single source of prices and limits (`PLAN_CATALOG`: one-time Sinov
  5 chat + 1 + 1; Silver 199 000 / Gold 599 000 / Platinum 999 000 so'm per
  30-day period, Gold 3x and Platinum 5x Silver; no daily/weekly reset, no
  rollover) and of the reserve / commit / release ledger (`tariff_usage` +
  `tariff_periods`, atomic per payer, idempotent by job key). Linked Telegram
  and web accounts share one allowance; Stars credits are a separate balance.
  One-time services (2026-10-21, owner): `src/rag/one-time-products.js` -
  5 questions 15 000, AI draft 29 000, analysis unit 39 000, opinion unit
  49 000 so'm (to be changed with real demand); sold in the bot for Stars
  until Click/Payme are connected (`src/bot/one-time-sales.js`: signed `jsv1`
  invoice, Stars = so'm price at `STAR_PAYOUT_USD` 0.013, rounded up to 10,
  `ONE_TIME_STARS_<KEY>` overrides). A purchase is a `service_credits` row
  (unique charge id; migration 017): used only after the plan's own
  allowance, through tariff_usage rows with no period (`meta.pool =
  'one_time'`), never expires, shared by bot and site; a failed credit
  refunds the Stars; the paid draft or analysis then runs at once. Offered
  after the last Sinov answer, when a limit is spent (with the document the
  last answer pointed to), and when a draft or analysis has no unit. The
  1-Star / 4-answer pack is no longer offered (old invoices still honoured).
  Lawyer services: the lawyer's price is `quoted_price_minor` (so'm); the
  platform's share `LAWYER_COMMISSION_PCT` (0-50, unset = not recorded) is
  written with the quote (`src/services/lawyer-commission.js`); the customer
  gets the price in the bot when it is approved; payment is manual until a
  provider is connected. A delivered AI draft can be sent for lawyer review.
  Master view: `/app/#/boshqaruv/xaridlar` (`GET /api/admin/one-time-purchases`,
  `src/services/one-time-report.js`, read only): purchases, who, Stars,
  catalogue so'm price at the sale (not the Stars payout), units left per
  person and service; refunds listed, never counted.
  Document jobs are sized in units: max(pages/10, chars/40 000), signed PDF
  page counts (`docTicket`), never silently cut. A paid period is granted only
  by `POST /api/admin/tariff/grant` (idempotent `paymentRef`), never by the
  user. Subscriptions sold under v1 keep their rules as `legacy_v1` until they
  end. `src/rag/subscription-tiers.js` keeps the middleware (`enforceQuota`,
  `meterJob`, `meterDocument`), the free-access gate and the legacy rules.
  Every user-facing number (landing, tariff page, bot /start /help /balance)
  comes from the catalogue; `tests/tariffs-v2*.test.js` checks it.
  Economics: `docs/finance/tariffs-v2-report.md`, `scripts/tariff-scenarios.js`.
  A file attached to a chat does not buy a document service
  (`src/rag/document-job.js`): a question about it is one chat unit with
  the matching clauses, their definitions, referred clauses and exceptions
  (<= 20 000 chars, never just the opening pages; when that is not enough
  the answer must say so and not conclude); an analysis takes analysis
  units, a legal opinion opinion units, both are two jobs - each confirmed
  first (409 `DOC_COST_CONFIRM`, `confirmedJob`), never charged as chat too;
  two services are reserved in one transaction before any AI
  (`reserveMany`) and each is settled on its own section of the answer
  (`settleSections`: a delivered analysis stays paid if the opinion fails).
  Workspace does not run full analysis/opinion: such a request is routed to
  the AI section with no AI call and no quota (`createWorkspaceServiceRouting`);
  a clause question is one chat unit. In Telegram a PDF/DOCX (<= 5 MB, text layer) is offered
  for AI analysis for its document units, run only after the button that
  names them (`src/bot/telegram-documents.js`: reserve 'analysis', the
  website's own analysis, commit on delivery, release on failure); the other
  button, and every scan, photo or video, is the lawyer queue (no AI, no
  quota, told plainly, review not promised free). Individual discounts
  (`src/rag/tariff-pricing.js`, `tariff-offers.js`, table `tariff_offers`):
  master only, one user, one plan, one 30-day period, final price >=
  conservative cost / 0.80 (integers, min rounded up to 1 000, floors
  marked unmeasured), unknown cost blocks offers; the zero payment fee is a
  scope (no provider), so an offer is not redeemed through a provider or
  under another fee / cost model; redeemed once by
  `grant { offerId, paymentRef }`; `TARIFF_OFFERS=off` stops them.
  OCR (2026-10-06, `src/ocr/scan-limits.js`, `scan-store.js`) is a step of
  analysis, opinion or chat, never a service of its own: `scan-quote` counts
  pages on the server (no AI) and signs a ticket bound to file hash, account,
  service, size and 15 min; `ocr-image` needs `confirmed`, re-counts, checks
  the free-access gate and reserves the service (held 120 min, adopted by
  the service call) before the provider; it returns a `scanId`, never text,
  and the service endpoints load the text by `scanId` for that account only
  (`document_scans`, 7-day cache, analysis and opinion share one OCR). One
  document: Sinov 10, paid 30 pages. Chat scans draw the plan's `ocr` pool
  in pages (legacy v1: 1 per file). Providers (`scanLimits.ocrProviders`):
  images VoiceLab vision first when that lane is on (as before #411), Gemini
  with `OCR_IMAGE_PROVIDER=gemini`; PDFs Gemini (Developer API, thinking
  off); fallbacks unless `OCR_FALLBACK=off`. A PDF is read in 5-page chunks
  cut with `pdf-lib` (cap 1 536 x pages of the call, every page marked
  `=== PAGE n ===`); a cut or incomplete chunk is re-read in halves, one cut
  page once at 4 096; anything still cut, empty or missing fails the whole
  document - never cached, never analysed, service released, every call in
  the ledger. A cut reading is `providerAnswered` (no retry, no breaker).
  Only the Gemini-only route has a per-page figure ($0.010959 a PDF page, a
  planning estimate - not measured, not a hard maximum; images grow with
  pixels); any route reaching VoiceLab / OpenAI vision makes OCR cost
  unknown: offers blocked and the admin quote says why, nothing else
  changes. Parallel requests for one account and file share one OCR
  (in-process single flight - one Node process only).
  `marginReport` keeps cash (once, at payment), carried credit (not cash)
  and service revenue (price + credit in - credit out over the days run)
  apart; legacy revenue and refunds are unknown, never 0. Rollback is code,
  not data: `docs/tariffs-v2-rollback.md`; the 013 down file is for an empty
  test database only. The pilot runs on a master-only test entitlement
  (`grantTestEntitlement`, 1-336 h = up to 14 days since 2026-10-28, 48 h
  default; quotas and budget cover the whole period; the 14-day CustDev
  pilot's suggested grant is in `docs/tariffs-v2.md` §10;
  `tariff_periods.source = 'test'`: no price, no
  paymentRef, no revenue, admins.tariff_* untouched, spend reported apart)
  with a total AI budget (`src/ai/test-budget.js`): each request holds its
  per-request limit before its first AI call, and inside it every provider
  attempt (retries and fallbacks too) reserves its maximum cost first
  (`model-pricing.callCostBound`: known price, UTF-8 input bound, an output
  cap that also caps reasoning, GPT-6 x2). Strict mode refuses calls with no
  provable bound (Gemini thinking, VoiceLab credits, HF, images, web
  search); 'estimated' mode runs them at a stated estimate as reported risk.
  Not a hard dollar guarantee: it holds only as far as the price table is
  right. Every `usageLedger.track()` call must pass `bound`. Rollback uses
  `MAINTENANCE_MODE=on` (503 on the API, bot notice) before the SQL.
- The bot's free daily question (2026-12-04, B1 of the focus design; the
  owner: 1 a day a person, at most $1 of AI a person a month, $200 a month
  for everyone): `src/rag/free-daily.js`, migration 051 (an index only). A
  Telegram user with no paid or test plan who is a member of
  `REQUIRED_CHANNEL` gets one delivered legal answer a Tashkent day - tried
  FIRST in `claimTelegramAnswer`, before the Sinov and bought questions (they
  stay for a second question of the day); a paid plan is untouched. The
  answer is a `tariff_usage` row with no period and `meta.pool =
  'daily_free'` (`PLAN_CATALOG`'s sibling `FREE_DAILY` holds the figures), so
  commit / release by job key and the one-answer-at-a-time rule are the
  ledger's own: a released answer does not use the day up. Caps per Tashkent
  calendar month are AI spend read from `llm_spend_log` by the request ids of
  the pool's rows (released ones too): known cost + calls of unknown cost at
  `FREE_DAILY_UNKNOWN_CALL_USD` (0.001, an assumption) + a row with no ledger
  request at the planning price of an answer; a cap means "no room for one
  more planned answer"; unreadable spend gives nothing. Membership is read
  through the bot (`setMembershipCheck(checkChannelMembership)` in bot.js; no
  check registered = nothing free, so every other process and test is
  unchanged; "could not check" follows `TELEGRAM_CHANNEL_GATE_ON_ERROR`),
  whether or not the gate itself is on - the legal bot must be an
  administrator of the channel. A free answer is text only (no TTS); the
  line under it says what a second question today draws on; the refusal
  when nothing is left opens with why there is no free question (used today
  / not a member, with the channel button / a monthly cap) and /balance,
  /start and the plan list name it (`tariff-texts.js` `freeDailyOffer`,
  `freeDailyLine`). Master: `GET /api/admin/free-daily` and the block on
  Boshqaruv -> "Bir martalik xaridlar" (counts and dollars, never a
  question). `FREE_DAILY=off`, `FREE_DAILY_USER_USD`, `FREE_DAILY_TOTAL_USD`
  (`off` = no total cap). `tests/free-daily.db.test.js`.
- `src/agents/harness.js` (2026-10-21) — the agentic harness: a workflow is a
  fixed list of steps (tools); the harness enforces `maxSteps` / `maxMs`,
  keeps a trace (label, status, ms, short note - never prompts or raw model
  text), stops on a failed required step or a deliberate halt
  (`needs_input`). First workflow: `src/agents/workflows/claim-draft.js`
  (da'vo arizasi: intake no AI -> issues -> lex.uz retrieval -> basis whose
  quotes must be in the source word for word, else dropped and counted ->
  the drafting generator told to cite only that basis -> mechanical check:
  articles outside the basis, figures not in the facts, missing claim parts;
  warnings only). Route `POST /api/agent/claim-draft`
  (`src/agents/agent-routes.js`): missing facts 422 before any charge or AI;
  1 `draft` unit reserved, committed only when a draft came out. Page:
  `/app/#/agent/dava` (`public/app/agent.js`). In the Telegram bot
  (2026-10-22, `src/agents/telegram-claim.js`, `TG_CLAIM_AGENT=off` to
  stop): a da'vo arizasi order's "AI loyiha" runs this workflow - one cheap
  call reads the free text into the fields (only what it says), missing
  facts are asked for with the unit released and the next message resumes;
  the steps update one message; the .docx, then the basis with lex.uz links
  and the warnings; the unit is committed on delivery. It does not touch
  `/api/legal-chat`. Second workflow (2026-10-22):
  `src/agents/workflows/tabular-review.js` - tabular review, up to 20
  documents x 10 questions: per document the clauses matching the questions
  (`selectExcerpt`, <= 20 000 chars, the row says when a long document was
  read in parts), one AI call per document (4 at a time; a failed document
  is a failed row), each cell's quote checked word for word in the document
  (page from `[Sahifa n]`; unverified cells keep the answer, marked) - a found
  quote proves the words are there, not that the answer is right. Route
  `POST /api/agent/tabular-review`: one `chat` unit per document,
  reserved together (`reserveMany`), committed per row read, released per
  row failed. Page `/app/#/jadval` (`public/app/tabular.js`, CSV export);
  a scan goes through the shared OCR step (`J.readFile` -> scan-quote ->
  confirmed ocr-image, service `chat`: the OCR pages from the plan's pool)
  and is sent as `scanId` (this account's only, from `document_scans`;
  `=== PAGE n ===` marks give the page). Stage 2 (2026-10-28): up to 100
  documents (`TABULAR_MAX_DOCS`, <= 200), 20 MB body; the run keeps the
  columns and each document's excerpt only (`prepareInput`); extraction is
  one checkpointed step per 10 documents; the run carries its own AI limits
  (docs + 8 calls, $0.05 a document, min $1, `TABULAR_RUN_USD_PER_DOC`; 15 s
  a document, <= 20 min); a run stopped by its limits or a cancel shows and
  charges the rows it read and releases the rest (`verifyRows`); a `choice`
  column (2-8 options, an answer outside them is "Topilmadi"); row tags in
  the run's result (`PUT /api/agent/runs/:id/tags`); Excel `POST
  /api/agent/tabular-review/export` (`tabular-export.js`, every cell text,
  never a formula); the page reads files 3 at a time, sends more than 10
  documents `async` and follows them at `#/jadval/<runId>`. Not yet run on
  100 real documents with live AI. Third workflow (2026-10-22):
  `src/agents/workflows/playbook-review.js` - a contract against a firm's
  own rules (not the law): clauses matching the rules (`selectExcerpt`), one
  AI call (mos / farq / yoq / noaniq, the clause's words, a note, a proposed
  wording from the rule's preferred text), quotes checked word for word with
  pages; "mos" with no quote found becomes "noaniq". Four built-in playbooks
  (one side's negotiating preferences, never statements of law); own ones in
  `playbooks` (migration 018, 30 per account, owner-only CRUD
  `/api/playbooks`). `POST /api/agent/playbook-review`: analysis units by the
  contract's size (docUnits, page marks not counted), committed on a
  result; a scanned contract comes as `scanId` from the OCR step for
  `analysis`, and the analysis units that step held are adopted
  (`heldScanJob`) - never charged twice. Page `/app/#/playbook`
  (`public/app/playbook.js`, editor, Word report). In the Word / Google
  Docs pane (2026-10-28, `public/word/taskpane.js`, `shared.js`
  `playbookItems`): the same review; farq / yoq / noaniq become comments
  ("mos" only counted), a found "farq" clause's proposal goes in with Track
  Changes, the rule is written "Qoida:", never "Asos:"; "Ishga saqlash"
  links the run to a matter. The pane token opens `GET /api/playbooks`,
  `POST /api/agent/playbook-review`, `GET /api/agent/runs/:id`,
  `GET/POST /api/matters`, `POST /api/matters/:id/items` (`bearerAllowed`)
  and passes `requireSameOrigin` (a browser never sends it by itself).
- `src/matters/` (2026-10-28, PR-A of the roadmap) — Matters: one legal
  matter and the links to its chats, scans and notes (migration 019,
  `/api/matters`). A link is checked to be the caller's own; another
  account's matter is 404. Attached to a Workspace, its members write and
  viewers read. Paid plans keep 200 open matters, Sinov 1. A scan held by an
  open matter does not expire; 30 days after the last one closes. Account
  deletion removes matters and scans. No AI, no unit; `MATTERS=off`.
  Client portal (2026-11-05, design `docs/design/mijoz-portali.md`, accepted
  with all proposals: P1a server -> P1b pages -> P1c bot -> P2 messages ->
  P3 document requests -> P4 log -> P5 optional). P1a (migration 047,
  `src/matters/portal.js`, no AI, no unit): the client of one matter is any
  account with no plan and never a Workspace member (`matter_clients`);
  whoever writes the matter invites by a one-use link (24 random bytes, only
  the sha256 kept, shown once, `PORTAL_INVITE_DAYS` 7, revocable; a person who
  already reaches the matter is refused, `PORTAL_MAX_CLIENTS` 10); the client
  sees only the stage (`matters.client_stage`, received / in_progress /
  waiting_client / in_court / done, with `matter_stage_history`), deadlines
  marked `client_visible`, notes written for the client and documents shared
  from the sharer's OWN library as a sealed copy (`matter_client_items`, AAD
  `matter_client_items.body:<matter>:<id>`; the library row is never read
  again) - never the matter's summary, notes, chats, agent results or
  Workspace; anything else 404; a closed matter stays readable 30 days
  (`matters.closed_at`). Lawyer: `/api/matters/:id/portal` GET and
  `.../stage|invites|clients|deadlines|items`; client: `/api/portal`,
  `/api/portal/invite/:token[/accept]`, `/api/portal/:id[/items/:item|/leave]`;
  writes same-origin. Account deletion ends the person's client rows.
  `MATTER_PORTAL=off`. `tests/matter-portal.db.test.js`.
  P1b (#571, `public/app/portal.js`): the "Mijoz portali" card on a matter
  page (stage, clients, the invite link shown once, deadlines with "Mijoz
  ko'radi", notes, documents from Hujjatlarim) and the client's `#/portal`,
  `#/portal/<id>`, `#/portal/taklif/<token>`; nav "Yuristdagi ishlarim" for a
  client only. P1c (2026-11-06, `src/bot/telegram-portal.js`, no AI): the
  invite also comes as `t.me/<legal bot>?start=mpi_<token>` (the same one-use
  token; held 15 min for that Telegram user, never in a button; "Qo'shilish"
  `mpj_y` makes the account from the Telegram identity when there is none);
  "ishlarim" carries "📁 Yuristdagi ishlarim" (`mpl`) for a client; `mpm_<id>`
  the matter's card (stage, visible deadlines, client notes, documents),
  `mpd_<item>` a shared document as a .txt file - each read through
  portal.js; the notifier (`createPortal({ notify })`): a stage change, a
  note, a document or a deadline made visible becomes ONE message per linked
  client per burst (`PORTAL_NOTIFY_DELAY_MS` 20 s, in memory): the matter's
  title and what changed with "Ochish" - never a note's or document's text.
  `PORTAL_TELEGRAM=off` stops the notices. `tests/telegram-portal.db.test.js`.
  P2 (2026-11-07, migration 048, design §P2): one conversation per matter
  between the lawyer side and its clients, apart from the Workspace room chat
  (`matter_messages`, body sealed AAD `matter_messages.body:<matter>:<id>`;
  `matter_message_reads` for unread counts). `portal.messages` / `sendMessage`
  / `unread`: the lawyer side writes (whoever writes the matter; a viewer
  reads), a client writes while the matter is open and reads it in the closed
  matter's 30 days; anything else 404; <= 4 000 chars, `PORTAL_MSG_RATE` (30)
  a sender a matter in 10 minutes; reading marks it read; a staff reader of a
  client's words goes to the access log (E6b). Routes
  `/api/matters/:id/portal/messages` and `/api/portal/:id/messages` (GET,
  POST same-origin); the panel and the client's list carry `unread`. The
  other side is told at once (`createNotifier` kind 'message', not batched): a
  lawyer's message goes to the linked clients WITH its text ("✉️ Javob
  yozish" `mpw_<id>`, "📂 Ochish"); a client's to the matter's owner and
  whoever answered on the lawyer side, in their own Telegram, with a link to
  the matter page. In the bot `mpw_` (the client's own open matter) puts the
  chat in `portal_message` (30 min): the next text or voice note is sent as
  the client's message (source 'telegram'), intercepted before the agent -
  never a question, a request or an AI call; "bekor" leaves; the matter card
  shows the last 3 messages and the write button. No AI reads or answers the
  conversation, no unit. Account deletion replaces the client's words with
  "[xabar o'chirilgan]" (design answer 7). Pages: "Yozishma" on the lawyer's
  portal card (once a client joined) and on `#/portal/<id>` (mine on light
  blue), "N ta yangi xabar" on the client's list. `tests/matter-messages.db.test.js`.
  P3 (2026-11-10, migration 049, design §P3, `src/matters/portal-files.js` as
  `portal.files`, no AI, no OCR, no unit): the lawyer side opens a document
  request (`matter_doc_requests`: title, optional date, open / done; removing
  it leaves its files in the matter); a client uploads a file while the
  matter is open - to a request or to the matter - on the site (multipart)
  or by sending it to the bot. `matter_client_files` + the bytes apart in
  `matter_client_file_data`, sealed (AAD `matter_client_files.data:<matter>:<id>`)
  with the original's sha256; a download is opened, checked against it and
  sent as an attachment (nosniff). 20 MB a file (`PORTAL_FILE_MAX_MB`), 200 a
  matter, 2 GB over the matter's Workspace or the owner's own matters
  (`PORTAL_FILES_MAX_BYTES`), a fixed type list (pdf, doc(x), xls(x), txt,
  rtf, jpg, png, webp, heic), the same file twice 409, a file that already
  looks sealed refused. A client sees and removes only their own files; the
  lawyer side sees all (a viewer reads); anything else 404; a staff reader is
  in the access log. Routes `/api/matters/:id/portal/requests[/:rid]`,
  `.../files/:fid[/content]`, `/api/portal/:id/files[/:fid[/content]]`.
  Nothing reads a file: the lawyer's "Nima qilaylik?" downloads it into the
  ordinary document door (`J.readFile` -> U3's card) - a text PDF / Word lands
  in the lawyer's own Hujjatlarim, a scan shows its OCR price first and counts
  against the lawyer's limit. Bot: a document or photo sent in a private chat
  by a client with an open request is held 15 min and asked about ("qaysi
  so'rovga?": a button a request `mpu_<request>`, files sent within a minute
  are one question, "Bu yurist uchun emas" `mpu_x` sends them on their
  ordinary way) before the AI-analysis offer and the lawyer queue; the matter
  card lists the open requests. Notices: a new / received request joins the
  clients' batched message; an upload goes at once to the matter's owner and
  the request's author (who, matter, file name - never the file). Account
  deletion removes the person's uploaded files. Pages
  (`public/app/portal-files.js`, `J.portalFiles`): "Mijozdan hujjat so'rash" on
  the lawyer's card, "Yurist so'ragan hujjatlar" on `#/portal/<id>`.
  `tests/matter-files.db.test.js`.
- `src/agents/runs/` (2026-10-28, PR-B) — agent runs (migration 020): the
  claim draft, tabular and playbook routes are a service each (`prepare` no
  AI + reservation held with `meta.holdUntil` 45 min, `run` the harness,
  `settle` commit / release and the reply). The route queues an
  `agent_runs` row and waits for it (same reply + `runId`; 202 on
  `async: true` or a long queue); `worker.js` in this process takes runs
  under a 90 s lease (`FOR UPDATE SKIP LOCKED`, `AGENT_RUN_CONCURRENCY` 2,
  one per person), checkpoints each step (`agent_run_steps`), resumes a run
  whose worker died without re-running finished steps, fails and releases
  after 3 attempts; each run is its own usage request (60 calls, 15 min,
  $1, `AGENT_RUN_MAX_*`) and gets the pilot test budget. Input and step
  outputs are emptied when the run ends; results kept 90 days or while a
  matter links them. `/api/agent/runs[/:id[/events|/cancel]]` (own only,
  404 otherwise). `AGENT_RUNS=off` runs in the request as before; the
  Telegram claim agent is a run since X8a (2026-11-11, below).
- Planner agent (2026-10-28, PR-D): `src/agents/tools/index.js` (matter_context,
  doc_excerpt, lex_search, answer, verify - wrappers of existing code),
  `src/agents/planner.js` (one cheap call, not charged; the server checks the
  plan with no AI: known tools and args, `after` only to earlier steps, <= 12
  steps, <= 4 searches, one answer, verify last, documents only from the
  matter; one retry, then a fixed plan), `src/agents/planner-routes.js`
  (`POST /api/agent/plan` -> a run `awaiting_approval`, nothing reserved;
  `POST /api/agent/runs/:id/approve` reserves the price and queues it; the
  `planned` executor runs the steps; the chat unit is committed only with a
  verified answer). `AGENT_PLANNER` master (default) / gold / all / off. UI:
  the "Agent topshirig'i" card on a matter page (master only for now).
  PR-E: steps with `after` run as a graph in the harness (<= 3 at once,
  `AGENT_PLAN_PARALLEL`; a failure, halt, cancel or limit starts nothing new,
  running steps finish and are recorded); the answer waits for every earlier
  step, verify for all. `ask_user` (once, before the answer) stops the run
  `needs_input` (units released, input and checkpoints kept);
  `POST /api/agent/runs/:id/input` reserves again and requeues; unanswered
  7 days -> cancelled.
  PR-F (Telegram): the planner is a service (`createPlannerService`:
  plan / approve / answer / cancel / attachTelegram) shared by the web
  routes and the bot. "agent: <topshiriq>" (typed or a voice note) ->
  `agent_task` -> the plan with `agp_y_` / `agp_n_` buttons; approving sends
  one status message whose id goes into the run's input (`telegram`), the
  worker reports steps and the end through `src/agents/runs/notify.js` (the
  bot's notifier, `src/bot/agent-runs.js`): the answer in Telegram Markdown,
  or the question - the chat's state `agent_answer` makes the next message
  the answer ("yo'q" is an answer there; only "bekor" stops it). A staff
  account reaches this only in /testmode (staff messages are not questions).
  PR-G: `docs/quality/agent-eval.md` - 24 synthetic cases
  (`docs/quality/agent-eval/cases.json`, all `reviewed: false` until a lawyer
  reviews them; no article numbers guessed), a scorer with no AI
  (`scripts/lib/agent-eval-score.js`: delivered, asked, acts, structure,
  must_say, must_not_say, verification) and `scripts/agent-eval.js` (dry by
  default; live only through a running server's API as a master session,
  with `AGENT_EVAL_LIVE=yes` and `--approve <runSha>`). Only reviewed cases
  speak for quality.
- Matter commands by voice or text (2026-10-28, owner): `src/matters/commands.js`
  - anchored uz / ru phrases (no AI, <= 300 chars: "ishlarim", "yangi ish och:
  …", "<ish> ishiga yozuv: …", "<ish> ishini ko'rsat / yop / qayta och",
  "мои дела", "новое дело: …"); a matter is found by its words, an unknown or
  ambiguous name is asked about, never guessed; close / reopen need a
  confirmation (a 10-minute token of that account, used once, in memory).
  Telegram: `classifyDeterministicIntent` -> `ish_amal` (typed, or a voice
  note after STT), the linked account of any role, buttons `mtc_y_` / `mtc_n_`
  in bot.js. App: `POST /api/matters/command` and the command bar with 🎙
  (dictation) on the Ishlar pages. No AI, no unit; `MATTERS=off` stops it.
  `tests/matter-commands.test.js` scans every string in tests/ for false hits.
  Export (2026-10-28, roadmap stage 2): `GET /api/matters/:id/export?format=
  pptx|xlsx` (`src/matters/export.js`, deck written by `src/exports/pptx.js`
  with jszip - pptxgenjs was not added, it depends on the npm package
  "https"): built only from what the matter holds (summary, notes, chats,
  the linked agent results via `store.results`, read with the matter's own
  access), no AI, no unit; the deck ends with "AI material, not a final
  opinion"; xlsx cells are text, never formulas.
  Excel files (2026-12-17, audit: package majors): the npm package `xlsx` was
  removed (its npm releases stopped at a version with open advisories, and
  exceljs brings its own). `src/exports/xlsx.js` writes and reads .xlsx on
  jszip: `writeXlsx` gives inline-string or number cells only (never a
  formula, so "=HYPERLINK(..)" stays words), widths and a header filter;
  `readXlsx` returns rows of strings. Used by the matter export, the
  tabular-review export, /api/export-excel and scripts/eval-review-sheet.js.
  `tests/xlsx-export.test.js`.
  Spoken commands are checked (2026-10-28, owner: "Pudratchi" was heard as
  "Qudratxo'ja" and a matter opened under that name): the app's 🎙 puts the
  text in the box and never runs it; in Telegram a spoken "yangi ish" /
  "yozuv" is shown as heard with buttons (as heard / as the glossary
  suggests `mtc_a_` / cancel), and the next short typed message (not a
  question, not a command, 10 min) replaces the heard name or note
  (`correctPending`). `src/voice/glossary.js`: no engine here takes a
  vocabulary, so after STT a word that is not a known legal term (or a
  suffixed form of one) but shares most of a term's stem is suggested -
  never replaced (a real name stays as said); `/api/voice/dictate` returns
  `suggestions`, the chat names them in a toast.
  Per account (2026-10-28, owner; migration 021 `voice_glossary`,
  `src/voice/user-glossary.js`): a `fix` (heard -> term) is learned when the
  person picks a suggestion, corrects the heard words before running (same
  word count, <= 3 words) or types a correction in the bot; a `word` when they
  keep a heard word against a suggestion, or add a name by hand; their own
  fix is suggested first, their own words are never flagged. "Lug'atim" on the
  Ishlar command bar lists, adds and deletes (`/api/voice/glossary`); 500
  rows an account (a learned row makes room, hand-made rows stay); account
  deletion removes it. Still suggestions only - never a replacement.
  Voice commands level 2 (2026-10-29, owner; design `docs/design/ovozli-buyruqlar-2.md`,
  accepted with all proposals, §9): a spoken command in the
  chat or the Ishlar command bar becomes a card with [Bajarish] [Savol
  sifatida yuborish] [Bekor] - never run by speaking alone; one catalogue
  with no AI (`src/voice/commands.js`, to come); payments, deletion and
  sending to others are never voice commands. Level 1 (a mic in every field,
  #520; the command bar's mic in the same place, #529) is live.
  V1 (2026-10-29): `src/voice/commands.js` - the catalogue: `open` (pages:
  Hujjatlarim, Ishlarim, Hujjat tahlili, da'vo arizasi / hujjat tayyorlash,
  Jadvalli tahlil, Playbook, yangi / oxirgi suhbat, Suhbatlarim, Yozuvlar,
  Jamoa, Advokatlar, limit / hisob, Tariflar, Moslashish), `matter` (the
  matter commands passed through, run as spoken: writes wait for their own
  confirmation) and `blocked` (account / document / chat deletion, paying,
  sending to Telegram or a lawyer - only the page is offered); uz in both
  alphabets and ru; in the chat only a spoken text counts (`voice: true`).
  `POST /api/voice/command/parse` -> a command with a token (nothing runs),
  `POST /api/voice/command/run` (the token: once, that account, 10 minutes)
  (`src/voice/command-routes.js`, same-origin, no AI, no unit,
  `VOICE_COMMANDS=off`). `tests/voice-commands.test.js` scans every string of
  tests/ and both evaluation sets for false hits. The cards in the app are V2/V3.
  V2 (#532): in the chat a spoken text that is a command becomes a card
  (`J.voiceCard` in `public/app/chat.js`); typing closes it. V3 (#533): the
  Ishlar command bar uses the same card. V4 (2026-10-30): `context` commands,
  chat only and spoken only, a card only when there is something to act on -
  copy the last answer, the last answer as Word, attach the chat to a matter
  (the named open matter, `run` with `context.chatId`; no name, none or
  several -> the page's matter picker) and "shu hujjatni tahlil qil" (the
  composer's or the chat's last document opens Hujjat tahlili at the service
  choice, the cost confirmation unchanged; "hujjatni tahlil qil" without
  "shu" is still the page). After it (#536): a nameless "yangi ish och" asks
  for the name - the Ishlar bar waits for it (spoken by its 🎙 or typed, then
  Bajarish), the chat card shows its own name field with a mic (`.vc-name`).
  Voice agent PR 1 (2026-12-24, owner: "Ha, 1-PRni boshla"; replaces "opening
  waits for the button" of §9): `src/voice/actions.js` is the register - each
  action's level (1 at once, 2 as heard + yes, 3 price + yes, 4 last press by
  hand) and how it goes back; what is not in it never starts by itself. A
  level 1 command runs at once (`command.instant`, `VOICE_INSTANT` = master by
  default / all / off) and says so in `J.voiceBar` ([Orqaga], [Savol sifatida
  yuborish]); a matter write skips the first card and goes to its own "as
  heard" confirmation with [Tuzatish] (`{ correct, value }`), then has
  [Qaytarish] (`{ undo }`, 10 minutes, once; a new matter only while empty).
  New phrases, app only: nine pages, dark / light, and `FINDS` (a chat or
  document by name through `src/search`; one opens, several open the search
  window). An attached file, a running answer or an unsaved chat keeps the card.
  Voice agent PR 2 (2026-12-25, owner: "Ha, boshla"): the "Buyruq" button of
  every page - `public/app/command.js`, in the header on a computer, a round
  one in the middle of the bottom row on a phone, in the header of the editor
  there. Who sees it: `GET /api/voice/command/button`, `VOICE_BUTTON` = master
  by default / all / off, and only with dictation on; the last answer is kept
  in the browser so the row does not change after it is drawn. One press
  listens and stops by itself 1.8 s after the words (`J.speechEnd`; 30 s at
  most); the recording goes to `/api/voice/dictate`, the text to `parse` with
  place `button` (migration 057), the result is the same `J.voiceCard` inside
  a fixed window that moves nothing. Several matters under one name (any
  matter command) or several documents: a numbered list, pressed or said
  ("ikkinchisi", `J.pickSpoken`); `run` answers `again`, a token for the same
  command, sent back with `matterId`. No command: nothing is done, the words
  are corrected, sent as a question or said again. The actions of the open
  chat come from `J.openComposer`; a draft there, a file, a running answer or
  an unsaved chat keeps the card with [Bajarish]. "yozuv qo'sh ..." needs no
  colon any more. `tests/voice-button.test.js`.
  After the owner's first try on a phone (2026-12-25): the button's recording
  is read as Uzbek and as Russian at once (`src/voice/command-speech.js`; the
  page's language says nothing about a one-second command) and the reading
  that is a command wins; `/api/voice/dictate` with `place=button` answers
  with the command itself, a known page opens without waiting for `run`
  (`direct`), the end of speech is 1.4 s. Uzbek written down in Cyrillic is
  read again in Latin letters (`parse`). New `UI` commands, done by the page
  (`J.voiceUi`): back, refresh, language, scroll, search; `leaves` marks those
  that leave the page, so a draft waits for [Bajarish]. The log line
  `[VOICE] command: ... ms` says how long the reading took. On a phone the
  account menu (`#mePop`) opens over the side panel, and the language is in
  the panel itself (`#sideLang`).
  V5 (2026-10-30, migration 035): in Telegram an open / blocked command,
  typed or spoken, is answered with its link and one URL button (intent
  `ilova_sahifa` after the matter and account actions, `appPath`; nothing is
  done in the bot; MATTERS=off drops "Ishlarim" there too). Except
  "hujjatlarim" (2026-10-30, owner: a link made the person leave the bot):
  `src/bot/telegram-library.js` lists a linked account's library in the chat
  (name, pages, date - never the text; 8 newest, the rest "on the site"),
  a button a document (`tglo_<id>`) opens its card naming the analysis
  units, `tgla_<id>` runs the bot's own paid analysis
  (`telegram-documents.runAnalysis`, no lawyer-queue button for a library
  document); another account's id is "not found"; a PDF / Word sent to the
  bot by a linked account is saved to the same library (`saveToLibrary`).
  `tests/telegram-library.test.js`.
  `voice_command_events` (`src/voice/command-events.js`): place, kind,
  action, outcome (shown / run / ask / as_question / cancel), voice or text,
  lang, time - never the text, never the account; the card's [Bekor] and
  [Savol sifatida] call `POST /api/voice/command/event`; a failed write never
  stops a command; `VOICE_COMMAND_EVENTS=off`. Weekly view: Boshqaruv ->
  "Ovozli buyruqlar" (`/app/#/boshqaruv/ovoz`, `GET /api/admin/voice-commands`,
  master), with the question share (as_question / shown) as the
  false-recognition signal.
  Live text (2026-12-25, owner: "Ha, chiqar va boshla"): the words appear in the
  window while the person speaks. The page sends 16 kHz PCM (`pcm-worklet.js`)
  to our own WebSocket `/api/voice/live` (`src/voice/live-speech.js`, attached
  beside the editor's; same Origin, session, `VOICE_BUTTON`, one an account),
  which passes it to two Gemini Live sessions, uz-UZ and ru-RU
  (`src/ai/gemini-live-transcribe.js`, `GEMINI_LIVE_STT_MODEL` =
  gemini-transcribe-live-1); the key never reaches the browser. A plain
  command on the screen and half a second of quiet: it runs without waiting for
  the rest of the silence. The recording is made beside it and is sent as before
  when the live text gives nothing (`off`, a cut socket, 2.6 s); a master sees
  why. `VOICE_LIVE=off` leaves the recording alone. `tests/voice-live.test.js`.
  Other words for a page and a thing's name (2026-12-26, the owner's phone test):
  `LOOSE` in `src/voice/commands.js` takes off "ro'yxati", "menga", endings and
  the verb, and what is left must be a page's name in full ("navbatlar
  ro'yxatini och"); a bare name and "laylo hujjati" / "laylo kelishuvini och"
  only for the button. The queue and Boshqaruv: staff only (`describe`). Search
  by name looks for the words as typed, then without "hujjat", "och" and
  endings, then in the other script (`public/js/find-words.js`, shared by the
  server and the pages). iPhone: every field is 16px, or Safari zooms the page.
  The day's plan (2026-12-26, owner: "bugun nima ishlarim bor" shows the day's
  hearings with their times, client meetings, whatever is due): page `#/kun`
  (`public/app/agenda.js`), `src/agenda/agenda.js` (`/api/agenda`, `AGENDA=off`),
  rows in `matter_deadlines` (migration 058: kind, time, done; a row may have no
  matter, then `owner_id` is whose it is) plus Workspace tasks assigned to the
  person. Days are Tashkent's. By voice (`src/voice/agenda-commands.js`, no AI):
  showing opens at once; adding and moving come back as a filled form, nothing
  is written before [Saqlash]; removing by hand only. A client still sees only
  rows marked for them. `tests/agenda.test.js`, `tests/agenda.db.test.js`.
  The documents' names (2026-12-26, owner): `public/app/names.js`, the rule for
  a tidier name in `public/js/tidy-name.js` (no AI, the text is not read): all of
  them as a list to correct and apply, or one ("... hujjatini ... deb nomla",
  library or editor). Nothing is renamed by speaking alone; undo after.
  Voice commands a period (2026-12-26, owner: a monthly limit for each user,
  in minutes): `src/voice/command-limit.js`, numbers in `VOICE_COMMANDS` of
  `src/rag/tariff-ledger.js` (Sinov 3 minutes once, Silver 50, Gold 150,
  Platinum 250 in 30 days; `VOICE_LIMIT_SILVER` etc., in minutes, change them
  at once, `VOICE_LIMIT=off` stops counting). Counted in seconds of the sound
  sent to the engine (`tariff_usage.credits`, service `voice`), shown in
  minutes: the "Buyruq" button, live text or its recording, once; not a typed
  command, dictation or the bot's voice notes; staff are not metered. These
  rows are left out of every count of questions (keep it so in a new query).
  `/api/voice/command/button` and each answer carry `voice` (limit, used, left
  in seconds, endsAt); the window says when a tenth is left and takes a typed
  command when none is. `tests/voice-limit.test.js`,
  `tests/tariff-race.db.test.js`.
- `src/editor/` (2026-10-30, D1 of `docs/design/hujjat-muharriri.md`; owner:
  every plan, sharing by link with any platform user later in D3, AI
  spelling from the AI limit plus our own rule checker in D5): a document
  edited in the app - an AI draft ("Muharrirda ochish" on the draft and
  claim pages), a Word / PDF / .txt opened from Hujjatlarim ("Word / PDF
  ochish", `POST /api/editor/import`: Word keeps headings, bold, lists,
  tables, links and alignment - mammoth plus an alignment marker; headers /
  footers, footnotes, comments, tracked changes and pictures are named in a
  banner, a scan is refused), a library document (paragraphs) or blank.
  Page `#/muharrir/<id>` (`public/app/editor.js`): an A4 sheet with page
  lines, toolbar (block, font, size, B I U S, colour, highlight, alignment,
  lists, table, undo / redo), autosave after 1.5 s, versions (auto every 10
  minutes, named, restore keeps the current text first), Word export
  (`html-to-docx.js` now writes colour, highlight, font and size) and PDF by
  the browser's print dialog (print CSS shows the sheet only). The editor
  is TipTap 3.31.4 built once into `public/vendor/editor/` (MIT, see its
  README / LICENSES.txt), loaded only on that page. Storage (migration 036):
  `doc_editor_documents` / `doc_editor_versions`, HTML cleaned by
  `src/editor/sanitize.js` (the editor's own markup only; attribute values
  are written raw, so a quote or space in an href or font name drops it) and
  sealed (AAD by document / version); owner only (404 otherwise); a save
  names its `revision` - a stale tab gets 409 and stops saving; 300
  documents an account (`EDITOR_MAX_DOCS`), 2 MB each; account deletion
  removes them; `EDITOR=off`. `tests/editor.test.js`, `tests/editor.db.test.js`.
  D2 (2026-11-01, migration 037, `src/editor/comments.js`): comments - the
  anchor is a `comment` mark in the document (`<span data-comment="<id>">`,
  added to the vendored bundle; light blue, the owner's rule), the row holds
  author (an account, or a Word author's name), text and the commented words
  (sealed, AAD by comment), replies one level deep and resolution; a side
  panel (Ochiq / Hal qilingan, reply, resolve, edit own, delete - its anchor
  goes too; the cursor on commented words opens its card, a card selects its
  words; a comment whose words were deleted says so). Word files bring their
  comments (comments.xml + commentsExtended: author, date, replies, done) on
  the exact words (range markers through mammoth); the Word download writes
  the open threads as Word comments (replies as lines, resolved ones left
  out).
  D3 (2026-11-01, migration 038; owner: any platform user by link, every
  plan): sharing - `src/editor/access.js` (owner / editor / commenter /
  viewer; anyone else 404, a member below the need 403; store, comments
  and versions go through it), `src/editor/sharing.js` (a link per role,
  commenter by default, only its sha256 kept, shown once, 7 days
  `EDITOR_INVITE_DAYS`, revocable; `#/muharrir/taklif/<token>` shows owner,
  title and role and joins on the button; a second link keeps the higher
  role; the owner changes / removes, a member leaves; 50 a document). Live
  co-editing - `src/editor/live.js`: our own WebSocket `/api/editor/live`
  on the app's server (the session cookie through the same
  express-session middleware, this site's Origin required -
  `same-origin.isSameOrigin`), Yjs protocol (yjs, y-protocols, lib0, ws)
  plus JSON control (init / seed / seeded / comments / title; close 4000
  reload, 4003 access changed); an editor's updates applied, a reader's
  dropped; one Y.Doc per open document in memory, saved sealed into
  `doc_editor_documents.ystate` 2 s after a change and when the last
  person leaves; no state -> the first editor seeds from the html; a
  restore or a one-person save clears it. The page (`public/app/editor.js`)
  waits 7 s for the session, else one-person mode (a member then reads
  only); the html snapshot comes from an editor's page (`PUT` with
  `live: true`, accepted only from an open editor socket); others' carets
  with names (their selection light blue), who is here in the top bar,
  comments refresh for everyone; a commenter comments by the words (no
  mark, `findQuote`). The forced plan picker is not shown on editor pages.
  `EDITOR_LIVE=off`. `tests/editor-live.db.test.js`.
  D4 (2026-11-03, migration 039, `src/editor/analysis.js`, page
  `public/app/editor-ai.js`; since F2b, 2026-12-04, the reading is
  `src/editor/legal-check.js` - see "F2b of the focus design"): the "AI tahlil" side panel - the website's
  own analysis (`analyzeDocumentText` with `forEditor`: each risk also gets
  the `replacement` of its excerpt, each missing clause its `text`;
  `/api/analyze` keeps its prompt) on the text the server keeps (the page
  saves first), analysis units by size: `.../analysis/quote`, then
  `POST .../analysis` with `confirmed` (meterDocument, refunded on failure),
  commenter or above to run, any member reads the latest run
  (`doc_editor_analyses`, result sealed). An excerpt is found word for word
  (spaces, case, apostrophe / quote forms aside) or shown "joyi topilmadi",
  never guessed; a proposal shows old (struck) and new (light blue) and goes
  in only on "Qabul qilish" as plain text (a missing clause at the last
  cursor place), a version "AI taklifidan oldin" kept first; accepted /
  rejected marks are per browser, and a proposal whose words already stand
  in the text reads "Kiritildi". One side panel at a time; on a phone
  "Joyini ko'rsatish" steps the panel aside. `EDITOR_ANALYSIS=off`.
  `tests/editor-analysis.test.js`.
  D5 (2026-11-03, design §6; owner: AI spelling from the AI limit plus our
  own checker): the "Tekshiruv" side panel (`public/app/editor-check.js`).
  A - free, no AI, in the page as you type (`public/js/doc-check.js`, UMD,
  also used by the server): a word with Latin and Cyrillic letters (only
  lookalike letters swapped), old and new Latin alphabet mixed (the fewer
  side moved), double spaces, a space before punctuation, unpaired quotes /
  brackets (enumerators "1)" "a)" skipped; flag only), a paragraph
  numbering break (the run renumbered in one fix), a repeated word, mixed
  date formats (to the main one; a glued suffix gets "yil"), an amount whose
  words differ from its digits (words rewritten from the digits,
  `uzWords`), a defined term ("keyingi o'rinlarda «X»") written in another
  case. Each is shown in its words; a fix is exact edits applied with the
  text's own marks, refused when the paragraph changed since the check;
  "Hammasini tuzatish" for the safe kinds. B - `src/editor/spell.js`:
  `.../spell/quote`, then `POST .../spell` with `confirmed` (editors only;
  chat units, one per `SPELL_CHARS_PER_UNIT` 4 000 chars, at most
  `SPELL_MAX_CHARS` 60 000, refunded when nothing could be read): the
  paragraphs in 5 000-char batches to `callCheapAI`; a fix that changes a
  word with a digit or a capital or anything in quotes, or the length by
  more than a fifth, is dropped and counted (`vet`); the page shows the
  changed words (old struck, new light blue) and applies them on accept
  where the paragraph still reads as checked, a version "Imlo
  tuzatishidan oldin" kept first. `EDITOR_SPELL=off`.
  `tests/doc-check.test.js`.
  U5a (2026-11-06, `docs/design/ux-audit-2026-11.md` §U5; bundle `?b=4`,
  `public/vendor/editor/entry.js`): a click on an AI or check card (not its
  buttons) marks its words in light blue and brings them into view
  (`J.editorSpot`; a `jaiSpots` decoration, never saved or shared, gone on the
  next click or typing; on a phone the panel steps aside) - the "Ko'rsatish" /
  "Joyini ko'rsatish" buttons are gone. Word set 1: sub / superscript, line
  spacing 1 / 1.15 / 1.5 / 2 and a 1.25 cm indent step (`paragraphFormat`,
  inline `line-height` / `margin-left` on p and h1-h4, kept by the sanitizer),
  "Formatlashni tozalash" (marks, block, spacing, alignment - never comment
  anchors or links), a page break (`<hr data-page-break>`, Ctrl+Enter, at the
  selection's start - selected words stay; Word `w:br w:type="page"`, a new
  page in print), find and replace (`public/app/editor-find.js`, Ctrl+F /
  Ctrl+H: case and apostrophe forms folded, within a paragraph, hits as
  decorations, replace for editors only, "Hammasini" is one undo step), the
  status line (page n / m counting the breaks, words, characters) and zoom
  75-150 % (`localStorage jai-ed-zoom`, print at 100 %). The editor's Word
  download has the page number in the footer (`htmlToDocx` `pageNumbers`, a
  PAGE field; drafts and opinions unchanged) and the spacing / indent / break.
  `tests/editor-word-set1.test.js`.
  U5b (2026-11-07, frontend only, `public/app/editor-ask.js`; the owner's
  answer 4 of the audit: one chat unit a question, kept with the document and
  in Suhbatlar): "So'rash" in the editor's top bar (and "Shu joy haqida
  so'rash" on an AI risk card) opens a side chat about the selected words or
  the card's excerpt (shown on light blue), else the whole document. The
  answer is the ordinary chain - `POST /api/legal-chat` streamed, unchanged:
  the document's text as `documentText` (a question = 1 chat unit, document-job
  chat_excerpt), the place quoted in the message; a 409 DOC_COST_CONFIRM shows
  the price and only its `{ service: units }` is sent back (`isJob`); a spent
  limit opens the plans. Each answer: "Izoh qilish" (a comment with the
  answer on the place, marked by an editor - `CM.addFrom`; the place found
  word for word by `J.editorFindQuote`) and "Matnga qo'shish" (plain
  paragraphs under that paragraph, an editor only, Tahlil / Xulosa headings
  left out). Saved to Suhbatlar ("📝 <title>", topic `editor:<id>`); this
  browser remembers it and the same chat goes on (a chat of another document
  is never taken). `tests/editor-ask.test.js`.
- `src/workspace/` — Workspace: routes, authz, Supabase
  realtime/storage, Workspace AI. Since 2026-10-28 (owner, migration 025)
  any active paid plan (Silver, Gold, Platinum) owns one (`PLAN_CATALOG`
  `workspace.create`; `has_workspace_entitlement`); a member still needs
  their own paid plan. `workspaces.internal`: a staff Workspace only a master
  opens (`POST /workspaces` `internal: true`), active with no plan while the
  owner is a master, members staff only (master / student / lawyer, enforced
  by triggers and the invitation check), the flag never changes;
  `tests/workspace-entitlement.db.test.js`.
- `public/` — static pages: `index.html` (landing), `login.html`,
  `dashboard.html` (the app), `ai-dashboard.html` (the design reference the
  dashboard follows), plus tariff, attorneys, templates, legal pages.
  Since 2026-11-02 (owner) `dashboard.html`, `/dashboard` and
  `ai-dashboard.html` are the master's only (`src/auth/old-dashboard-gate.js`,
  before the static files; role read again from the database, `no-store`):
  anyone else goes to `/app/` (`?tab=jamoa` -> `/app/#/jamoa`), a visitor to
  sign-in. `APP_HOME` defaults to `/app/`; the free-access survey moved into
  the app (`J.surveyForm`). `tests/old-dashboard-gate.test.js`.
  The human queue moved to the app (#547, `public/app/queue.js`, frontend
  only, the old dashboard's routes): `#/navbat` for staff - a lawyer /
  student sees their own requests (client name hidden by the server), plays
  / opens the file, writes the answer for approval, gets a returned one back
  with the reason; the master assigns, grades and approves (sent in
  Telegram), returns with a reason or answers directly; a nav count and a
  home card show what waits. Status chips are `.q-st-*` (`.new` is the
  sidebar button). Staff messages in Telegram link to the request itself
  (`telegram-roles.queueUrl(id)` -> `/app/#/navbat/<id>`; signed out, the
  sign-in page returns there): a new request for the master, an assignment
  (button "📋 Navbatda ochish"), a student's answer to approve, the staff
  /link greeting; a client's file notice links `appUrl('#/tahlil')`.
  The list (#551, 2026-11-03): Tartib Eng yangi (default, kept in
  `localStorage jai-q-sort`) / Eng eski / Shoshilinch avval, date groups
  (Bugun / Kecha / Shu hafta / month), toggles Kechikkan (`overdue=1`) and
  Shoshilinch, Turi (`type=text|voice|file`, `TYPE_GROUPS` in server.js),
  the master's Kimda picker (`assigned=unassigned` / `assignee=<id>`).
  Bulk (2026-11-03, migration 040, `src/queue/bulk.js`, master only, role
  read again from the database, <= 200 ids, the client is sent nothing):
  rows are ticked, then `POST /api/requests/assign-bulk` (open requests to
  a lawyer / student, ONE Telegram message with the count and the queue
  link, never a client's text), `/api/requests/close` (open -> 'closed',
  `closed_at` / `closed_by` / `close_reason`) and `/api/requests/reopen`
  ('closed' -> 'pending'); the "Yopilgan" tab, a closed request shows who /
  when / why with "Qayta ochish". `tests/queue-bulk.test.js`.

## CustDev pilot (2026-10-28, owner)

14 days, 5 student lawyers ("agents"), 20 clients. Stage 1: test
entitlements up to 336 h. Stage 2 (migration 024, `src/sales/`): a staff
account (student / lawyer, no new role) gets a random `admins.sales_agent_code`
only from a master (route `requireMasterAdmin` + the role read again in the
database); offer links `/?ref=<code>` (the `jai_ref` httpOnly cookie, set
before the static pages, the first link kept) and
`t.me/<legal bot>?start=ref_<code>` (`referral_pending` until the account
exists; `ref_` is its own prefix and never triggers the bare-start sign-in
fallback); the FIRST agent is written once at registration
(`telegram-auth-routes`, `telegram-login` -> `claimAtRegistration`), an
unknown code is ignored; a referred client gets a pending `pilot_requests`
row; a master approves it with one button (`PILOT_GRANT`: 336 h, silver,
chat 120 / analysis 8 / opinion 4 / draft 6 / ocr 20, $10) or declines; the
client hears it in the bot when linked. Demo: a master-made test account
linked to an agent (`demo_for_agent_id`) with the same entitlement; its
units are reported apart. An agent grants nothing and sees only their own
clients - name, registered, pilot status, units used, paid - never a
question or answer (`GET /api/sales/me`, page `#/mijozlarim`, a nav item for
an agent only). Master: Boshqaruv -> "CustDev pilot" (`/api/admin/sales/*`):
pending requests, agents, codes, links, demo, registered / piloted / paid.
Agents list and invite links (2026-10-29, owner; migration 031,
`src/sales/invites.js`): the list holds only accounts with a code (taking the
code back - "Agentlikdan chiqarish" - takes the account off it); a new agent
comes by "Agent qo'shish": a master's one-use, 7-day link
`t.me/<legal bot>?start=agi_<token>` (only its sha256 kept, shown once,
revocable, an optional note). In the bot the link shows what accepting does;
the tap (token held at /start for that Telegram user, 15 min, never in the
button) makes the Telegram's account a student with a code - made from the
Telegram identity if there is none, a `user` promoted, a student / lawyer
kept; a master or a referred / demo client refused, the link left unused.
`tests/agent-invites.db.test.js`.
Client type and the one-tap join (2026-10-28, owner; migration 026):
`admins.client_type` lawyer / accountant / hr / business / user is what the
client does - it adapts the platform (the home "Sohangiz" chips save it,
`PUT /api/client-type`; `/api/user-info` returns `clientType`) and grants
nothing: every client stays role `user` (a client lawyer is NOT role
`lawyer`, which is staff and shown as "Ekspert"). Set by the person, their
agent (`POST /api/sales/clients/:id/type`) or a master. The bot's ref_ link
asks "kasbingiz?" (`src/bot/pilot-join.js`, buttons `pj_<type>`) and one tap
makes the account from the Telegram identity (`joinFromTelegram`, no site, no
code). Standing rule (owner's "b"): a professional type gets the pilot with
no master's click (`maybeAutoApprove`, one at a time under an advisory lock;
`grantTestEntitlement` `policy: 'custdev_pilot_auto'`, grantedBy null,
`pilot_requests.auto`) while fewer than `PILOT_AUTO_TOTAL` (20) are approved
in all and `PILOT_AUTO_PER_AGENT` (4) for that agent; "user" and anything
past a cap waits for a master; `PILOT_AUTO=off` stops it. Since 2026-12-17
(owner, audit #26) the professional type must come from the client's agent
or a master (`client_type_by` 'agent'/'master'): a type the client chose
themselves (the bot tap, `PUT /api/client-type`) leaves the request pending
(`reason: 'self_declared'`) until their agent confirms it ("Kasbini
tasdiqlash" on the agent's Mijozlarim page, same type by 'agent') or a
master approves by hand. `tests/pilot-join.db.test.js`.
Role views (2026-10-30, owner; #534 preview, #538 automatic, frontend only):
the client type picks the app's view - a client account (role `user`) sees
its field's sections and a lean home page by default (`J.ROLE_VIEWS` in
`public/app/core.js`: Fuqaro, Tadbirkor, Yurist, Buxgalter, HR, Advokatlik
firmasi; no type yet = Fuqaro with "Sohangizni tanlang" on the home page,
one tap saves the type). "Barcha bo'limlar" (`#/rol/hammasi`, the last nav
item) shows every section in this browser (`localStorage jai-role-full`),
"Soddalashtirilgan ko'rinish" (`#/rol/sodda`) goes back; staff keep the
full view; `#/rol/<rol>` previews a role in one tab (sessionStorage).
Stage 3 (migration 027, `src/sales/pilot-workspace.js`, no AI): a master
opens the pilot's internal Workspace once (Boshqaruv → CustDev pilot,
`pilot_workspace`); agents with a code are members (also when a code is
given later); a client is never a member. An approved pilot (button or
standing rule) gets one task "Mijoz: <ism> — <tur>" with the sections
Muammo / Hozirgi yechim / Demo / 7-kun / 14-kun / Narx javoblari, due at
the pilot's end, assigned to the agent (`pilot_client_tasks`; the agent or a
master can open it by hand). Feedback: the bot's "💬 Fikr bildirish" (on the
pilot-open message) or `/fikr` puts an active pilot client's private chat in
feedback mode (`src/bot/pilot-feedback.js`, 15 min) - only the NEXT text or
voice note (after STT) is feedback, intercepted before the agent and the
request queue; it becomes one sub-task (`workspace_task_links` subtask) per
Telegram message (`pilot_feedback` unique chat + message). The agent tags it
(xato / chalkash / yangi_imkoniyat / narx) and, once the sub-task is done,
writes a short reply and confirms it - the bot sends it once (a failed
delivery may be resent) with "🔕" to turn replies off
(`admins.pilot_replies_off`). Tag and reply are also task comments. Weekly
view by tag with distinct clients (`/api/sales/feedback/weekly`). Every
Workspace write runs in the Workspace transaction as the acting staff
account, so the triggers log it. Pages: "Mijozlarim" (feedback, tags,
replies, open task) and Boshqaruv → CustDev pilot. `tests/pilot-feedback.db.test.js`.
Stage 4 (migration 028, `src/interviews/`, page: the "Intervyu yozuvlari"
card on a matter, `public/app/interviews.js`, staff only): an interview
recording is stored only with its consent - who, when, how (said at the
start of the recording / written) and the uploader's tick that the person
was told it is transcribed and sent to AI providers (VoiceLab, DeepSeek) and
the audio is deleted after `INTERVIEW_AUDIO_DAYS` (30); without it 422 and
nothing stored. Only the uploader and a master see a recording (not other
members of a Workspace the matter is attached to). STT (`src/ai/stt.js`, its
ledger rows) runs in the background as its own usage request, in chunks of
`INTERVIEW_CHUNK_SEC` (600, ffmpeg to Opus) up to `INTERVIEW_MAX_SEC` (2 h) /
`INTERVIEW_MAX_MB` (50); the transcript is versioned
(`interview_transcripts`: 1 = STT, then edits) and stays when the audio goes
(the hourly retention sweep or by hand; `interview_events` logs every step).
The optional AI summary (`callCheapAI`, ledger + bound) gives quotes,
problem, current solution and price, confusing, missing, signal, price
answers; a quote not in the transcript word for word is removed and counted;
labelled "AI xulosasi, transkript bilan tekshiring". A client's account
deletion removes the recordings made with them. `INTERVIEWS=off` stops it.
`tests/interviews.db.test.js`.

## The 2026 Latin alphabet (OʻRQ-1184 of 21.10.2026)

Oʻ → Ö, Gʻ → Ğ, Sh → Ş, Ch → Ç (owner, 2026-10-28: the new alphabet by
default, the old one on request, either one always available). Inside,
everything stays in the OLD script: lex.uz, the corpus, prompts and every
word-for-word quote check are written in it. `public/js/uz-alphabet.js`
(UMD, used by the server too): `toOld` at the entry points (`/api/legal-chat`
message, the Telegram question, matter commands), `fold` in search and
document matching (`normalizeUzbekForSearch`, document-job `lower`), `toNew`
only for display - the app and the landing convert their text nodes and
placeholders (inputs, textareas, code, `[data-noalpha]` untouched; links,
emails, `code`, mixed-case names like MChJ / JuristAI and act codes like
OʻRQ-1184 kept; a U+200C keeps a sample of the old letters as it is), copy
buttons copy what is shown, a one-time bar offers the old alphabet (no
answer = new); an English interface (`html lang` en: the app sets it in the head
from its `lang`, and `/en/`) is never converted and gets no offer (#536). The choice: `localStorage jai-alphabet` and, signed in,
`user_profile.manual.alphabet` (the Moslashish page). The bot
(`src/bot/alphabet.js`, migration 023 `tg_alphabet`): `sendMessage` /
`editMessageText` and button labels in the chat's script, the old one
offered once, `/alifbo` to switch; a linked account's site choice is used
when the chat has none. Not converted yet: the Word pane, generated .docx,
.pptx/.xlsx exports, the old dashboard. Golos Text's upstream Ğ/ğ had no
breve (the composite held only G/g); `public/fonts/golos-text/*latin-ext*`
were rebuilt with fontTools from the Google Fonts variable font with the
breve added the way the font builds Ă (OFL, no reserved name).

## Frontend rules

- **Design source of truth:** `docs/brand/*.dc.html` canvases and
  `docs/design-handoff/` (`ANIMATIONS.md` lists which animations exist — do
  not invent new ones). Match the rendered canvas, not its inline declarations;
  the canvas runtime overrides some of them.
- **Type, new design (landing, `/app/`, Word/Google Docs panels): Golos
  Text**, self-hosted from `public/fonts/golos-text/` through
  `/app/fonts.css` (it has Cyrillic). Pages link that file - never Google
  Fonts (2026-10-20 review replaced 21 Google Fonts links). The rule below
  stays for the old dashboard and the pages that still use its styles.
- **Type, old design: one face, Space Grotesk, everywhere** (owner's decision, Sept 2026;
  it overrides the dashboard canvas's Inter / Source Serif 4 / JetBrains Mono
  split). It is self-hosted: `public/css/fonts.css` declares it from
  `public/fonts/space-grotesk/` and sets every font role from `html:root`;
  every page links that file — a new page must too. Do not add Google Fonts
  links or literal font names; use `var(--font-sans)`. `tokens.css` keeps the
  prototype values because `tests/design-tokens` checks them; `fonts.css`
  overrides them. Figures keep `tabular-nums`; code stays monospace.
  Space Grotesk has no Cyrillic — Russian falls back to the system sans.
- **Three token systems coexist:** `--jai-*` (`redesign-v2.css`, on `:root`),
  `--ws-*` (`workspace.css`, declared on `.workspace-app` only — they do not
  exist outside it), and `--fg/--bg/--accent` (`design-tokens.css`).
  `tokens.css` + `dashboard.css` are scoped to `#db-root`. Use a token only
  where it is actually defined.
- **Shared classes:** before styling a class, grep where else it is used.
  `.form-subtitle` on login, for example, is shared between form subtitles and
  the Telegram note; give an element its own class rather than changing the
  shared one.
- `[hidden]` loses to any class that sets `display`; pages carry an explicit
  `[hidden]{display:none!important}` for that reason.
- **`dashboard.html` DOM contract:** the page's own scripts look up 222 ids and
  34 classes. A restyle must not drop any of them — markup changes are
  presentation only; handlers, ids and data flow stay.
- Workspace: a task created in List must appear in Timeline (Gantt) and Graph
  without a reload; all three read from `/workspaces/:id/tasks`.
- Login wordmark: `wordmark-motion-white.webm` (VP9 + alpha) on browsers that
  keep the alpha; everywhere else (iOS Safari, or autoplay refused) the
  animated `wordmark-motion-white.webp` made from the same video. Regenerate
  both from one source if the animation changes, or the two will drift.

## Security

- Never commit `.env` or anything like it. `.env.txt` once leaked a bot token
  and `JWT_SECRET`; both were rotated. Secrets live in Render's environment.
- Session cookies are signed with `SESSION_SECRET`, falling back to
  `JWT_SECRET` — keep both set in production.
- Sign-in (2026-10-07): Telegram registers and is the main way in. A
  Telegram account gets a random password nobody knows; its owner may add a
  login and password to the SAME account on `account.html`
  (`src/auth/credentials.js`, `credential-routes.js`) after a fresh step-up:
  the auth bot link `stepup_<token>` approved only by the Telegram id linked
  to that account, or the current password where the owner set one; bound to
  the account and session, 5 minutes, single use. The login is chosen (never
  the Telegram username), unique case-insensitively; only the own row of a
  role `user` changes (never the role); other sessions end. `/api/login`
  (`src/auth/login-routes.js`) keeps the master's Telegram 2FA and the
  published-password refusal, gives one reply for unknown login and wrong
  password, locks a login after 10 failures in 15 minutes and starts a new
  session id. Telegram web sign-in and registration
  (`src/auth/telegram-auth-routes.js`, `telegram-confirm.js`, bot side
  `src/bot/auth-start.js`): opening a `login_`/`reg_` link never signs in -
  the bot sends a 6-digit code to the chat that opened it, typed into the
  browser that started (bound by a per-flow `jai_tga_<flow>` cookie); the
  code is never in an API reply, is per flow, per Telegram id, 5 minutes,
  5 tries, used once. Credential, test-user and Telegram-code POSTs need
  this site's Origin/Referer (`src/auth/same-origin.js`). One-step Telegram
  Login (`TELEGRAM_LOGIN_ENABLED=true`, the REG bot's id; Telegram signs only
  for the BotFather `/setdomain` domain, else "Bot domain invalid",
  2026-11-05): `/api/auth/options` gives `telegram.origin` (APP_URL's https
  origin) and the page moves there first - only www. <-> bare or off
  onrender.com; a Telegram window that closed or failed sends the next tap
  the code way in that tab (`sessionStorage jai-tg-widget`).
  `tests/telegram-login-page.test.js`. Recovery: the browser never receives a reset token; an
  ordinary account resets on its account page after Telegram sign-in; the
  reset link is for staff. A master may create an ordinary test account
  (`POST /api/admin/test-users`, master password re-entered, initial password
  typed by the master): role user, no plan, Sinov as anyone, not a test
  entitlement.

- Audit of 2026-11-10 (`docs/audit/2026-11-10-audit.md`), X1: `/link` counts
  wrong passwords per Telegram sender AND per target login and never moves
  an account already linked to another Telegram (`src/bot/link-guard.js`:
  for a master the second factor goes there; the way is `/unlink` in the old
  chat or the site's "Telegram'ni ulash"); the legacy registration code is
  deleted after 5 wrong tries (`src/auth/verify-code.js`); `GET /api/admins`
  gives customers to a master only (other staff get staff);
  `requireMasterAdmin` reads the role from the database on every request
  (503 when it cannot); staff and legacy passwords follow `validatePassword`
  (10-72 bytes) with `BCRYPT_COST`; `fetch-lex.httpGet` reads lex.uz hosts
  only, on every redirect (`isLexUrl`; a test's own server through
  `allowHostForTests`, code only); a question is never written to the log;
  `src/database/update-admin-password.js` (a default password) is removed.
  `tests/security-x1.test.js`.

- X2 of the same audit: every state-changing `/api` request passes one guard
  first (`same-origin.createCrossSiteGuard`, mounted before the body
  parsers): an Origin - or, without one, a Referer - that is not this site
  (`CORS_ORIGINS` and the Google Docs pane's token routes aside), or Origin
  "null", is 403; a request with neither header is a server-side client and
  passes (Telegram's webhook, scripts); the per-route `requireSameOrigin`
  stays stricter. The new app's HTML pages carry a Content-Security-Policy
  (`src/auth/app-csp.js`, before the static files): scripts from this site,
  the pages' own inline boot scripts by sha256 (read at start), jsDelivr and
  telegram.org; no inline or eval scripts, no objects; connections to this
  site, its WebSocket and `SUPABASE_URL`; `APP_CSP=off | report`. Not on the
  old dashboard, the landing or the Word pane. A new inline `<script>` in
  `/app/*.html` is hashed by itself; an inline `onclick=` or a new external
  script host would be blocked - add the host in `buildPolicy`.
  `src/ocr/upload-guard.js`: a .docx whose own ZIP directory declares more
  than 150 MB unpacked (`UPLOAD_ZIP_MAX_MB`), 5 000 entries or a 100 MB
  entry is refused before any parser opens it; every PDF is parsed through
  `parsePdf` (at most `UPLOAD_PDF_MAX_PAGES` 1 500 pages; a longer one is
  413, never read in part). `tests/security-x2.test.js`.

- X4 of the same audit (answer quality, no AI call added; the owner consented
  to the answer-chain changes): the dense search runs with
  `ivfflat.probes` = `RAG_IVFFLAT_PROBES` (10; pgvector's default is 1 of the
  index's 50 lists) - `legal-corpus.withProbes`, `SET LOCAL` in a
  transaction on one connection; `off`, a stub pool or a refused setting ->
  the plain query. `src/rag/lex-live-status.js`: the live lex.uz searches of
  one answer count into `stats` (`searchLexUz({ stats })`); `meta.lexLive`
  is ok / partial / unreachable / deadline / none - unreachable and
  deadline add one line to the answer (web and Telegram: it rests on our
  stored copy) and the answer is not cached; all three bad states are
  `usageLedger.degrade('lex_…')`. The claim guard counts claims past its
  caps (`uncheckedClaims`; Telegram names them among the reasons of a
  preliminary answer). Quote checks in the tabular / playbook review, the
  claim draft and the document explanation fold both Latin alphabets
  (`uz-alphabet.fold`; `normWithMap` keeps positions). The web chat records
  what an answer ended as (`src/ai/quality-report.js` `legalCheckOf`:
  statuses and counts, never text - until now only the bot did);
  `GET /api/admin/ai-usage/quality?days=` (master) and "Javob sifati" on
  Boshqaruv -> AI give the shares per service: withheld, verifier not run,
  unchecked, cut, no source, lex.uz down, quotes removed, not delivered,
  degraded reasons. Signals of where the chain degrades, not legal
  correctness. `tests/quality-x4.test.js`.

- X5 of the same audit (answer quality; the owner consented): the first
  `RAG_FULL_ARTICLE_TOP` (4) retrieved chunks go to the generator with up to
  `RAG_FULL_ARTICLE_CHARS` (4 200) characters instead of 1 200 - the whole
  article, as the claim guard already read it (0 = as before; about 3 000
  more input tokens an answer). The claim guard's verifier gets ONE more try
  after a technical failure (timeout, cut or unreadable reply, provider
  error) with a doubled reply cap (`verifierRetries`; `options.verifierRetry
  = false`); a second failure stays `unverified`, never passed. A web answer
  left with no legal content after the guard (`substantive === false`) opens
  with a line saying so, returns its unit (`refundUsage 'not_substantive'`),
  is not cached or kept in the chat, and the page offers "Qayta urinish"
  (`notSubstantive`; the bot has returned the credit since 2026-10-04). The
  bot's answer cap is 2 500 tokens (`TG_ANSWER_MAX_TOKENS`, was 1 400).
  "Javob noto'g'ri yoki to'liq emas" (`src/services/answer-rating.js`): a
  flag under each AI answer in the app (`POST /api/answer-rating`: kind
  wrong / incomplete, an optional line) and a button under each bot answer
  (`afb`: the chat's last turn, never the button's data) write
  `answer_feedback` (sealed; source `ai` / `telegram`), read in Boshqaruv ->
  Sifat; `ANSWER_RATING_MAX` 20 a person a day; no AI, no unit.
  `tests/quality-x5.test.js`.

- X6 of the same audit (AI cost, quality unchanged): the long-document
  digest is kept in the database (`src/rag/digest-store.js`, migration 050
  `doc_digests`): keyed by the account, the sha256 of the exact text and
  `VERSION` (bump it when the digest's prompt or shape changes), sealed (AAD
  `doc_digests.digest:<admin>:<sha>:<version>`), `DOC_DIGEST_DAYS` 14, only a
  digest with every part read whole; `digestLongDocumentDetailed` reads the
  process memory, then the store, then calls the AI - so the next service on
  the same document, or the same request after a deploy, skips the digest's
  5-13 calls (each service still charges its own units). Removed with the
  library document (`scan-store.deleteDoc`) and the account;
  `DOC_DIGEST_STORE=off`. `identifyRelevantLaws` (the master's source
  suggestions, never part of an answer) runs on `callCheapAI`. Not done from
  the audit's list: helper calls on Luna instead of DeepSeek (C4 - it
  reverses the owner's "DeepSeek first" decision), merging the cross-check
  and the claim check (C5 / C7 - needs the reviewed set), span patches for
  the opinion's citation fix (C3). `tests/digest-store.db.test.js`.

- X7 of the same audit (measurement, nothing in the server changes):
  `docs/quality/answer-eval.md` - the legal answer's gold set.
  `docs/quality/answer-eval/cases.json`: 67 synthetic questions (uz Latin,
  Cyrillic, ru), each with expected acts by name, `articles` (empty - a
  lawyer's only, never guessed), draft `mustSay` / `mustNotSay`, `gold`,
  `reviewed: false`; a reviewed case must carry reviewer, date and gold.
  `scripts/lib/answer-eval-score.js` (no AI: delivered, acts, articles,
  structure, must_say, must_not_say, language, guard, quotes, lex) and
  `scripts/answer-eval.js` (dry by default; live only through a running
  server's `/api/legal-chat` as a master session with `ANSWER_EVAL_LIVE=yes`,
  `--live`, `--approve <runSha>`, `ANSWER_EVAL_COOKIE`; `--redact on|off`
  asks past the answer cache; `--compare a.json b.json` lists what got worse
  / better, exit 3 when a reviewed case got worse). The lawyer reviews in a
  spreadsheet, not JSON: `scripts/eval-review-sheet.js --set answer|agent
  --out x.xlsx`, then `--apply x.xlsx [--write]` (a row is reviewed only
  with "ha" + a name, the answer set also the right answer). Only reviewed
  cases speak for quality; not run live yet. `tests/answer-eval.test.js`.

- X8a of the same audit (agent reliability and metrics). G6: a da'vo arizasi
  ordered in the bot by a LINKED account is an agent run (`claim_draft`,
  channel `telegram`): the bot reserves the draft unit with a 45-minute
  hold and a request id, reads the fields (`claimAgent.prepare`, missing
  facts asked as before with the unit released) and queues the run
  (`setClaimRuns` from server.js; input `telegram: { chatId, messageId,
  kind: 'claim', docType, details }`); the worker runs the web executor
  with checkpoints and settles the unit (committed when a draft came out,
  as on the site); the bot's notifier (`claimRunProgress` / `claimRunDone`
  in bot.js, chosen by `isClaimRun`; planner runs keep
  `src/bot/agent-runs.js`) edits the status message and sends the .docx
  and the basis - it never commits or releases; a file Telegram refused is
  named as kept under Hujjatlar -> Natijalar. A Telegram user with no
  account, a master's /testmode, an unlimited job (no job key), a refused
  queue (too many runs, no table) or `AGENT_RUNS=off` draft in the bot
  process as before (`runFacts`). The wait for missing facts
  (`claimAwait`) is still in memory. Not done: the worker in its own
  process (an infrastructure decision). G7: `src/agents/runs/metrics.js`,
  `GET /api/admin/agent-runs/metrics?days=` (master, `no-store`) - per
  workflow and channel: runs, success = done / (done + failed + limit),
  asked a question, stop reasons as fixed codes (never the stored error
  text), the step runs stopped at, median / p90 seconds, taken-over runs,
  average known cost with the runs holding unknown-cost calls counted
  apart (never $0); "Agent ishlari" on Boshqaruv -> AI.
  `tests/agent-x8.db.test.js`.

- X8b of the same audit (G2, the first ready chain): "Shartnomani to'liq
  tekshirish" - `src/agents/workflows/contract-review.js` (graph, 2 at
  once): `validate` -> `analysis` (the website's analysis with the editor's
  fields, `shape`) beside `rules` (the playbook review nested, only when
  rules were chosen) -> `law` (lex.uz retrieval for the first 3 compliance
  remarks, then one call that picks a source and quotes it; a quote not in
  the source word for word is dropped and counted; one source a remark) ->
  `report`. analysis, rules and law are optional steps: one part failing
  leaves the other delivered; neither -> failed. `src/agents/contract-routes.js`:
  `POST /api/agent/contract-review/quote` (no AI, nothing reserved: parts
  analysis + rules, each the contract's analysis units), `POST
  /api/agent/contract-review` (an agent run through `serve`; two `analysis`
  jobs with `meta.part`, a scan's held units adopted for the analysis part;
  each part committed only when it came out, else released; nothing out ->
  502; a second reservation that does not fit releases the first), `POST
  .../:runId/editor` (no AI, no unit: the contract read again from the
  person's own library by the run's `docRef.scanId`, only while its sha256
  is the text the run read; an editor document plus a `doc_editor_analyses`
  row from `editorResult` - the analysis's proposals, a differing rule as a
  replacement on the contract's words, a missing rule as a clause to add,
  both worded "Firma qoidasi (qonun emas)"; the run remembers
  `editorDocId` through `store.patchBody`, so a second tap opens the same
  document). The law lookup takes no unit; a remark with a quote says the
  words are in that act, one without is named as the AI's own view.
  `CONTRACT_REVIEW=off`. Page `public/app/contract.js`: `#/shartnoma` (the
  contract, optional rules - firm / own / built-in, the price before the
  button) and `#/shartnoma/<runId>` (steps while it runs, then the report;
  a reload keeps it); doors: the Asboblar card, "Nima qilaylik?" (`full`,
  the document by its library id: `J.contractWithDoc`), Hujjatlar ->
  Natijalar, search and a matter's item. Not run with live AI.
  `tests/contract-review.db.test.js`.

- Supabase RLS (2026-12-04, after the security advisor's `rls_disabled_in_public`
  / `sensitive_columns_exposed`): `src/database/rls-guard.js` turns RLS on
  for every `public` table the server's role owns, after the boot migrations
  and then hourly (tables are still created at boot and lazily). No policy
  is added, so Supabase's REST API is closed to anon / authenticated; the
  server connects as the owner and is not held by RLS (never FORCE);
  Workspace tables and their policies are untouched; another owner's table
  is only named in the log. `RLS_GUARD=off`. `tests/rls-guard.test.js`.

## Shell gotcha

`pkill -f <pattern>` matches the shell running it when the pattern appears in
the same command line, and kills the session's own shell (exit 144). Kill by
PID instead.
