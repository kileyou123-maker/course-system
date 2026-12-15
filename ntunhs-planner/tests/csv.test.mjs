import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvRows } from '../server/csv.js';
test('CSV accepts BOM, CRLF, quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsvRows('\uFEFFcode,name\r\nA,"Hello, ""world"""\r\n'), [['code','name'],['A','Hello, "world"']]);
});
test('CSV supports quoted line breaks and empty fields', () => {
  assert.deepEqual(parseCsvRows('a,b,c\n1,"two\nlines",'), [['a','b','c'],['1','two\nlines','']]);
});
test('CSV rejects malformed quoting', () => {
  assert.throws(() => parseCsvRows('a,"unclosed'));
  assert.throws(() => parseCsvRows('a,"b"x'));
});
