import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classes, digest, parameterPaths } from '../src/index.js';
import { baseRecord, genericRecords, pathOf, readJson } from '../test-support/load.js';

const CLI = pathOf('bin/openebf.mjs');

/** @param {string[]} args */
function run(...args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

/** Run a test with a fresh temporary directory. @param {(dir: string) => void} body */
function withTempDir(body) {
  const dir = mkdtempSync(join(tmpdir(), 'openebf-test-'));
  try {
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('--version prints the package version', () => {
  const { code, out } = run('--version');
  assert.equal(code, 0);
  assert.equal(out.trim(), readJson('package.json').version);
});

test('validate accepts the records directory and the bindings directory', () => {
  const { code, out } = run('validate', pathOf('records'), pathOf('bindings'));
  assert.equal(code, 0, out);
  assert.match(out, new RegExp(`^${genericRecords().length + 1} files valid$`, 'm'));
});

test('validate prints one line per problem as file: path: message, and exits 1', () => {
  withTempDir((dir) => {
    const bad = /** @type {any} */ (baseRecord());
    bad.behaviour.speed = 0;
    bad.basis.confidence = 'high';
    const badFile = join(dir, 'bad.json');
    const goodFile = join(dir, 'good.json');
    writeFileSync(badFile, JSON.stringify(bad));
    writeFileSync(goodFile, JSON.stringify({ ...baseRecord(), id: 'test.conveyor.good' }));
    const { code, out, err } = run('validate', dir);
    assert.equal(code, 1);
    const lines = out.trim().split('\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith(`${badFile}: behaviour.speed: expected a number greater than 0`), lines[0]);
    assert.ok(lines[1].startsWith(`${badFile}: basis.confidence: expected one of`), lines[1]);
    assert.match(err, /2 problems in 2 files/);
  });
});

test('validate reports a file that is not JSON, a missing file and a repeated id', () => {
  withTempDir((dir) => {
    writeFileSync(join(dir, 'broken.json'), '{ "openebf": ');
    writeFileSync(join(dir, 'one.json'), JSON.stringify(baseRecord()));
    writeFileSync(join(dir, 'two.json'), JSON.stringify(baseRecord()));
    const { code, out } = run('validate', dir, join(dir, 'missing.json'));
    assert.equal(code, 1);
    assert.match(out, /broken\.json: \(document\): cannot read as JSON/);
    assert.match(out, /two\.json: id: "test\.conveyor\.base" version 1\.0\.0 is also in .*one\.json/);
    assert.match(out, /missing\.json: \(document\): cannot read/);
  });
});

test('validate checks a binding document as a binding', () => {
  withTempDir((dir) => {
    const binding = readJson('bindings/openflow3d.json');
    delete binding.classes.crew;
    const file = join(dir, 'binding.json');
    writeFileSync(file, JSON.stringify(binding));
    const { code, out } = run('validate', file);
    assert.equal(code, 1);
    assert.match(out, /binding\.json: classes\.crew: class is neither bound here nor listed/);
  });
});

test('digest prints the digest and the file name', () => {
  const file = pathOf('records/generic/dock.pallet-door.json');
  const { code, out } = run('digest', file);
  assert.equal(code, 0);
  assert.equal(out, `${digest(readJson('records/generic/dock.pallet-door.json'))}  ${file}\n`);
});

test('digest exits 1 for a file it cannot read', () => {
  const { code, err } = run('digest', pathOf('records/generic/none.json'));
  assert.equal(code, 1);
  assert.match(err, /none\.json/);
});

test('classes prints a row for every parameter of every class', () => {
  const { code, out } = run('classes');
  assert.equal(code, 0);
  const rows = out.trim().split('\n').map((line) => line.split(/\s{2,}/));
  for (const name of Object.keys(classes)) {
    for (const { path, parameter } of parameterPaths(name)) {
      const row = rows.find((r) => r[0] === name && r[1] === path);
      assert.ok(row, `no row for ${name} ${path}`);
      assert.equal(row[2], parameter.type);
      assert.equal(row[3], parameter.unit ?? '-');
    }
  }
});

test('an unknown command or no command is a usage error', () => {
  assert.equal(run('frobnicate').code, 2);
  assert.equal(run().code, 2);
  assert.equal(run('validate').code, 2);
  assert.equal(run('--help').code, 0);
});
