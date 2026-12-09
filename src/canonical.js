// Canonical JSON and the record digest (SPEC.md section 13).

import { createHash } from 'node:crypto';

/** Deepest nesting canonicalJson will follow. Also stops cycles. */
export const MAX_DEPTH = 64;

/**
 * Write a JSON value in canonical form: object keys sorted at every depth
 * (by UTF-16 code unit, the default JavaScript sort), no whitespace, and
 * numbers and strings exactly as JSON.stringify writes them.
 *
 * @param {unknown} value A JSON value: null, boolean, finite number, string, array or plain object.
 * @returns {string}
 * @throws {TypeError} When the value is not JSON (undefined, NaN, Infinity, a function, a bigint, a symbol).
 * @throws {RangeError} When the value nests deeper than MAX_DEPTH.
 */
export function canonicalJson(value) {
  return write(value, 0);
}

/** @param {unknown} value @param {number} depth @returns {string} */
function write(value, depth) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError(`canonicalJson: ${value} is not a JSON number`);
      return JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (depth >= MAX_DEPTH) throw new RangeError(`canonicalJson: nested deeper than ${MAX_DEPTH} levels`);
      if (Array.isArray(value)) {
        return `[${value.map((item) => write(item, depth + 1)).join(',')}]`;
      }
      const object = /** @type {Record<string, unknown>} */ (value);
      const members = Object.keys(object)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${write(object[key], depth + 1)}`);
      return `{${members.join(',')}}`;
    }
    default:
      throw new TypeError(`canonicalJson: a ${typeof value} is not a JSON value`);
  }
}

/**
 * The digest of a record: the SHA-256, in lower-case hex, of the UTF-8 bytes
 * of its canonical JSON with the top-level `$schema` member left out.
 * The record is not validated first.
 *
 * @param {object} record
 * @returns {string} 64 hex characters.
 */
export function digest(record) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError('digest: expected a record object');
  }
  const { $schema: _ignored, ...rest } = /** @type {Record<string, unknown>} */ (record);
  return createHash('sha256').update(canonicalJson(rest), 'utf8').digest('hex');
}
