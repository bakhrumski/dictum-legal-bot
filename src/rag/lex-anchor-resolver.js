'use strict';

/**
 * Resolve stable Lex.uz DOM anchors for citations from corpus rows that were
 * ingested before lex_element_id was stored in the database.
 *
 * Lex.uz article IDs are content IDs, not derivable from the document ID or
 * article number. The only reliable compatibility path is to read the current
 * document once, index its article/qism IDs, and cache that index.
 */

const { httpGet } = require('./fetch-lex');
const { parseLexStructured } = require('./structural-chunker');
const cheerio = require('cheerio');
const {
  extractAnalysisSection,
  normalizeArticleRef,
  selectRelevantSourceRefs,
} = require('./citation-utils');

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_CACHE_ENTRIES = 40;
const anchorCache = new Map();
const LEX_ELEMENT_ID_RX = /^-?\d+$/u;
const KNOWN_LEX_ANCHORS = Object.freeze({
  // Canonical Uzbek-Latin document URL and stable Lex.uz element IDs. These
  // avoid a multi-megabyte live document download for the most common links.
  '97664:modda:135': 'https://lex.uz/docs/-97664#-1781411',
  '5953883:band:7': 'https://lex.uz/docs/-5953883#-5954624',
});

function normalizeSourceUrl(value = '') {
  const raw = String(value || '').split('#')[0].trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !/(^|\.)lex\.uz$/iu.test(parsed.hostname)) return '';
    return parsed.href;
  } catch (_) {
    return '';
  }
}

function buildAnchorIndexFromHtml(html, sourceUrl) {
  const parsed = parseLexStructured(html, sourceUrl);
  const index = Object.create(null);
  for (const article of parsed.articles || []) {
    const articleRef = normalizeArticleRef(article.articleNumber);
    if (!articleRef) continue;
    if (LEX_ELEMENT_ID_RX.test(String(article.lexElementId || ''))) {
      index[articleRef] = String(article.lexElementId);
    }
    for (const part of article.parts || []) {
      const partNumber = String(part.partNumber || '').match(/\d+/u)?.[0] || '';
      const elementId = String(part.lexElementId || '');
      if (partNumber && LEX_ELEMENT_ID_RX.test(elementId)) {
        index[`${articleRef}:${partNumber}`] = elementId;
      }
    }
  }

  // Regulations such as the Yo'l harakati qoidalari are organized as bands,
  // not "modda" articles. Lex.uz renders each numbered band as an ACT_TEXT
  // element whose visible text begins with "7." and whose stable DOM id may be
  // negative (for example #-5954624). Index those locators independently.
  const $ = cheerio.load(html);
  $('#divCont > div.ACT_TEXT.lx_elem').each((_, element) => {
    const row = $(element);
    const content = row.find('> a[id], > div[id]').last();
    const elementId = String(content.attr('id') || '');
    if (!LEX_ELEMENT_ID_RX.test(elementId)) return;
    const text = content.text().replace(/\s+/gu, ' ').trim();
    const match = text.match(/^(\d{1,4})\.\s+/u);
    if (match && !index[`band:${match[1]}`]) index[`band:${match[1]}`] = elementId;
  });
  return index;
}

function getLexDocumentId(sourceUrl = '') {
  const normalized = normalizeSourceUrl(sourceUrl);
  const match = normalized.match(/\/docs\/(-?\d+)/u);
  return match ? match[1].replace(/^-/, '') : '';
}

function resolveKnownLexAnchorUrl(sourceUrl, locatorRef, locatorType = 'modda') {
  const docId = getLexDocumentId(sourceUrl);
  const ref = normalizeArticleRef(locatorRef);
  const type = String(locatorType || '').toLowerCase() === 'band' ? 'band' : 'modda';
  return (docId && ref && KNOWN_LEX_ANCHORS[`${docId}:${type}:${ref}`]) || '';
}

function buildLexAnchorFallbackUrl(sourceUrl, locatorRef, locatorType = 'modda') {
  const baseUrl = normalizeSourceUrl(sourceUrl);
  const ref = normalizeArticleRef(locatorRef);
  if (!baseUrl || !ref) return baseUrl;
  const type = String(locatorType || '').toLowerCase() === 'band' ? 'band' : 'modda';
  // Chromium text fragments are a best-effort fallback when Lex.uz cannot be
  // reached by the server. They still take the reader to the named provision
  // instead of exposing an application error or leaving them at the top.
  return `${baseUrl}#:~:text=${encodeURIComponent(`${ref}-${type}`)}`;
}

function trimCache() {
  while (anchorCache.size > MAX_CACHE_ENTRIES) {
    anchorCache.delete(anchorCache.keys().next().value);
  }
}

async function fetchAnchorIndex(sourceUrl) {
  const url = normalizeSourceUrl(sourceUrl);
  if (!url) return Object.create(null);

  const cached = anchorCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      // a cited act is often a code (2-4 MB): its two DOMs were built in the
      // server's own thread, for every cited act at once (2026-12-20 report:
      // 5-15 s stalls and most of the garbage collection). A large page is
      // read in the lex.uz page worker (lex-parse-pool.js); the page size is
      // bounded like any act page (LEX_PAGE_MAX_KB).
      const maxBytes = Math.max(256, Number(process.env.LEX_PAGE_MAX_KB) || 7000) * 1024;
      const html = await httpGet(url, 5, controller.signal, maxBytes);
      const pool = require('./lex-parse-pool');
      if (pool.useWorker(html)) return pool.lexParsePool().anchors(html, url, { signal: controller.signal });
      return buildAnchorIndexFromHtml(html, url);
    } finally {
      clearTimeout(timer);
    }
  })();

  anchorCache.set(url, { expiresAt: Date.now() + CACHE_TTL_MS, promise });
  trimCache();
  try {
    return await promise;
  } catch (error) {
    // A temporary Lex outage should be retried on the next answer, not cached
    // for six hours. Citation generation still retains its text fallback.
    anchorCache.delete(url);
    throw error;
  }
}

async function resolveLexAnchorUrl(sourceUrl, articleRef, partNumber = '', locatorType = 'modda') {
  const baseUrl = normalizeSourceUrl(sourceUrl);
  const ref = normalizeArticleRef(articleRef);
  const part = String(partNumber || '').match(/\d+/u)?.[0] || '';
  if (!baseUrl || !ref) return '';
  const knownUrl = resolveKnownLexAnchorUrl(baseUrl, ref, locatorType);
  if (knownUrl) return knownUrl;
  const index = await fetchAnchorIndex(baseUrl);
  const type = String(locatorType || '').toLowerCase() === 'band' ? 'band' : 'modda';
  const id = type === 'band'
    ? index[`band:${ref}`]
    : ((part && index[`${ref}:${part}`]) || index[ref] || '');
  return LEX_ELEMENT_ID_RX.test(String(id || '')) ? `${baseUrl}#${id}` : '';
}

/**
 * Mutates retrieved chunks by attaching an article/qism -> Lex ID map. This is
 * intentionally best-effort: failure to reach Lex.uz must never block a legal
 * answer, but successful resolution eliminates scroll/search for both web and
 * Telegram users.
 */
async function hydrateLexAnchors(chunks = [], replyText = '') {
  const analysis = extractAnalysisSection(replyText);
  const selected = selectRelevantSourceRefs(chunks, analysis);
  if (selected.length === 0) return chunks;

  const byUrl = new Map();
  for (const record of selected) {
    const sourceUrl = normalizeSourceUrl(record.chunk && (record.chunk.source_url || record.chunk.sourceUrl));
    if (!sourceUrl) continue;
    if (!byUrl.has(sourceUrl)) byUrl.set(sourceUrl, []);
    byUrl.get(sourceUrl).push(record);
  }

  await Promise.all(Array.from(byUrl.entries()).map(async ([sourceUrl, records]) => {
    try {
      const index = await fetchAnchorIndex(sourceUrl);
      for (const record of records) {
        const ref = normalizeArticleRef(record.articleRef);
        if (!ref) continue;
        const target = record.chunk;
        target.lex_anchor_ids = target.lex_anchor_ids || {};
        if (index[ref]) target.lex_anchor_ids[ref] = index[ref];
        const prefix = `${ref}:`;
        for (const [key, value] of Object.entries(index)) {
          if (key.startsWith(prefix)) target.lex_anchor_ids[key] = value;
        }
      }
    } catch (error) {
      console.warn(`[LEX-ANCHOR] Could not resolve ${sourceUrl}: ${error.message}`);
    }
  }));

  return chunks;
}

module.exports = {
  buildLexAnchorFallbackUrl,
  buildAnchorIndexFromHtml,
  fetchAnchorIndex,
  getLexDocumentId,
  hydrateLexAnchors,
  normalizeSourceUrl,
  resolveKnownLexAnchorUrl,
  resolveLexAnchorUrl,
};
