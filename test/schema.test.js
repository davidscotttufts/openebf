import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classes } from '../src/index.js';
import { renderSchema } from '../scripts/build-schema.mjs';
import { readJson, readText } from '../test-support/load.js';
import { isValid } from '../test-support/mini-json-schema.js';

test('the committed record schema is up to date with spec/classes.json', () => {
  assert.equal(
    readText('schema/openebf-record-0.1.schema.json'),
    renderSchema(),
    'schema/openebf-record-0.1.schema.json is stale: run `npm run build:schema`',
  );
});

test('the record schema is JSON Schema 2020-12 with one if/then per class', () => {
  const schema = readJson('schema/openebf-record-0.1.schema.json');
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(schema.allOf.map((/** @type {any} */ rule) => rule.if.properties.class.const), Object.keys(classes));
  assert.deepEqual(schema.properties.class.enum, Object.keys(classes));
  for (const name of Object.keys(classes)) {
    assert.deepEqual(Object.keys(schema.$defs[`behaviour-${name}`].properties), Object.keys(classes[name].parameters));
  }
});

test('the binding schema accepts the openflow3d binding and rejects a broken one', () => {
  const schema = readJson('schema/openebf-binding-0.1.schema.json');
  const binding = readJson('bindings/openflow3d.json');
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.ok(isValid(schema, binding));
  assert.ok(!isValid(schema, { ...binding, openebf: '9.9' }));
  assert.ok(!isValid(schema, { ...binding, classes: { conveyor: { fields: {} } } }));
  assert.ok(!isValid(schema, { ...binding, extra: 1 }));
  const { target: _target, ...noTarget } = binding;
  assert.ok(!isValid(schema, noTarget));
});
