// A table of invalid records. Each must fail at the expected path, in the
// reference validator and (unless marked) in the JSON Schema too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRecord } from '../src/index.js';
import { aisleRecord, baseRecord, readJson } from '../test-support/load.js';
import { isValid } from '../test-support/mini-json-schema.js';

const schema = readJson('schema/openebf-record-0.1.schema.json');

/**
 * @typedef {object} Case
 * @property {string} name
 * @property {(record: any) => any} change Alters the base record, or returns a replacement.
 * @property {string} path The path the problem must be reported at.
 * @property {RegExp} [message] Text the message must contain.
 * @property {boolean} [aisle] Start from the shuttle-aisle record.
 * @property {boolean} [schema] False when the JSON Schema cannot express the rule.
 */

/** @type {Case[]} */
const cases = [
  // The document and its top-level members.
  { name: 'not an object', change: () => [], path: '', message: /expected a JSON object/ },
  { name: 'unknown top-level field', change: (r) => { r.colour = 'blue'; }, path: 'colour', message: /unknown field/ },
  { name: 'missing openebf', change: (r) => { delete r.openebf; }, path: 'openebf', message: /required/ },
  { name: 'wrong format version', change: (r) => { r.openebf = '0.2'; }, path: 'openebf', message: /"0\.1"/ },
  { name: 'format version as a number', change: (r) => { r.openebf = 0.1; }, path: 'openebf' },
  { name: 'missing id', change: (r) => { delete r.id; }, path: 'id' },
  { name: 'id with one word', change: (r) => { r.id = 'conveyor'; }, path: 'id', message: /joined by dots/ },
  { name: 'id in upper case', change: (r) => { r.id = 'Test.Conveyor'; }, path: 'id' },
  { name: 'id with an empty word', change: (r) => { r.id = 'test..conveyor'; }, path: 'id' },
  { name: 'missing version', change: (r) => { delete r.version; }, path: 'version' },
  { name: 'version that is not semver', change: (r) => { r.version = '1.0'; }, path: 'version', message: /semantic version/ },
  { name: 'version with a leading zero', change: (r) => { r.version = '01.0.0'; }, path: 'version' },
  { name: 'missing name', change: (r) => { delete r.name; }, path: 'name' },
  { name: 'empty name', change: (r) => { r.name = ''; }, path: 'name', message: /non-empty string/ },
  { name: 'name too long', change: (r) => { r.name = 'x'.repeat(201); }, path: 'name', message: /at most 200/ },
  { name: 'manufacturer not a string', change: (r) => { r.manufacturer = 7; }, path: 'manufacturer' },
  { name: 'notes not a string', change: (r) => { r.notes = ['a']; }, path: 'notes' },
  { name: '$schema not a string', change: (r) => { r.$schema = 1; }, path: '$schema' },
  { name: 'missing class', change: (r) => { delete r.class; }, path: 'class' },
  { name: 'unknown class', change: (r) => { r.class = 'crane'; }, path: 'class', message: /expected one of "conveyor"/ },

  // Behaviour.
  { name: 'missing behaviour', change: (r) => { delete r.behaviour; }, path: 'behaviour' },
  { name: 'empty behaviour', change: (r) => { r.behaviour = {}; }, path: 'behaviour', message: /at least one parameter/ },
  { name: 'behaviour not an object', change: (r) => { r.behaviour = [1]; }, path: 'behaviour' },
  { name: 'empty behaviour with an unknown class', change: (r) => { r.class = 'crane'; r.behaviour = {}; }, path: 'behaviour' },
  { name: 'unknown parameter for the class', change: (r) => { r.behaviour.cycleTime = 5; }, path: 'behaviour.cycleTime', message: /unknown parameter for class "conveyor"/ },
  { name: 'parameter of another class only', change: (r) => { r.class = 'station'; r.validity = {}; }, path: 'behaviour.speed' },
  { name: 'number as a string', change: (r) => { r.behaviour.speed = '0.5'; }, path: 'behaviour.speed', message: /expected a number greater than 0 \(m\/s\)/ },
  { name: 'number at an exclusive minimum', change: (r) => { r.behaviour.speed = 0; }, path: 'behaviour.speed', message: /greater than 0/ },
  { name: 'negative number', change: (r) => { r.behaviour.minGap = -0.1; }, path: 'behaviour.minGap', message: /at least 0/ },
  { name: 'distribution where a plain number is needed', change: (r) => { r.behaviour.speed = { distribution: 'constant', value: 1 }; }, path: 'behaviour.speed' },
  { name: 'unknown enum value', change: (r) => { r.behaviour.accumulation = 'sometimes'; }, path: 'behaviour.accumulation', message: /"accumulating", "non-accumulating"/ },
  { name: 'enum as a boolean', change: (r) => { r.behaviour.accumulation = true; }, path: 'behaviour.accumulation' },
  { name: 'group not an object', change: (r) => { r.behaviour.routing = 'wait'; }, path: 'behaviour.routing' },
  { name: 'empty group', change: (r) => { r.behaviour.routing = {}; }, path: 'behaviour.routing' },
  { name: 'unknown parameter in a group', change: (r) => { r.behaviour.routing.divert = 'left'; }, path: 'behaviour.routing.divert' },
  { name: 'unknown enum value in a group', change: (r) => { r.behaviour.routing.whenBlocked = 'drop'; }, path: 'behaviour.routing.whenBlocked' },
  { name: 'integer with a fraction', aisle: true, change: (r) => { r.behaviour.lifts = 1.5; }, path: 'behaviour.lifts', message: /whole number/ },
  { name: 'integer above its maximum', aisle: true, change: (r) => { r.behaviour.lifts = 3; }, path: 'behaviour.lifts', message: /at most 2/ },
  { name: 'integer below its minimum', aisle: true, change: (r) => { r.behaviour.storageDepth = 0; }, path: 'behaviour.storageDepth', message: /at least 1/ },
  { name: 'nested number out of range', aisle: true, change: (r) => { r.behaviour.shuttle.acceleration = 0; }, path: 'behaviour.shuttle.acceleration' },

  // Quantities.
  { name: 'negative quantity', change: (r) => { r.failures[0].mttr = -1; }, path: 'failures[0].mttr', message: /non-negative number \(s\)/ },
  { name: 'quantity as a string', change: (r) => { r.failures[0].mttr = '600'; }, path: 'failures[0].mttr' },
  { name: 'unknown distribution', change: (r) => { r.failures[0].mtbf = { distribution: 'weibull', shape: 2, scale: 1 }; }, path: 'failures[0].mtbf.distribution', message: /"constant", "exponential"/ },
  { name: 'distribution with no name', change: (r) => { r.failures[0].mtbf = { mean: 100 }; }, path: 'failures[0].mtbf.distribution' },
  { name: 'distribution with an extra key', change: (r) => { r.failures[0].mtbf.unit = 'h'; }, path: 'failures[0].mtbf.unit', message: /unknown field for a exponential distribution/ },
  { name: 'distribution with a missing field', change: (r) => { r.failures[0].mtbf = { distribution: 'uniform', min: 1 }; }, path: 'failures[0].mtbf.max' },
  { name: 'exponential with a zero mean', change: (r) => { r.failures[0].mtbf.mean = 0; }, path: 'failures[0].mtbf.mean', message: /greater than 0/ },
  { name: 'normal with a negative sd', change: (r) => { r.failures[0].mttr = { distribution: 'normal', mean: 600, sd: -1 }; }, path: 'failures[0].mttr.sd' },
  { name: 'lognormal with a zero mean', change: (r) => { r.failures[0].mttr = { distribution: 'lognormal', mean: 0, sd: 1 }; }, path: 'failures[0].mttr.mean' },
  { name: 'uniform with max below min', change: (r) => { r.failures[0].mttr = { distribution: 'uniform', min: 900, max: 300 }; }, path: 'failures[0].mttr.max', schema: false },
  { name: 'triangular with mode below min', change: (r) => { r.failures[0].mttr = { distribution: 'triangular', min: 300, mode: 200, max: 900 }; }, path: 'failures[0].mttr.mode', schema: false },
  { name: 'triangular with max below mode', change: (r) => { r.failures[0].mttr = { distribution: 'triangular', min: 300, mode: 600, max: 500 }; }, path: 'failures[0].mttr.max', schema: false },
  { name: 'empirical with no values', change: (r) => { r.failures[0].mttr = { distribution: 'empirical', values: [] }; }, path: 'failures[0].mttr.values' },
  { name: 'empirical with a bad pair', change: (r) => { r.failures[0].mttr = { distribution: 'empirical', values: [[300, 1], [600]] }; }, path: 'failures[0].mttr.values[1]' },
  { name: 'empirical with a zero weight', change: (r) => { r.failures[0].mttr = { distribution: 'empirical', values: [[300, 0]] }; }, path: 'failures[0].mttr.values[0][1]' },
  { name: 'empirical with a negative value', change: (r) => { r.failures[0].mttr = { distribution: 'empirical', values: [[-300, 1]] }; }, path: 'failures[0].mttr.values[0][0]' },
  { name: 'empirical with too many pairs', change: (r) => { r.failures[0].mttr = { distribution: 'empirical', values: Array.from({ length: 1025 }, (_, i) => [i, 1]) }; }, path: 'failures[0].mttr.values', message: /at most 1024/ },

  // Failures.
  { name: 'failures not an array', change: (r) => { r.failures = {}; }, path: 'failures' },
  { name: 'failure entry not an object', change: (r) => { r.failures = [5]; }, path: 'failures[0]' },
  { name: 'failure with no mtbf', change: (r) => { delete r.failures[0].mtbf; }, path: 'failures[0].mtbf', message: /required/ },
  { name: 'failure with no mttr', change: (r) => { delete r.failures[0].mttr; }, path: 'failures[0].mttr' },
  { name: 'failure with an extra key', change: (r) => { r.failures[0].cause = 'jam'; }, path: 'failures[0].cause' },
  { name: 'too many failure entries', change: (r) => { r.failures = Array.from({ length: 257 }, () => ({ mtbf: 1000, mttr: 10 })); }, path: 'failures', message: /at most 256/ },
  { name: 'component on a class with none', change: (r) => { r.failures[0].component = 'motor/0'; }, path: 'failures[0].component', message: /has no failure components/ },
  { name: 'unknown component for the class', aisle: true, change: (r) => { r.failures[0].component = 'chute/0'; }, path: 'failures[0].component', message: /"lift\/<index>", "shuttle\/<index>"/ },
  { name: 'component with no index', aisle: true, change: (r) => { r.failures[0].component = 'lift'; }, path: 'failures[0].component' },
  { name: 'component with a bad index', aisle: true, change: (r) => { r.failures[0].component = 'lift/01'; }, path: 'failures[0].component' },
  { name: 'component not a string', aisle: true, change: (r) => { r.failures[0].component = 0; }, path: 'failures[0].component' },
  { name: 'problem in the second failure entry', aisle: true, change: (r) => { r.failures.push({ component: 'shuttle/x', mtbf: 1, mttr: 1 }); }, path: 'failures[1].component' },

  // Basis.
  { name: 'missing basis', change: (r) => { delete r.basis; }, path: 'basis' },
  { name: 'basis not an object', change: (r) => { r.basis = 'estimate'; }, path: 'basis' },
  { name: 'basis with no source', change: (r) => { delete r.basis.source; }, path: 'basis.source' },
  { name: 'basis with an empty source', change: (r) => { r.basis.source = ''; }, path: 'basis.source' },
  { name: 'basis with no confidence', change: (r) => { delete r.basis.confidence; }, path: 'basis.confidence', message: /required/ },
  { name: 'unknown confidence', change: (r) => { r.basis.confidence = 'high'; }, path: 'basis.confidence', message: /"measured", "datasheet", "estimate"/ },
  { name: 'date in another form', change: (r) => { r.basis.date = '09/12/2026'; }, path: 'basis.date', message: /YYYY-MM-DD/ },
  { name: 'date that does not exist', change: (r) => { r.basis.date = '2026-02-30'; }, path: 'basis.date', schema: false },
  { name: 'url that is not http', change: (r) => { r.basis.url = 'javascript:alert(1)'; }, path: 'basis.url' },
  { name: 'url not a string', change: (r) => { r.basis.url = 5; }, path: 'basis.url' },
  { name: 'basis with an extra key', change: (r) => { r.basis.author = 'someone'; }, path: 'basis.author' },

  // Validity.
  { name: 'validity not an object', change: (r) => { r.validity = [0, 1]; }, path: 'validity' },
  { name: 'validity path that is not a parameter', change: (r) => { r.validity.load = [0, 50]; }, path: 'validity.load', message: /not a numeric parameter of class "conveyor"/ },
  { name: 'validity path that is an enum', change: (r) => { r.validity.accumulation = [0, 1]; }, path: 'validity.accumulation' },
  { name: 'validity path that is a group', aisle: true, change: (r) => { r.validity = { shuttle: [0, 1] }; }, path: 'validity.shuttle' },
  { name: 'validity path with a wrong nested name', aisle: true, change: (r) => { r.validity = { 'shuttle.velocity': [0, 1] }; }, path: 'validity["shuttle.velocity"]' },
  { name: 'validity range with one number', change: (r) => { r.validity.speed = [0.1]; }, path: 'validity.speed', message: /\[low, high\]/ },
  { name: 'validity range not numbers', change: (r) => { r.validity.speed = ['0.1', '1.5']; }, path: 'validity.speed' },
  { name: 'validity range upside down', change: (r) => { r.validity.speed = [1.5, 0.1]; }, path: 'validity.speed', message: /low to be at most high/, schema: false },

  // Extensions.
  { name: 'extensions not an object', change: (r) => { r.extensions = ['x']; }, path: 'extensions' },
  { name: 'extension key that is not reverse-DNS', change: (r) => { r.extensions = { drive: 1 }; }, path: 'extensions.drive', message: /reverse-DNS/ },
  { name: 'extension key in upper case', change: (r) => { r.extensions = { 'Com.Example.X': 1 }; }, path: 'extensions["Com.Example.X"]' },
];

test('the base records used by this table are valid', () => {
  assert.deepEqual(validateRecord(baseRecord()), []);
  assert.deepEqual(validateRecord(aisleRecord()), []);
  assert.ok(isValid(schema, baseRecord()));
  assert.ok(isValid(schema, aisleRecord()));
});

for (const c of cases) {
  test(`invalid: ${c.name} -> ${c.path || '(document)'}`, () => {
    const base = c.aisle ? aisleRecord() : baseRecord();
    const record = c.change(base) ?? base;
    const problems = validateRecord(record);
    const hit = problems.find((p) => p.path === c.path);
    assert.ok(hit, `expected a problem at "${c.path}", got ${JSON.stringify(problems)}`);
    if (c.message) assert.match(hit.message, c.message);
    for (const p of problems) {
      assert.equal(typeof p.path, 'string');
      assert.ok(p.message.length > 0);
    }
    if (c.schema === false) {
      assert.ok(isValid(schema, record), 'marked as beyond the JSON Schema, yet the schema rejects it: remove `schema: false`');
    } else {
      assert.ok(!isValid(schema, record), 'the JSON Schema accepts a record the validator rejects');
    }
  });
}

test('one mistake gives one problem', () => {
  const record = baseRecord();
  record.behaviour.speed = -1;
  assert.equal(validateRecord(record).length, 1);
});

test('several mistakes are all reported', () => {
  const record = /** @type {any} */ (baseRecord());
  record.behaviour.speed = -1;
  record.basis.confidence = 'high';
  record.extra = true;
  assert.deepEqual(validateRecord(record).map((p) => p.path).sort(), ['basis.confidence', 'behaviour.speed', 'extra']);
});

test('valid things the table might seem to forbid', () => {
  const record = /** @type {any} */ (baseRecord());
  record.$schema = '../schema/openebf-record-0.1.schema.json';
  record.manufacturer = 'Example Maker';
  record.model = 'RC-500';
  record.notes = 'A note.';
  record.failures = [];
  record.basis.url = 'https://example.com/datasheet.pdf';
  record.extensions = { 'com.example.drive': { anything: [1, 'two', null] } };
  record.validity = { minGap: [0, 0.5], width: [0.4, 1.2] };
  assert.deepEqual(validateRecord(record), []);
  assert.ok(isValid(schema, record));

  const aisle = /** @type {any} */ (aisleRecord());
  aisle.failures = [
    { component: 'lift/0', mtbf: 1000, mttr: 10 },
    { component: 'lift/0', mtbf: 5000, mttr: 60 },
    { component: 'shuttle/12', mtbf: { distribution: 'empirical', values: [[1000, 1], [2000, 3]] }, mttr: { distribution: 'lognormal', mean: 600, sd: 200 } },
    { mtbf: { distribution: 'triangular', min: 1, mode: 1, max: 1 }, mttr: { distribution: 'constant', value: 0 } },
  ];
  aisle.validity = { 'shuttle.speed': [1, 4], 'lift.loadsPerTrip': [1, 2] };
  assert.deepEqual(validateRecord(aisle), []);
  assert.ok(isValid(schema, aisle));
});
