'use strict';
// A worker that leaves on its first page (tests/lex-parse-pool.test.js).
require('worker_threads').parentPort.on('message', () => process.exit(3));
