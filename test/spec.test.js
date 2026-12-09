import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, classes, digest, failureComponents, parameterPaths, validateRecord, vocabulary, DISTRIBUTIONS, LIMITS } from '../src/index.js';
import { renderSpec } from '../scripts/build-spec.mjs';
import { readJson, readText } from '../test-support/load.js';

const spec = readText('SPEC.md');

/** The fenced block that follows a digest-example marker. @param {string} name */
function exampleBlock(name) {
  const match = spec.match(new RegExp(`<!-- digest-example: ${name} -->\\n\`\`\`[a-z]*\\n([\\s\\S]*?)\\n\`\`\``));
  assert.ok(match, `SPEC.md has no digest-example block "${name}"`);
  return match[1];
}

test('the generated tables in SPEC.md are up to date with spec/classes.json', () => {
  assert.equal(spec, renderSpec(spec), 'SPEC.md is stale: run `npm run build:spec`');
});

test('SPEC.md has a section for every class, and a row for every parameter', () => {
  Object.entries(classes).forEach(([name, cls], i) => {
    const heading = `### 7.${i + 1} ${cls.title} (\`${name}\`)`;
    const start = spec.indexOf(heading);
    assert.ok(start >= 0, `missing heading: ${heading}`);
    const next = spec.indexOf('\n### ', start + 1);
    const end = spec.indexOf('<!-- END GENERATED classes -->');
    const section = spec.slice(start, next > 0 && next < end ? next : end);
    for (const { path, parameter } of parameterPaths(name)) {
      const row = section.split('\n').find((line) => line.startsWith(`| \`${path}\` |`));
      assert.ok(row, `${name}: no row for ${path}`);
      assert.ok(row.includes(`| ${parameter.type} |`), `${name}.${path}: type is not ${parameter.type}`);
      assert.ok(row.includes(parameter.description), `${name}.${path}: description differs`);
      if (parameter.unit) assert.ok(row.includes(`\`${parameter.unit}\``), `${name}.${path}: unit is not ${parameter.unit}`);
    }
    for (const component of failureComponents[name] ?? []) {
      assert.ok(section.includes(`\`${component}/<index>\``), `${name}: failure component ${component} is not listed`);
    }
  });
});

test('SPEC.md describes every distribution and names the limits the library enforces', () => {
  for (const [name, fields] of Object.entries(DISTRIBUTIONS)) {
    const row = spec.split('\n').find((line) => line.startsWith(`| \`${name}\` |`));
    assert.ok(row, `no row for distribution ${name}`);
    for (const field of fields) assert.ok(row.includes(`\`${field}\``), `${name}: field ${field} is not in its row`);
  }
  const spaced = (/** @type {number} */ n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
  for (const limit of [LIMITS.fileBytes, LIMITS.shortString, LIMITS.longString, LIMITS.url, LIMITS.failures, LIMITS.empiricalValues]) {
    assert.ok(spec.includes(spaced(limit)), `SPEC.md section 18 does not state the limit ${spaced(limit)}`);
  }
});

test('SPEC.md is for the same format version as the vocabulary', () => {
  assert.equal(vocabulary.openebf, '0.1');
  assert.match(spec, /^Specification, version 0\.1 \(draft\)$/m);
});

test('the worked digest example in SPEC.md is correct', () => {
  const record = JSON.parse(exampleBlock('record'));
  assert.deepEqual(validateRecord(record), [], 'the example record is not valid');
  assert.ok(Object.hasOwn(record, '$schema'), 'the example should show that $schema is left out');
  const { $schema: _left, ...rest } = record;
  assert.equal(exampleBlock('canonical'), canonicalJson(rest));
  assert.equal(exampleBlock('digest'), digest(record));
});

test('the example record in section 4 of SPEC.md is valid', () => {
  const match = spec.match(/## 4\. The record[\s\S]*?```json\n([\s\S]*?)\n```/);
  assert.ok(match);
  assert.deepEqual(validateRecord(JSON.parse(match[1])), []);
});

test('the example record in README.md is valid', () => {
  const match = readText('README.md').match(/```json\n([\s\S]*?)\n```/);
  assert.ok(match, 'README.md has no JSON example');
  assert.deepEqual(validateRecord(JSON.parse(match[1])), []);
});

test('package.json agrees with the format version and has no dependencies', () => {
  const pkg = readJson('package.json');
  assert.ok(pkg.version.startsWith(`${vocabulary.openebf}.`));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});
