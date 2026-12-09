import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classes, parameterPaths, validateBinding } from '../src/index.js';
import { readJson } from '../test-support/load.js';

const load = () => readJson('bindings/openflow3d.json');

test('the openflow3d binding is valid', () => {
  assert.deepEqual(validateBinding(load()), []);
});

test('every parameter path in the openflow3d binding exists in classes.json', () => {
  const binding = load();
  for (const [name, entry] of Object.entries(/** @type {Record<string, any>} */ (binding.classes))) {
    assert.ok(Object.hasOwn(classes, name), `binding names an unknown class "${name}"`);
    const known = parameterPaths(name).map((p) => p.path);
    for (const group of ['fields', 'values', 'notRepresented']) {
      for (const path of Object.keys(entry[group] ?? {})) {
        assert.ok(known.includes(path), `${name}.${group}: "${path}" is not a parameter of the class`);
      }
    }
  }
});

test('every class is bound or explicitly listed as unbound', () => {
  const binding = load();
  for (const name of Object.keys(classes)) {
    const bound = Object.hasOwn(binding.classes, name);
    const listed = Object.hasOwn(binding.unboundClasses ?? {}, name);
    assert.ok(bound !== listed, `class "${name}" must be in exactly one of classes and unboundClasses`);
  }
});

test('every parameter of a bound class is mapped or explained', () => {
  const binding = load();
  for (const [name, entry] of Object.entries(/** @type {Record<string, any>} */ (binding.classes))) {
    for (const { path } of parameterPaths(name)) {
      const mapped = Object.hasOwn(entry.fields, path);
      const explained = Object.hasOwn(entry.notRepresented ?? {}, path);
      assert.ok(mapped !== explained, `${name}: "${path}" must be in exactly one of fields and notRepresented`);
    }
  }
});

/** @type {{ name: string, change: (b: any) => any, path: string }[]} */
const broken = [
  { name: 'not an object', change: () => 'openflow3d', path: '' },
  { name: 'unknown top-level field', change: (b) => { b.vendor = 'x'; }, path: 'vendor' },
  { name: 'wrong format version', change: (b) => { b.openebf = '1.0'; }, path: 'openebf' },
  { name: 'missing target', change: (b) => { delete b.target; }, path: 'target' },
  { name: 'target with no name', change: (b) => { delete b.target.name; }, path: 'target.name' },
  { name: 'binding name in upper case', change: (b) => { b.binding = 'OpenFlow'; }, path: 'binding' },
  { name: 'class left out', change: (b) => { delete b.classes.crew; }, path: 'classes.crew' },
  { name: 'class both bound and unbound', change: (b) => { b.unboundClasses = { crew: 'No people.' }; }, path: 'unboundClasses.crew' },
  { name: 'unknown class bound', change: (b) => { b.classes.crane = { nodeType: 'crane', fields: {} }; }, path: 'classes.crane' },
  { name: 'unknown class listed as unbound', change: (b) => { b.unboundClasses = { crane: 'None.' }; }, path: 'unboundClasses.crane' },
  { name: 'no nodeType', change: (b) => { delete b.classes.conveyor.nodeType; }, path: 'classes.conveyor.nodeType' },
  { name: 'no fields', change: (b) => { delete b.classes.depalletizer.fields; }, path: 'classes.depalletizer.fields' },
  { name: 'unknown parameter path', change: (b) => { b.classes.conveyor.fields.length = 'length'; }, path: 'classes.conveyor.fields.length' },
  { name: 'group named instead of its parameters', change: (b) => { b.classes.conveyor.fields.routing = 'routing'; }, path: 'classes.conveyor.fields.routing' },
  { name: 'parameter neither mapped nor explained', change: (b) => { delete b.classes.conveyor.fields.width; }, path: 'classes.conveyor.fields.width' },
  { name: 'nested parameter neither mapped nor explained', change: (b) => { delete b.classes['shuttle-aisle'].fields['lift.speed']; }, path: 'classes["shuttle-aisle"].fields["lift.speed"]' },
  { name: 'parameter both mapped and explained', change: (b) => { b.classes.conveyor.notRepresented.speed = 'Fixed.'; }, path: 'classes.conveyor.notRepresented.speed' },
  { name: 'value map for a parameter that is not an enum', change: (b) => { b.classes.station.values.places = { 1: 'one' }; }, path: 'classes.station.values.places' },
  { name: 'value map with an unknown value', change: (b) => { b.classes.station.values.operation.remote = 'tele'; }, path: 'classes.station.values.operation.remote' },
  { name: 'value map that misses a value', change: (b) => { delete b.classes.station.values.operation.automatic; }, path: 'classes.station.values.operation.automatic' },
  { name: 'unknown distribution', change: (b) => { b.distributions.weibull = '{ weibull: [k, l] }'; }, path: 'distributions.weibull' },
  { name: 'failures with a missing part', change: (b) => { delete b.failures.mttr; }, path: 'failures.mttr' },
];

for (const c of broken) {
  test(`invalid binding: ${c.name} -> ${c.path || '(document)'}`, () => {
    const binding = load();
    const problems = validateBinding(c.change(binding) ?? binding);
    assert.ok(problems.some((p) => p.path === c.path), `expected a problem at "${c.path}", got ${JSON.stringify(problems)}`);
  });
}

test('a class may be listed as unbound instead of bound', () => {
  const binding = load();
  delete binding.classes.crew;
  binding.unboundClasses = { crew: 'The simulator has no people.' };
  assert.deepEqual(validateBinding(binding), []);
});
