import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkValidity, classes, validateRecord } from '../src/index.js';
import { genericRecords, readJson } from '../test-support/load.js';
import { isValid } from '../test-support/mini-json-schema.js';

const records = genericRecords();
const schema = readJson('schema/openebf-record-0.1.schema.json');

test('there are generic records to check', () => {
  assert.ok(records.length >= 12, `expected at least 12 generic records, found ${records.length}`);
});

for (const [file, record] of records) {
  test(`generic record ${file} is valid`, () => {
    assert.deepEqual(validateRecord(record), []);
    assert.ok(isValid(schema, record), 'record does not pass the JSON Schema');
    assert.deepEqual(checkValidity(record), [], 'behaviour lies outside the record\'s own validity range');
  });

  test(`generic record ${file} is marked as an estimate with a generic id`, () => {
    assert.equal(record.basis.confidence, 'estimate');
    assert.match(record.id, /^generic\./);
    assert.equal(record.manufacturer, undefined);
    assert.equal(record.model, undefined);
  });
}

test('generic record ids are unique', () => {
  const ids = records.map(([, record]) => record.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every class has at least one generic record, or is listed here as not covered yet', () => {
  const notCoveredYet = ['depalletizer'];
  const covered = new Set(records.map(([, record]) => record.class));
  for (const name of Object.keys(classes)) {
    assert.ok(covered.has(name) !== notCoveredYet.includes(name), `class "${name}": coverage does not match the list in this test`);
  }
});
