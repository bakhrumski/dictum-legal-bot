/* Hujjat nomini tartibga keltirish (2026-12-26, egasi: «Hujjatlarni nomlarini tartibga keltirish»). AI yo'q, matn o'qilmaydi:
   "HDCE_Custom_CEAgreement - countersigned (2).pdf" -> "HDCE Custom CE Agreement - countersigned.pdf". Faqat taklif:
   odam ko'rib, tuzatib, [Qo'llash]ni bosadi (public/app/names.js). */
(function (root) {
  'use strict';
  var EXT = /\.(?:docx?|pdf|rtf|odt|txt|xlsx?|pptx?|jpe?g|png|heic|tiff?|webp)$/i;
  function split(name) { var n = String(name || ''), m = EXT.exec(n); return m ? [n.slice(0, m.index), m[0].toLowerCase()] : [n, '']; }
  function tidy(name) {
    var p = split(name), s = p[0], was = s;
    while (EXT.test(s)) s = s.replace(EXT, ''); // "shartnoma.docx.pdf"
    if (/%[0-9a-f]{2}/i.test(s)) { try { s = decodeURIComponent(s); } catch (e) { /* not an address after all */ } }
    s = s.replace(/[_+]+/g, ' ');
    // dots for spaces, but not in a date or a number: "ijara.shartnomasi.yangi", "26.12.2026"
    if (!/\s/.test(s)) s = s.replace(/([^\d\s.])\.(?=[^\s.])/g, '$1 ').replace(/\.(?=[^\d\s.])/g, ' ');
    // words run together: "CEAgreement", "ijaraShartnomasi"; not "MChJ", "OʻRQ"
    s = s.replace(/([A-Z]{2,})([A-Z][a-z]{3,})/g, '$1 $2').replace(/([a-zа-я]{3,})([A-ZА-Я][a-zа-я]{2,})/g, '$1 $2');
    // a copy's mark: "(2)", "- копия", "- Copy", "Copy of", "nusxa(1)"
    s = s.replace(/^(?:copy\s+of|копия)\s+/i, '');
    for (var i = 0; i < 3; i++) s = s.replace(/\s*(?:\(\d{1,2}\)|[-–—]\s*(?:копия|copy|nusxa(?:si)?)(?:\s*\(?\d{1,2}\)?)?)\s*$/i, '');
    s = s.replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').replace(/^[\s\-–—.,]+|[\s\-–—.,]+$/g, '');
    if (s.length < 2) return String(name || '');
    if (/^[a-zа-яёўқғҳ]/.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1);
    return (s === was ? was : s) + p[1];
  }
  /** What would change: [{ id, was, name }]. Two documents never come out with one name. */
  function plan(docs) {
    var taken = {}, out = [];
    docs.forEach(function (d) { var n = String(d.name || ''); if (tidy(n) === n) taken[n.toLowerCase()] = 1; });
    docs.forEach(function (d) {
      var was = String(d.name || ''), name = tidy(was);
      if (!was || name === was) return;
      var p = split(name), k = 1;
      while (taken[name.toLowerCase()]) name = p[0] + ' ' + (++k) + p[1];
      taken[name.toLowerCase()] = 1;
      if (name !== was) out.push({ id: d.id, was: was, name: name });
    });
    return out;
  }
  /** A name typed or said by a person: its own letters, the document's own extension. */
  function named(text, was) {
    var s = String(text || '').replace(/\s+/g, ' ').trim(), e = split(was)[1];
    if (!s) return '';
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return e && !EXT.test(s) ? s + e : s;
  }
  var T = { tidy: tidy, plan: plan, named: named, split: split };
  root.JAITidyName = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
