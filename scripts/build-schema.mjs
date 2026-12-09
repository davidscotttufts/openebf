#!/usr/bin/env node
// Generate schema/openebf-record-0.1.schema.json from spec/classes.json.
//
//   node scripts/build-schema.mjs          write the file
//   node scripts/build-schema.mjs --check  exit 1 if the file is stale
//
// The schema checks the shape of a record. A few rules need two fields at
// once (min <= max, low <= high, a real calendar date) and are checked only
// by the reference validator; SPEC.md section 15 lists them.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { classes, failureComponents, FORMAT_VERSION, parameterPaths } from '../src/vocabulary.js';
import {
  COMPONENT_INDEX_PATTERN, CONFIDENCE_LEVELS, DATE_PATTERN, DISTRIBUTIONS, ID_PATTERN,
  LIMITS, POSITIVE_FIELDS, SEMVER_PATTERN, URL_PATTERN,
} from '../src/validate.js';

export const SCHEMA_URL = new URL(`../schema/openebf-record-${FORMAT_VERSION}.schema.json`, import.meta.url);

/** @param {import('../index.d.ts').Parameter} p */
function parameterSchema(p) {
  const described = { description: p.unit ? `${p.description} Unit: ${p.unit}.` : p.description };
  switch (p.type) {
    case 'quantity':
      return { ...described, $ref: '#/$defs/quantity' };
    case 'number':
    case 'integer': {
      /** @type {Record<string, unknown>} */
      const s = { ...described, type: p.type };
      if (p.min !== undefined) s[p.exclusiveMin ? 'exclusiveMinimum' : 'minimum'] = p.min;
      if (p.max !== undefined) s.maximum = p.max;
      return s;
    }
    case 'boolean':
      return { ...described, type: 'boolean' };
    case 'enum':
      return { ...described, enum: [...(p.values ?? [])] };
    case 'object':
      return { ...described, ...groupSchema(p.parameters ?? {}) };
    default:
      throw new Error(`classes.json uses an unknown parameter type "${p.type}"`);
  }
}

/** @param {Readonly<Record<string, import('../index.d.ts').Parameter>>} parameters */
function groupSchema(parameters) {
  return {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: Object.fromEntries(Object.entries(parameters).map(([name, p]) => [name, parameterSchema(p)])),
  };
}

function quantitySchema() {
  const nonNegative = { type: 'number', minimum: 0 };
  const positive = { type: 'number', exclusiveMinimum: 0 };
  const forms = Object.entries(DISTRIBUTIONS).map(([name, fields]) => {
    const strict = /** @type {Record<string, string[]>} */ (POSITIVE_FIELDS)[name] ?? [];
    /** @type {Record<string, unknown>} */
    const properties = { distribution: { const: name } };
    for (const field of fields) {
      properties[field] = field === 'values'
        ? {
            type: 'array',
            minItems: 1,
            maxItems: LIMITS.empiricalValues,
            items: { type: 'array', prefixItems: [nonNegative, positive], minItems: 2, maxItems: 2 },
          }
        : strict.includes(field) ? positive : nonNegative;
    }
    return { type: 'object', additionalProperties: false, required: ['distribution', ...fields], properties };
  });
  return {
    description: 'A non-negative number, or a distribution object. The unit is fixed by the parameter.',
    oneOf: [nonNegative, ...forms],
  };
}

export function buildSchema() {
  const shortString = { type: 'string', minLength: 1, maxLength: LIMITS.shortString };
  const longString = { type: 'string', minLength: 1, maxLength: LIMITS.longString };

  /** @type {Record<string, unknown>} */
  const $defs = {
    quantity: quantitySchema(),
    failure: {
      type: 'object',
      additionalProperties: false,
      required: ['mtbf', 'mttr'],
      properties: {
        component: { type: 'string', description: 'The part that fails, such as lift/0. Absent: the whole unit.' },
        mtbf: { $ref: '#/$defs/quantity', description: 'Running time between failures. Unit: s.' },
        mttr: { $ref: '#/$defs/quantity', description: 'Time to repair. Unit: s.' },
      },
    },
    basis: {
      type: 'object',
      additionalProperties: false,
      required: ['source', 'confidence'],
      properties: {
        source: longString,
        confidence: { enum: [...CONFIDENCE_LEVELS] },
        date: { type: 'string', pattern: DATE_PATTERN },
        url: { type: 'string', pattern: URL_PATTERN, maxLength: LIMITS.url },
      },
    },
    range: {
      description: '[low, high], in the unit of the parameter.',
      type: 'array',
      prefixItems: [{ type: 'number' }, { type: 'number' }],
      minItems: 2,
      maxItems: 2,
    },
  };

  const perClass = Object.entries(classes).map(([name, cls]) => {
    $defs[`behaviour-${name}`] = { description: `${cls.title}. ${cls.description}`, ...groupSchema(cls.parameters) };
    const components = failureComponents[name];
    const failureItems = components
      ? { properties: { component: { pattern: `^(${components.join('|')})/${COMPONENT_INDEX_PATTERN}$` } } }
      : { not: { required: ['component'] } };
    return {
      if: { required: ['class'], properties: { class: { const: name } } },
      then: {
        properties: {
          behaviour: { $ref: `#/$defs/behaviour-${name}` },
          failures: { items: failureItems },
          validity: { propertyNames: { enum: parameterPaths(name, { numericOnly: true }).map((p) => p.path) } },
        },
      },
    };
  });

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `OpenEBF record ${FORMAT_VERSION}`,
    description: 'An Open Equipment Behaviour Format record: how one kind of material-handling equipment behaves, for discrete-event simulation.',
    $comment: 'Generated by scripts/build-schema.mjs from spec/classes.json. Do not edit by hand.',
    type: 'object',
    additionalProperties: false,
    required: ['openebf', 'id', 'version', 'name', 'class', 'behaviour', 'basis'],
    properties: {
      $schema: { type: 'string' },
      openebf: { const: FORMAT_VERSION },
      id: { type: 'string', pattern: ID_PATTERN, maxLength: LIMITS.shortString },
      version: { type: 'string', pattern: SEMVER_PATTERN, maxLength: LIMITS.shortString },
      name: shortString,
      manufacturer: shortString,
      model: shortString,
      class: { enum: Object.keys(classes) },
      behaviour: { type: 'object', minProperties: 1 },
      failures: { type: 'array', maxItems: LIMITS.failures, items: { $ref: '#/$defs/failure' } },
      basis: { $ref: '#/$defs/basis' },
      validity: { type: 'object', additionalProperties: { $ref: '#/$defs/range' } },
      extensions: { type: 'object', propertyNames: { pattern: ID_PATTERN } },
      notes: longString,
    },
    allOf: perClass,
    $defs,
  };
}

export function renderSchema() {
  return `${JSON.stringify(buildSchema(), null, 2)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = renderSchema();
  if (process.argv.includes('--check')) {
    let current = '';
    try { current = readFileSync(SCHEMA_URL, 'utf8'); } catch { /* missing counts as stale */ }
    if (current !== text) {
      console.error('schema is stale: run `npm run build:schema`');
      process.exit(1);
    }
  } else {
    writeFileSync(SCHEMA_URL, text);
    console.log(`wrote ${fileURLToPath(SCHEMA_URL)}`);
  }
}
