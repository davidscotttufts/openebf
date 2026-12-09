import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { canonicalJson, digest } from '../src/index.js';
import { baseRecord, genericRecords } from '../test-support/load.js';

/** Rebuild a value with every object's keys in reverse order. @param {any} v @returns {any} */
function reversed(v) {
  if (Array.isArray(v)) return v.map(reversed);
  if (v !== null && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).reverse().map((k) => [k, reversed(v[k])]));
  }
  return v;
}

test('canonicalJson sorts keys at every depth and writes no whitespace', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } }), '{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}');
});

test('canonicalJson writes numbers as JSON.stringify does', () => {
  assert.equal(canonicalJson([1.0, 0.050, 1e21, 1e-7, -0, 100, 2.5e3]), '[1,0.05,1e+21,1e-7,0,100,2500]');
});

test('canonicalJson writes strings as JSON.stringify does', () => {
  const text = 'a "quoted" \\ line\nbreak é  ';
  assert.equal(canonicalJson(text), JSON.stringify(text));
  assert.equal(canonicalJson({ 'k"ey': true }), '{"k\\"ey":true}');
});

test('canonicalJson keeps array order', () => {
  assert.equal(canonicalJson([3, 1, 2]), '[3,1,2]');
});

test('canonicalJson refuses values that are not JSON', () => {
  assert.throws(() => canonicalJson(NaN), TypeError);
  assert.throws(() => canonicalJson(Infinity), TypeError);
  assert.throws(() => canonicalJson({ a: undefined }), TypeError);
  assert.throws(() => canonicalJson(() => 1), TypeError);
  assert.throws(() => canonicalJson(10n), TypeError);
});

test('canonicalJson refuses a value that nests too deep, or refers to itself', () => {
  /** @type {any} */
  const loop = {};
  loop.self = loop;
  assert.throws(() => canonicalJson(loop), RangeError);
});

test('canonicalJson output parses back to the same value', () => {
  for (const [, record] of genericRecords()) {
    assert.deepEqual(JSON.parse(canonicalJson(record)), record);
  }
});

test('digest is the SHA-256 of the canonical JSON', () => {
  const record = baseRecord();
  const expected = createHash('sha256').update(canonicalJson(record), 'utf8').digest('hex');
  assert.equal(digest(record), expected);
  assert.match(digest(record), /^[0-9a-f]{64}$/);
});

test('digest is stable: a fixed record has a fixed digest', () => {
  const record = { openebf: '0.1', id: 'a.b', version: '1.0.0', name: 'x', class: 'depalletizer', behaviour: { cycleTime: 5 }, basis: { source: 's', confidence: 'estimate' } };
  assert.equal(digest(record), digest(structuredClone(record)));
  assert.equal(digest(record), '78b80ea0959e74c17058cb1277c41970dbc0978ff5dc84b110f6e1e473fcc3b2');
});

test('digest does not depend on key order', () => {
  for (const [file, record] of genericRecords()) {
    assert.equal(digest(reversed(record)), digest(record), file);
  }
});

test('digest does not depend on formatting or on how a number is written', () => {
  const a = JSON.parse('{"id":"a.b","behaviour":{"speed":1.0,"minGap":0.050}}');
  const b = JSON.parse('{\n  "behaviour": { "minGap": 5e-2, "speed": 1 },\n  "id": "a.b"\n}');
  assert.equal(digest(a), digest(b));
});

test('digest leaves out the top-level $schema only', () => {
  const record = baseRecord();
  assert.equal(digest({ $schema: 'anything', ...record }), digest(record));
  const inner = { ...record, extensions: { 'com.example.x': { $schema: 'kept' } } };
  const innerOther = { ...record, extensions: { 'com.example.x': {} } };
  assert.notEqual(digest(inner), digest(innerOther));
});

test('digest changes when any other content changes', () => {
  const record = baseRecord();
  const seen = new Set([digest(record)]);
  /** @type {((r: any) => void)[]} */
  const changes = [
    (r) => { r.behaviour.speed = 0.6; },
    (r) => { r.notes = 'A note.'; },
    (r) => { r.basis.confidence = 'measured'; },
    (r) => { r.extensions = { 'com.example.x': 1 }; },
    (r) => { r.version = '1.0.1'; },
  ];
  for (const change of changes) {
    const altered = baseRecord();
    change(altered);
    seen.add(digest(altered));
  }
  assert.equal(seen.size, changes.length + 1);
});

test('digest refuses a value that is not a record object', () => {
  assert.throws(() => digest(/** @type {any} */ (null)), TypeError);
  assert.throws(() => digest(/** @type {any} */ ([])), TypeError);
});

test('generic records all have different digests', () => {
  const digests = genericRecords().map(([, record]) => digest(record));
  assert.equal(new Set(digests).size, digests.length);
});
