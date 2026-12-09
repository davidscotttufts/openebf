#!/usr/bin/env node
// Fill the generated parts of SPEC.md from spec/classes.json: the units
// table (section 6) and the class sections (section 7).
//
//   node scripts/build-spec.mjs          rewrite SPEC.md in place
//   node scripts/build-spec.mjs --check  exit 1 if SPEC.md is stale
//
// The generated parts sit between marker comments. Do not edit them by hand.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { classes, failureComponents, parameterPaths } from '../src/vocabulary.js';
import { rangeText } from '../src/validate.js';

export const SPEC_URL = new URL('../SPEC.md', import.meta.url);

/** The number of the "Equipment classes" section in SPEC.md. */
const CLASS_SECTION = 7;

const UNIT_NAMES = {
  s: 'second',
  m: 'metre',
  'm/s': 'metre per second',
  'm/s2': 'metre per second squared',
  '1/h': 'per hour',
};

/** @param {string[][]} rows First row is the header. */
function table(rows) {
  const [head, ...body] = rows;
  return [head, head.map(() => '---'), ...body].map((row) => `| ${row.join(' | ')} |`).join('\n');
}

/** @param {import('../index.d.ts').Parameter} p */
function allowed(p) {
  switch (p.type) {
    case 'quantity': return 'at least 0, or a distribution';
    case 'number':
    case 'integer': return rangeText(p) || 'any';
    case 'boolean': return '`true`, `false`';
    case 'enum': return (p.values ?? []).map((v) => `\`${v}\``).join(', ');
    default: return '';
  }
}

export function renderUnits() {
  /** @type {Map<string, string[]>} */
  const users = new Map();
  for (const name of Object.keys(classes)) {
    for (const { path, parameter } of parameterPaths(name)) {
      if (!parameter.unit) continue;
      if (!Object.hasOwn(UNIT_NAMES, parameter.unit)) throw new Error(`no name for unit "${parameter.unit}" in scripts/build-spec.mjs`);
      users.set(parameter.unit, [...(users.get(parameter.unit) ?? []), `\`${name}\`: \`${path}\``]);
    }
  }
  users.set('s', [...(users.get('s') ?? []), 'every failure entry: `mtbf`, `mttr`']);
  const rows = [['Unit', 'Meaning', 'Used by']];
  for (const [unit, name] of Object.entries(UNIT_NAMES)) {
    if (users.has(unit)) rows.push([`\`${unit}\``, name, (users.get(unit) ?? []).join('; ')]);
  }
  return table(rows);
}

export function renderClasses() {
  const sections = Object.entries(classes).map(([name, cls], i) => {
    const rows = [['Parameter', 'Type', 'Unit', 'Allowed', 'Meaning']];
    for (const { path, parameter } of parameterPaths(name, { groups: true })) {
      const type = parameter.type === 'object' ? 'group' : parameter.type;
      rows.push([`\`${path}\``, type, parameter.unit ? `\`${parameter.unit}\`` : '', allowed(parameter), parameter.description]);
    }
    const components = failureComponents[name];
    const failure = components
      ? `Failure components: ${components.map((c) => `\`${c}/<index>\``).join(', ')}, or none for the whole unit.`
      : 'Failure components: none. A failure entry applies to the whole unit.';
    return `### ${CLASS_SECTION}.${i + 1} ${cls.title} (\`${name}\`)\n\n${cls.description}\n\n${table(rows)}\n\n${failure}`;
  });
  return sections.join('\n\n');
}

const PARTS = { units: renderUnits, classes: renderClasses };

/** Replace each generated part of the given SPEC.md text. @param {string} spec */
export function renderSpec(spec) {
  let out = spec;
  for (const [name, render] of Object.entries(PARTS)) {
    const begin = `<!-- BEGIN GENERATED ${name}: from spec/classes.json by scripts/build-spec.mjs. Do not edit. -->`;
    const end = `<!-- END GENERATED ${name} -->`;
    const from = out.indexOf(begin);
    const to = out.indexOf(end);
    if (from < 0 || to < from) throw new Error(`SPEC.md has no "${name}" markers`);
    out = `${out.slice(0, from + begin.length)}\n\n${render()}\n\n${out.slice(to)}`;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const current = readFileSync(SPEC_URL, 'utf8');
  const next = renderSpec(current);
  if (process.argv.includes('--check')) {
    if (current !== next) {
      console.error('SPEC.md is stale: run `npm run build:spec`');
      process.exit(1);
    }
  } else {
    writeFileSync(SPEC_URL, next);
    console.log(`wrote ${fileURLToPath(SPEC_URL)}`);
  }
}
