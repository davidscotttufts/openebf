// The reference record validator. It is driven by spec/classes.json and
// uses no JSON Schema library.

import { classes, failureComponents, FORMAT_VERSION, NUMERIC_TYPES, parameterPaths } from './vocabulary.js';

/** @typedef {import('../index.d.ts').Problem} Problem */
/** @typedef {import('../index.d.ts').Parameter} Parameter */

/** Size limits a record must keep to (SPEC.md section 18). */
export const LIMITS = Object.freeze({
  /** Longest `name`, `manufacturer` or `model`, in characters. */
  shortString: 200,
  /** Longest `notes` or `basis.source`, in characters. */
  longString: 10000,
  /** Longest `basis.url`, in characters. */
  url: 2000,
  /** Most entries in `failures`. */
  failures: 256,
  /** Most pairs in an empirical distribution. */
  empiricalValues: 1024,
  /** Largest record file the command-line tool reads, in bytes. */
  fileBytes: 1048576,
});

export const ID_PATTERN = '^[a-z][a-z0-9-]*(\\.[a-z0-9][a-z0-9-]*)+$';
export const SEMVER_PATTERN =
  '^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)' +
  '(?:-((?:0|[1-9]\\d*|\\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\\.(?:0|[1-9]\\d*|\\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?' +
  '(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$';
export const DATE_PATTERN = '^\\d{4}-\\d{2}-\\d{2}$';
export const URL_PATTERN = '^https?://';
export const COMPONENT_INDEX_PATTERN = '(0|[1-9][0-9]*)';
export const CONFIDENCE_LEVELS = Object.freeze(['measured', 'datasheet', 'estimate']);

const ID_RE = new RegExp(ID_PATTERN);
const SEMVER_RE = new RegExp(SEMVER_PATTERN);
const DATE_RE = new RegExp(DATE_PATTERN);

/**
 * The distributions a quantity may use, with the fields each one takes.
 * `values` is the list of [value, weight] pairs of the empirical distribution.
 */
export const DISTRIBUTIONS = Object.freeze({
  constant: Object.freeze(['value']),
  exponential: Object.freeze(['mean']),
  uniform: Object.freeze(['min', 'max']),
  normal: Object.freeze(['mean', 'sd']),
  lognormal: Object.freeze(['mean', 'sd']),
  triangular: Object.freeze(['min', 'mode', 'max']),
  empirical: Object.freeze(['values']),
});

/** Distribution fields that must be greater than zero, not just non-negative. */
export const POSITIVE_FIELDS = Object.freeze({ exponential: ['mean'], lognormal: ['mean'] });

const TOP_LEVEL = [
  '$schema', 'openebf', 'id', 'version', 'name', 'manufacturer', 'model', 'class',
  'behaviour', 'failures', 'basis', 'validity', 'extensions', 'notes',
];
const REQUIRED = ['openebf', 'id', 'version', 'name', 'class', 'behaviour', 'basis'];

// ---------------------------------------------------------------- helpers

/** @param {unknown} v @returns {v is Record<string, unknown>} */
export function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** @param {unknown} v @returns {v is number} */
function isNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** A short rendering of a value for an error message. @param {unknown} v */
export function show(v) {
  if (v === undefined) return 'nothing';
  if (Array.isArray(v)) return v.length <= 4 && v.every((x) => !x || typeof x !== 'object') ? JSON.stringify(v) : 'an array';
  if (v !== null && typeof v === 'object') return 'an object';
  const text = JSON.stringify(v) ?? String(v);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

/** Join a path and a key: `a.b`, or `a["x.y"]` when the key is not a plain word. */
export function join(/** @type {string} */ path, /** @type {string} */ key) {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) return path ? `${path}.${key}` : key;
  return `${path}[${JSON.stringify(key)}]`;
}

/** @param {readonly string[]} items */
export function list(items) {
  return items.map((s) => `"${s}"`).join(', ');
}

/** @param {string} text */
function isRealDate(text) {
  if (!DATE_RE.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** @param {string} text */
export function isHttpUrl(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** The allowed range of a number or integer parameter, in words. @param {Parameter} p */
export function rangeText(p) {
  const parts = [];
  if (p.min !== undefined) parts.push(`${p.exclusiveMin ? 'greater than' : 'at least'} ${p.min}`);
  if (p.max !== undefined) parts.push(`at most ${p.max}`);
  return parts.join(' and ');
}

// ---------------------------------------------------------------- checker

class Checker {
  constructor() {
    /** @type {Problem[]} */
    this.problems = [];
  }

  /** @param {string} path @param {string} message */
  add(path, message) {
    this.problems.push({ path, message });
  }

  /**
   * @param {Record<string, unknown>} object @param {string} path
   * @param {readonly string[]} allowed @param {string} what
   */
  unknownKeys(object, path, allowed, what) {
    for (const key of Object.keys(object)) {
      if (!allowed.includes(key)) this.add(join(path, key), `unknown ${what}; expected one of ${list(allowed)}`);
    }
  }

  /**
   * @param {unknown} v @param {string} path @param {number} max
   * @returns {v is string}
   */
  string(v, path, max) {
    if (typeof v !== 'string' || v.length === 0) {
      this.add(path, `expected a non-empty string, got ${show(v)}`);
      return false;
    }
    if (v.length > max) {
      this.add(path, `expected at most ${max} characters, got ${v.length}`);
      return false;
    }
    return true;
  }

  /** @param {unknown} v @param {string} path @param {string} unit */
  quantity(v, path, unit) {
    const inUnit = unit ? ` (${unit})` : '';
    if (typeof v === 'number') {
      if (!isNumber(v) || v < 0) this.add(path, `expected a non-negative number${inUnit} or a distribution object, got ${show(v)}`);
      return;
    }
    if (!isObject(v)) {
      this.add(path, `expected a non-negative number${inUnit} or a distribution object, got ${show(v)}`);
      return;
    }
    const names = Object.keys(DISTRIBUTIONS);
    const name = v.distribution;
    if (typeof name !== 'string' || !Object.hasOwn(DISTRIBUTIONS, name)) {
      this.add(join(path, 'distribution'), `expected one of ${list(names)}, got ${show(name)}`);
      return;
    }
    const kind = /** @type {keyof typeof DISTRIBUTIONS} */ (name);
    const fields = DISTRIBUTIONS[kind];
    this.unknownKeys(v, path, ['distribution', ...fields], `field for a ${kind} distribution`);

    if (kind === 'empirical') {
      this.empirical(v.values, join(path, 'values'), inUnit);
      return;
    }
    const positive = /** @type {Record<string, string[]>} */ (POSITIVE_FIELDS)[kind] ?? [];
    let complete = true;
    for (const field of fields) {
      const x = v[field];
      const strict = positive.includes(field);
      if (!isNumber(x) || x < 0 || (strict && x === 0)) {
        this.add(join(path, field), `expected a number ${strict ? 'greater than 0' : 'of at least 0'}${inUnit}, got ${show(x)}`);
        complete = false;
      }
    }
    if (!complete) return;
    const n = /** @type {Record<string, number>} */ (v);
    if (kind === 'uniform' && n.max < n.min) {
      this.add(join(path, 'max'), `expected max to be at least min (${n.min}), got ${n.max}`);
    }
    if (kind === 'triangular') {
      if (n.mode < n.min) this.add(join(path, 'mode'), `expected mode to be at least min (${n.min}), got ${n.mode}`);
      if (n.max < n.mode) this.add(join(path, 'max'), `expected max to be at least mode (${n.mode}), got ${n.max}`);
    }
  }

  /** @param {unknown} values @param {string} path @param {string} inUnit */
  empirical(values, path, inUnit) {
    if (!Array.isArray(values) || values.length === 0) {
      this.add(path, `expected a non-empty array of [value, weight] pairs, got ${show(values)}`);
      return;
    }
    if (values.length > LIMITS.empiricalValues) {
      this.add(path, `expected at most ${LIMITS.empiricalValues} [value, weight] pairs, got ${values.length}`);
      return;
    }
    values.forEach((pair, i) => {
      const at = `${path}[${i}]`;
      if (!Array.isArray(pair) || pair.length !== 2) {
        this.add(at, `expected a [value, weight] pair, got ${show(pair)}`);
        return;
      }
      const [value, weight] = pair;
      if (!isNumber(value) || value < 0) this.add(`${at}[0]`, `expected a value of at least 0${inUnit}, got ${show(value)}`);
      if (!isNumber(weight) || weight <= 0) this.add(`${at}[1]`, `expected a weight greater than 0, got ${show(weight)}`);
    });
  }

  /** @param {unknown} v @param {Parameter} p @param {string} path */
  parameter(v, p, path) {
    const inUnit = p.unit ? ` (${p.unit})` : '';
    switch (p.type) {
      case 'quantity':
        this.quantity(v, path, p.unit ?? '');
        return;
      case 'number':
      case 'integer': {
        const range = rangeText(p);
        const noun = p.type === 'integer' ? 'a whole number' : 'a number';
        const expected = `expected ${noun}${range ? ` ${range}` : ''}${inUnit}`;
        const typed = p.type === 'integer' ? Number.isSafeInteger(v) : isNumber(v);
        if (!typed) {
          this.add(path, `${expected}, got ${show(v)}`);
          return;
        }
        const x = /** @type {number} */ (v);
        const tooLow = p.min !== undefined && (p.exclusiveMin ? x <= p.min : x < p.min);
        const tooHigh = p.max !== undefined && x > p.max;
        if (tooLow || tooHigh) this.add(path, `${expected}, got ${show(v)}`);
        return;
      }
      case 'boolean':
        if (typeof v !== 'boolean') this.add(path, `expected true or false, got ${show(v)}`);
        return;
      case 'enum':
        if (typeof v !== 'string' || !(p.values ?? []).includes(v)) {
          this.add(path, `expected one of ${list(p.values ?? [])}, got ${show(v)}`);
        }
        return;
      case 'object':
        this.group(v, p.parameters ?? {}, path, `parameter in ${path}`);
        return;
      default:
        this.add(path, `the vocabulary gives this parameter an unknown type ${show(p.type)}`);
    }
  }

  /**
   * @param {unknown} v @param {Record<string, Parameter>} parameters
   * @param {string} path @param {string} what
   */
  group(v, parameters, path, what) {
    if (!isObject(v)) {
      this.add(path, `expected an object of parameters, got ${show(v)}`);
      return;
    }
    const names = Object.keys(parameters);
    if (Object.keys(v).length === 0) {
      this.add(path, `expected at least one parameter; the choices are ${list(names)}`);
      return;
    }
    for (const [key, value] of Object.entries(v)) {
      if (!Object.hasOwn(parameters, key)) {
        this.add(join(path, key), `unknown ${what}; expected one of ${list(names)}`);
      } else {
        this.parameter(value, parameters[key], join(path, key));
      }
    }
  }

  /** @param {unknown} failures @param {string | undefined} className */
  failures(failures, className) {
    if (!Array.isArray(failures)) {
      this.add('failures', `expected an array of failure entries, got ${show(failures)}`);
      return;
    }
    if (failures.length > LIMITS.failures) {
      this.add('failures', `expected at most ${LIMITS.failures} entries, got ${failures.length}`);
      return;
    }
    const components = className && Object.hasOwn(failureComponents, className) ? failureComponents[className] : [];
    failures.forEach((entry, i) => {
      const path = `failures[${i}]`;
      if (!isObject(entry)) {
        this.add(path, `expected an object with "mtbf" and "mttr", got ${show(entry)}`);
        return;
      }
      this.unknownKeys(entry, path, ['component', 'mtbf', 'mttr'], 'field in a failure entry');
      for (const key of ['mtbf', 'mttr']) {
        if (!Object.hasOwn(entry, key)) this.add(join(path, key), 'required: expected a quantity in seconds');
        else this.quantity(entry[key], join(path, key), 's');
      }
      if (Object.hasOwn(entry, 'component') && className) {
        const c = entry.component;
        const at = join(path, 'component');
        if (components.length === 0) {
          this.add(at, `class "${className}" has no failure components; leave "component" out to mean the whole unit`);
        } else {
          const re = new RegExp(`^(${components.join('|')})/${COMPONENT_INDEX_PATTERN}$`);
          if (typeof c !== 'string' || !re.test(c)) {
            const forms = components.map((name) => `${name}/<index>`);
            this.add(at, `expected ${list(forms)} with a whole-number index such as "${components[0]}/0", got ${show(c)}`);
          }
        }
      }
    });
  }

  /** @param {unknown} basis */
  basis(basis) {
    if (!isObject(basis)) {
      this.add('basis', `expected an object with "source" and "confidence", got ${show(basis)}`);
      return;
    }
    this.unknownKeys(basis, 'basis', ['source', 'confidence', 'date', 'url'], 'field in basis');
    if (!Object.hasOwn(basis, 'source')) this.add('basis.source', 'required: expected a string saying where the figures come from');
    else this.string(basis.source, 'basis.source', LIMITS.longString);
    if (typeof basis.confidence !== 'string' || !CONFIDENCE_LEVELS.includes(basis.confidence)) {
      const lead = Object.hasOwn(basis, 'confidence') ? '' : 'required: ';
      this.add('basis.confidence', `${lead}expected one of ${list(CONFIDENCE_LEVELS)}, got ${show(basis.confidence)}`);
    }
    if (Object.hasOwn(basis, 'date') && (typeof basis.date !== 'string' || !isRealDate(basis.date))) {
      this.add('basis.date', `expected a calendar date written YYYY-MM-DD, got ${show(basis.date)}`);
    }
    if (Object.hasOwn(basis, 'url')) {
      const url = basis.url;
      if (typeof url !== 'string' || url.length > LIMITS.url || !isHttpUrl(url)) {
        this.add('basis.url', `expected an http or https URL of at most ${LIMITS.url} characters, got ${show(url)}`);
      }
    }
  }

  /** @param {unknown} validity @param {string | undefined} className */
  validity(validity, className) {
    if (!isObject(validity)) {
      this.add('validity', `expected an object of parameter path to [low, high], got ${show(validity)}`);
      return;
    }
    const numeric = className ? parameterPaths(className, { numericOnly: true }).map((p) => p.path) : [];
    for (const [key, range] of Object.entries(validity)) {
      const path = join('validity', key);
      if (className && !numeric.includes(key)) {
        this.add(path, `not a numeric parameter of class "${className}"; expected one of ${list(numeric)}`);
        continue;
      }
      if (!Array.isArray(range) || range.length !== 2 || !isNumber(range[0]) || !isNumber(range[1])) {
        this.add(path, `expected [low, high] as two numbers, got ${show(range)}`);
      } else if (range[0] > range[1]) {
        this.add(path, `expected low to be at most high, got ${show(range)}`);
      }
    }
  }

  /** @param {unknown} extensions */
  extensions(extensions) {
    if (!isObject(extensions)) {
      this.add('extensions', `expected an object keyed by reverse-DNS names, got ${show(extensions)}`);
      return;
    }
    for (const key of Object.keys(extensions)) {
      if (!ID_RE.test(key)) {
        this.add(join('extensions', key), 'expected a reverse-DNS key in lower case, such as "com.example.drive"');
      }
    }
  }
}

// ---------------------------------------------------------------- public

/**
 * Check a record against OpenEBF 0.1.
 *
 * @param {unknown} record A parsed JSON value.
 * @returns {Problem[]} One entry per problem; empty when the record is valid.
 */
export function validateRecord(record) {
  const c = new Checker();
  if (!isObject(record)) {
    c.add('', `expected a JSON object, got ${show(record)}`);
    return c.problems;
  }
  for (const key of Object.keys(record)) {
    if (!TOP_LEVEL.includes(key)) {
      c.add(join('', key), `unknown field; expected one of ${list(TOP_LEVEL)}. Vendor data belongs under "extensions"`);
    }
  }
  const has = (/** @type {string} */ key) => Object.hasOwn(record, key);
  for (const key of REQUIRED) if (!has(key)) c.add(key, 'required field is missing');

  if (has('$schema') && typeof record.$schema !== 'string') c.add('$schema', `expected a string, got ${show(record.$schema)}`);
  if (has('openebf') && record.openebf !== FORMAT_VERSION) {
    c.add('openebf', `expected the format version "${FORMAT_VERSION}", got ${show(record.openebf)}`);
  }
  if (has('id') && (typeof record.id !== 'string' || record.id.length > LIMITS.shortString || !ID_RE.test(record.id))) {
    c.add('id', `expected lower-case words joined by dots, such as "generic.conveyor.roller-accumulating", of at most ${LIMITS.shortString} characters, got ${show(record.id)}`);
  }
  if (has('version') && (typeof record.version !== 'string' || record.version.length > LIMITS.shortString || !SEMVER_RE.test(record.version))) {
    c.add('version', `expected a semantic version such as "1.0.0", got ${show(record.version)}`);
  }
  if (has('name')) c.string(record.name, 'name', LIMITS.shortString);
  if (has('manufacturer')) c.string(record.manufacturer, 'manufacturer', LIMITS.shortString);
  if (has('model')) c.string(record.model, 'model', LIMITS.shortString);
  if (has('notes')) c.string(record.notes, 'notes', LIMITS.longString);

  /** @type {string | undefined} */
  let className;
  if (has('class')) {
    if (typeof record.class === 'string' && Object.hasOwn(classes, record.class)) className = record.class;
    else c.add('class', `expected one of ${list(Object.keys(classes))}, got ${show(record.class)}`);
  }

  if (has('behaviour')) {
    if (className) {
      c.group(record.behaviour, classes[className].parameters, 'behaviour', `parameter for class "${className}"`);
    } else if (!isObject(record.behaviour) || Object.keys(record.behaviour).length === 0) {
      c.add('behaviour', `expected an object with at least one parameter, got ${show(record.behaviour)}`);
    }
  }
  if (has('failures')) c.failures(record.failures, className);
  if (has('basis')) c.basis(record.basis);
  if (has('validity')) c.validity(record.validity, className);
  if (has('extensions')) c.extensions(record.extensions);
  return c.problems;
}

/**
 * The numbers a parameter value may take, for comparison with a validity range.
 * A plain number gives itself. A bounded distribution gives its bounds; an
 * unbounded one (exponential, normal, lognormal) gives its mean.
 *
 * @param {unknown} value
 * @returns {number[]}
 */
function extent(value) {
  if (isNumber(value)) return [value];
  if (!isObject(value)) return [];
  const v = /** @type {Record<string, any>} */ (value);
  switch (v.distribution) {
    case 'constant': return [v.value];
    case 'uniform':
    case 'triangular': return [v.min, v.max];
    case 'exponential':
    case 'normal':
    case 'lognormal': return [v.mean];
    case 'empirical': return Array.isArray(v.values) ? v.values.map((/** @type {any} */ pair) => pair?.[0]) : [];
    default: return [];
  }
}

/** @param {unknown} root @param {string} path */
function valueAt(root, path) {
  /** @type {any} */
  let at = root;
  for (const part of path.split('.')) {
    if (!isObject(at) || !Object.hasOwn(at, part)) return undefined;
    at = at[part];
  }
  return at;
}

/**
 * Compare values with the record's `validity` ranges.
 *
 * With `values`, each given value is compared with the range for its path;
 * this is how a reader checks a model that changes a parameter (a conveyor
 * run faster than the record's stated range, say). Without `values`, the
 * record's own behaviour is compared with its own ranges.
 *
 * A path with no range is not a problem. The record is not validated here;
 * call validateRecord first.
 *
 * @param {object} record
 * @param {Record<string, unknown>} [values] Parameter path to a number or quantity.
 * @returns {Problem[]}
 */
export function checkValidity(record, values) {
  /** @type {Problem[]} */
  const problems = [];
  const r = /** @type {Record<string, unknown>} */ (record);
  if (!isObject(r) || !isObject(r.validity)) return problems;
  for (const [path, range] of Object.entries(r.validity)) {
    if (!Array.isArray(range) || !isNumber(range[0]) || !isNumber(range[1])) continue;
    if (values && !Object.hasOwn(values, path)) continue;
    const value = values ? values[path] : valueAt(r.behaviour, path);
    const [low, high] = range;
    const outside = extent(value).filter((x) => !isNumber(x) || x < low || x > high);
    if (outside.length > 0) {
      problems.push({
        path: `behaviour.${path}`,
        message: `outside the range the record is valid for: expected ${low} to ${high}, got ${show(outside[0])}`,
      });
    }
  }
  return problems;
}
