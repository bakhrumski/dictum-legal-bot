'use strict';

/**
 * What the dictation microphone says when a recording did not become text
 * (POST /api/voice/dictate), in the language of the page (2026-12-25: a
 * Russian page showed an Uzbek error, and nobody could see which engine had
 * failed). A master also reads which engine refused and why; everyone else
 * gets the plain sentence. The reason is the provider's own short message
 * with keys cut out (src/ai/provider-health.js safeReason) - never the audio,
 * never a text that was heard.
 */

const TEXT = {
  off: ["Ovozli kiritish hozir o'chiq.", 'Голосовой ввод сейчас выключен.'],
  empty: ['Ovoz yozilmadi. Qayta urinib ko\'ring.', 'Голос не записался. Попробуйте ещё раз.'],
  too_long: ['2 daqiqagacha gapiring.', 'Говорите не дольше 2 минут.'],
  unreadable: ["Ovozni o'qib bo'lmadi. Qayta urinib ko'ring.", 'Не удалось прочитать запись. Попробуйте ещё раз.'],
  no_speech: ["Gap eshitilmadi. Qayta urinib ko'ring.", 'Речь не расслышана. Попробуйте ещё раз.'],
  failed: ["Ovozni matnga aylantirib bo'lmadi.", 'Не удалось превратить голос в текст.'],
};

const NAMES = { gemini: 'Gemini', voicelab: 'VoiceLab' };

function say(key, lang) { return TEXT[key][lang === 'ru' ? 1 : 0]; }

/** "Gemini: HTTP 400, unsupported …" - one engine's failure for a master. */
function engineLine(f) {
  const code = String(f.code || 'ERROR').replace(/^HTTP_(\d+).*$/u, 'HTTP $1');
  const reason = String(f.reason || '').replace(/^Gemini (?:[\w ]+ \d+:\s*)?/u, '').slice(0, 130);
  return `${NAMES[f.engine] || f.engine}: ${code}${reason ? `, ${reason}` : ''}`;
}

/** The 502 body. engines: what src/ai/stt.js put on the error; shown to a master only. */
function failure(lang, engines, isMaster) {
  const body = { error: 'stt_failed', message: say('failed', lang) };
  if (isMaster && Array.isArray(engines) && engines.length) {
    body.engines = engines.map(f => ({ engine: f.engine, code: f.code, reason: f.reason }));
    body.message += ' ' + engines.map(engineLine).join(' · ');
  }
  return body;
}

module.exports = { say, failure, engineLine };
