// The OpenEBF vocabulary, loaded from spec/classes.json.
// Everything else in this library is driven by this one document.

import { readFileSync } from 'node:fs';

/** @typedef {import('../index.d.ts').Vocabulary} Vocabulary */
/** @typedef {import('../index.d.ts').Parameter} Parameter */

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
function deepFreeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** The whole vocabulary document (spec/classes.json), frozen. @type {Vocabulary} */
export const vocabulary = deepFreeze(
  JSON.parse(readFileSync(new URL('../spec/classes.json', import.meta.url), 'utf8')),
);

/** The equipment classes, keyed by class name. */
export const classes = vocabulary.classes;

/** Failure component names per class. A class that is not listed has none. */
export const failureComponents = vocabulary.failureComponents.byClass;

/** The version of the format this library reads and writes. */
export const FORMAT_VERSION = vocabulary.openebf;

/** Parameter types that hold a number, so may carry a validity range. */
export const NUMERIC_TYPES = Object.freeze(['quantity', 'number', 'integer']);

/**
 * List the parameters of a class as dotted paths, in vocabulary order.
 * Groups (type "object") are walked, not listed, unless `groups` is set.
 *
 * @param {string} className
 * @param {{ numericOnly?: boolean, groups?: boolean }} [options]
 * @returns {{ path: string, parameter: Parameter }[]} Empty when the class is unknown.
 */
export function parameterPaths(className, options = {}) {
  const cls = Object.hasOwn(classes, className) ? classes[className] : undefined;
  if (!cls) return [];
  /** @type {{ path: string, parameter: Parameter }[]} */
  const out = [];
  /** @param {Record<string, Parameter>} params @param {string} prefix */
  const walk = (params, prefix) => {
    for (const [name, parameter] of Object.entries(params)) {
      const path = prefix ? `${prefix}.${name}` : name;
      if (parameter.type === 'object') {
        if (options.groups && !options.numericOnly) out.push({ path, parameter });
        walk(parameter.parameters ?? {}, path);
      } else if (!options.numericOnly || NUMERIC_TYPES.includes(parameter.type)) {
        out.push({ path, parameter });
      }
    }
  };
  walk(cls.parameters, '');
  return out;
}
