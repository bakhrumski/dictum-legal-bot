'use strict';

/**
 * The recording of the "Buyruq" button as text (2026-12-25, owner: on the
 * Russian page an Uzbek command was written down right only at the fourth
 * try). A command is a second or two long: too little to hear which language
 * it is, and the page's language says nothing about it. So the recording is
 * read twice at the same time, as Uzbek and as Russian, and the reading that
 * is a command is taken. A plain one ("hujjatlarimni och") is answered as
 * soon as the first reading gives it; a command with a said name or text
 * waits for both, and the Uzbek reading comes first.
 *
 * No command in either: the Uzbek text, unless it came out in Cyrillic (then
 * the speech was Russian). One reading failing does not matter while the
 * other one works.
 */

const commands = require('./commands');

const CYRILLIC = /[\u0400-\u04FF]/u;
/** A command that carries no said name or text: both readings would do the same. A page's bare name ("ishlar") may be the
    beginning of something longer: it waits for the end. */
const plain = c => !!c && (c.kind === 'blocked' || (c.kind === 'open' && !c.q && !c.bare) || (c.kind === 'context' && !c.matter) || (c.kind === 'matter' && c.action === 'list'));

/** Of the readings that heard something ({ lang, text, cmd }): the one to go by. */
function better(got) {
  const uz = got.find(x => x.lang === 'uz' && x.text), ru = got.find(x => x.lang === 'ru' && x.text);
  return (uz && uz.cmd && uz) || (ru && ru.cmd && ru) || (uz && (!CYRILLIC.test(uz.text) || !ru) ? uz : ru) || null;
}

/** { text, texts, provider, lang } - throws like the engine when no reading succeeded. */
async function hearCommand(buffer, { contentType, durationSec, filename, place = 'button', stt = require('../ai/stt'), decode = require('../ai/gemini-transcribe').toAccepted } = {}) {
  const parse = text => commands.parse(text, { place, voice: true });
  // decoded once, not once a reading
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
  const audio = await decode(buffer, mime, { durationSec });
  const read = async (language) => {
    const r = await stt.transcribeDetailed(audio.data, { contentType: audio.mime, language, diarize: false, durationSec, filename });
    const text = String(r.text || '').replace(/\s+/gu, ' ').trim();
    return { text, provider: r.provider, lang: language, cmd: text ? parse(text) : null };
  };
  // VoiceLab alone hears one way only: one reading
  const readings = (stt.chain ? stt.chain()[0] : 'gemini') === 'gemini' ? [read('uz'), read('ru')] : [read('uz')];
  const first = await new Promise((resolve) => {
    let left = readings.length;
    const next = () => { left -= 1; if (!left) resolve(null); };
    for (const p of readings) p.then(r => (plain(r.cmd) ? resolve(r) : next()), next);
  });
  if (first) return { text: first.text, texts: [first.text], provider: first.provider, lang: first.lang };
  const all = await Promise.allSettled(readings);
  const got = all.filter(x => x.status === 'fulfilled').map(x => x.value).filter(x => x.text);
  if (!got.length) {
    const bad = all.find(x => x.status === 'rejected');
    if (bad && all.every(x => x.status === 'rejected')) throw bad.reason;
    return { text: '', texts: [], provider: null, lang: null };
  }
  const best = better(got);
  return { text: best.text, texts: [best, ...got.filter(x => x !== best)].map(x => x.text), provider: best.provider, lang: best.lang };
}

module.exports = { hearCommand, better, plain };
