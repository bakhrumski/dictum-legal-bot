'use strict';
// A worker that never answers (tests/lex-parse-pool.test.js: the time limit).
require('worker_threads').parentPort.on('message', () => {});
