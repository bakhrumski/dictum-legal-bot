/* Nom bo'yicha qidirish so'zlari (2026-12-26, egasi: «laylo hujjati» deb izlaganda «Kelishuv - Laylo (musiqa).docx» topilmadi).
   Odam gapirgandek yozadi: "laylo hujjati", "laylo kelishuvini och". Avval hamma so'z aynan qidiriladi; topilmasa narsaning turi
   va buyruq so'zlari (hujjat, fayl, och, qidir ...) tashlanadi, uzun so'zlarning boshi olinadi ("shartnomasini" -> "shart").
   Bitta qoida: server (src/search/routes.js) va sahifalar (library.js, find.js). Matn o'qilmaydi, AI yo'q. */
(function (root) {
  'use strict';
  var A = root.JAIAlphabet || (typeof require === 'function' ? require('./uz-alphabet') : null);
  var MAX = 6;
  // folded (no apostrophes, old letters): what a thing is, and what is asked to be done with it - not a part of its name
  var FILLER = new RegExp('^(?:(?:hujjat|fayl|suhbat|chat)(?:lar)?(?:im|i)?(?:ni|ga|ning)?|och|oching|ochib|ber|bering|top|toping|topib|qidir|qidiring|izla|korsat|menga|haqida|haqidagi|nomli|degan|bilan|va|'
    + 'документ(?:ы|а|у|е|ом|ов)?|файл(?:ы|а|у|е|ом|ов)?|чат(?:ы|а|у|е|ом|ов)?|открой|открыть|найди|найти|покажи|про|о|об|с|и|document|documents|file|files|chat|open|find|the)$', 'u');
  function split(q) { return A.fold(String(q || '').slice(0, 120)).split(/[\s.,;:!?«»"“”()]+/u).filter(Boolean); }
  /** The words as they were typed: each must be in the name, in any order. */
  function exact(q) { return A.fold(String(q || '').slice(0, 120)).split(/\s+/u).filter(Boolean).slice(0, MAX); }
  /** The words that name the thing, by their beginnings; null when nothing is left or it is the same as exact. */
  function loose(q) {
    var w = split(q).filter(function (x) { return !FILLER.test(x) && /[\p{L}\p{N}]/u.test(x); }).slice(0, MAX)
      .map(function (x) { return x.length > 6 ? x.slice(0, 5) : x; });
    return w.length && w.join(' ') !== exact(q).join(' ') ? w : null;
  }
  /** The rows whose name fits, exact first: pick(q, list, row => name). */
  function pick(q, list, name) {
    var fit = function (w) { return list.filter(function (x) { var n = A.fold(name(x)); return w.every(function (y) { return n.indexOf(y) > -1; }); }); };
    var w = exact(q), l;
    if (!w.length) return list;
    var out = fit(w);
    return out.length || !(l = loose(q)) ? out : fit(l);
  }
  var F = { exact: exact, loose: loose, pick: pick };
  root.JAIFindWords = F;
  if (typeof module !== 'undefined' && module.exports) module.exports = F;
})(typeof window !== 'undefined' ? window : globalThis);
