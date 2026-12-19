'use strict';

/**
 * multer with UTF-8 file names.
 *
 * Browsers send a multipart file name as UTF-8 bytes, but multer 1.x (busboy
 * with its default charset) reads them as latin1. A Cyrillic or Uzbek name
 * such as "Шартнома.docx" then reaches the route as "Ð¨Ð°Ñ...", and that
 * garbage is what people saw in the editor's document list.
 *
 * This module is a drop-in for require('multer'): the same factory and the
 * same statics (memoryStorage, diskStorage, MulterError). Every middleware it
 * builds (single, array, fields, any) fixes req.file / req.files names after
 * multer has run. fileFilter still sees multer's raw name, so a filter should
 * look only at the (ASCII) extension, as every filter here does.
 */
const multer = require('multer');

/**
 * The name the browser meant. Reads the latin1 code units back as bytes and
 * decodes them as UTF-8 only when those bytes are valid UTF-8; a name that is
 * plain ASCII, or that already holds characters above U+00FF, is left alone,
 * and so is a real latin1 name ("café.pdf") that is not valid UTF-8.
 */
function utf8Name(name) {
  const s = String(name == null ? '' : name);
  if (!/[\u0080-ÿ]/u.test(s) || /[^\u0000-ÿ]/u.test(s)) return s;
  const bytes = Buffer.from(s, 'latin1');
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) return s;
  return text;
}

function fixFile(f) {
  if (f && typeof f.originalname === 'string') f.originalname = utf8Name(f.originalname);
}

function fixRequest(req) {
  fixFile(req.file);
  const files = req.files;
  if (Array.isArray(files)) files.forEach(fixFile);
  else if (files && typeof files === 'object') Object.values(files).forEach(list => Array.isArray(list) && list.forEach(fixFile));
}

function wrap(mw) {
  return function utf8Upload(req, res, next) {
    mw(req, res, (err) => { fixRequest(req); next(err); });
  };
}

function utf8Multer(options) {
  const m = multer(options);
  for (const k of ['single', 'array', 'fields', 'any', 'none']) {
    if (typeof m[k] !== 'function') continue;
    const orig = m[k].bind(m);
    m[k] = (...args) => wrap(orig(...args));
  }
  return m;
}

utf8Multer.memoryStorage = multer.memoryStorage;
utf8Multer.diskStorage = multer.diskStorage;
utf8Multer.MulterError = multer.MulterError;
utf8Multer.utf8Name = utf8Name;
utf8Multer.fixRequest = fixRequest;

module.exports = utf8Multer;
