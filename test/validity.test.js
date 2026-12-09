import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkValidity } from '../src/index.js';
import { aisleRecord, baseRecord } from '../test-support/load.js';

test('a record inside its own ranges has no problems', () => {
  assert.deepEqual(checkValidity(baseRecord()), []);
});

test('a record with no validity has no problems', () => {
  assert.deepEqual(checkValidity(aisleRecord()), []);
  assert.deepEqual(checkValidity(aisleRecord(), { 'shuttle.speed': 99 }), []);
});

test('a record whose own value is outside its range is reported', () => {
  const record = baseRecord();
  record.behaviour.speed = 2;
  const problems = checkValidity(record);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].path, 'behaviour.speed');
  assert.match(problems[0].message, /expected 0\.1 to 1\.5, got 2/);
});

test('given values are checked instead of the record\'s own', () => {
  const record = baseRecord();
  assert.deepEqual(checkValidity(record, { speed: 1.5 }), []);
  assert.deepEqual(checkValidity(record, { speed: 0.1 }), []);
  assert.equal(checkValidity(record, { speed: 1.6 })[0].path, 'behaviour.speed');
  assert.deepEqual(checkValidity(record, { minGap: 100 }), [], 'a path with no range is not a problem');
});

test('nested paths and distributions are checked', () => {
  const record = /** @type {any} */ (aisleRecord());
  record.validity = { 'shuttle.speed': [1, 3] };
  assert.equal(checkValidity(record)[0].path, 'behaviour.shuttle.speed');

  const station = {
    class: 'station',
    behaviour: { cycleTime: { distribution: 'triangular', min: 30, mode: 45, max: 75 } },
    validity: { cycleTime: [20, 60] },
  };
  assert.equal(checkValidity(station).length, 1);
  station.validity.cycleTime = [20, 80];
  assert.deepEqual(checkValidity(station), []);
  assert.equal(checkValidity(station, { cycleTime: { distribution: 'exponential', mean: 90 } }).length, 1);
});

test('a parameter with a range that the record does not state is not a problem', () => {
  const record = /** @type {any} */ (baseRecord());
  record.validity = { width: [0.4, 1.2] };
  assert.deepEqual(checkValidity(record), []);
});
