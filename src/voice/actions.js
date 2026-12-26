'use strict';

/**
 * Voice agent, PR 1 (2026-12-24, owner: "platformadagi har qanday amalni
 * ovozli buyruq orqali bajarish"): one register of what a spoken command may
 * do and how it starts. The owner accepted that a simple, reversible action
 * runs at once - this replaces "opening also waits for the button" of
 * 2026-10-29 (docs/design/ovozli-buyruqlar-2.md §9, answer 2).
 *
 *   level 1  at once: open, find, show, copy - `undo` says how it goes back
 *   level 2  as heard + a "yes": something is written under a heard name
 *   level 3  a price first: the action's own page or plan asks it
 *   level 4  the last press is by hand: delete, send to others, pay
 *
 * `starts: true` - the first [Bajarish] is skipped. A level 2 matter command
 * then goes straight to its own confirmation ("shunday eshitdim ..."), and the
 * document analysis to its page, which shows the price: nothing is written or
 * charged by speaking alone. An action that is not in the register never
 * starts by itself.
 *
 * Who gets it: VOICE_INSTANT = master (default: a database master only),
 * all, off (the card with [Bajarish] for everyone, as before). The "Buyruq"
 * button of every page (PR 2) has the same three values: VOICE_BUTTON.
 */

const RULES = {
  open: { level: 1, starts: true, undo: 'back' },
  'context:copy_answer': { level: 1, starts: true, undo: null },
  'context:word_answer': { level: 1, starts: true, undo: null },
  'context:theme_dark': { level: 1, starts: true, undo: 'toggle' },
  'context:theme_light': { level: 1, starts: true, undo: 'toggle' },
  ...Object.fromEntries(['back', 'refresh', 'lang_uz', 'lang_ru', 'lang_en', 'scroll_down', 'scroll_up', 'search', 'names_tidy'].map(a => [`context:${a}`, { level: 1, starts: true, undo: null }])),
  'context:analyze_doc': { level: 3, starts: true, undo: 'back' },
  'context:attach_matter': { level: 2, starts: false, undo: null },
  'matter:list': { level: 1, starts: true, undo: 'back' },
  'matter:show': { level: 1, starts: true, undo: 'back' },
  'matter:create': { level: 2, starts: true, undo: 'server' },
  'matter:note': { level: 2, starts: true, undo: 'server' },
  'matter:close': { level: 2, starts: true, undo: 'server' },
  'matter:reopen': { level: 2, starts: true, undo: 'server' },
  // the day's plan: a filled form to look at, saved by a press; "bajarildi" with [Qaytarish] (src/voice/agenda-commands.js)
  'agenda:add': { level: 2, starts: true, undo: 'server' },
  'agenda:move': { level: 2, starts: true, undo: 'server' },
  'agenda:done': { level: 2, starts: true, undo: 'server' },
  blocked: { level: 4, starts: false, undo: null },
};
const UNKNOWN = { level: 4, starts: false, undo: null };

/** The rule of a parsed command (src/voice/commands.js). */
function ruleOf(cmd) {
  if (!cmd) return UNKNOWN;
  if (cmd.kind === 'open' || cmd.kind === 'blocked') return RULES[cmd.kind];
  return RULES[`${cmd.kind}:${cmd.action}`] || UNKNOWN;
}

/** Whether commands start at once for this account; a failed check means the card with its button. */
function createInstantGate({ pool, name = 'VOICE_INSTANT' }) {
  return async (adminId) => {
    const mode = String(process.env[name] || 'master').toLowerCase();
    if (mode === 'off' || !adminId) return false;
    if (mode === 'all') return true;
    try {
      const r = await pool.query('SELECT role FROM admins WHERE id = $1', [adminId]);
      return !!(r.rows[0] && r.rows[0].role === 'master');
    } catch (e) { return false; }
  };
}

module.exports = { RULES, ruleOf, createInstantGate };
