// Validation of simulator binding documents (SPEC.md section 14).

import { classes, FORMAT_VERSION, parameterPaths } from './vocabulary.js';
import { DISTRIBUTIONS, isHttpUrl, isObject, join, list, show } from './validate.js';

/** @typedef {import('../index.d.ts').Problem} Problem */

const TOP_LEVEL = ['$schema', 'openebf', 'binding', 'target', 'description', 'distributions', 'classes', 'unboundClasses', 'failures'];
const CLASS_KEYS = ['nodeType', 'fields', 'values', 'notRepresented'];
export const BINDING_NAME_PATTERN = '^[a-z][a-z0-9-]*$';

/**
 * Check a binding document against OpenEBF 0.1.
 *
 * Beyond the shape, this checks the document against the vocabulary: every
 * class is bound or listed under `unboundClasses`, every parameter path
 * exists, and every parameter of a bound class is either mapped in `fields`
 * or explained in `notRepresented`.
 *
 * @param {unknown} binding A parsed JSON value.
 * @returns {Problem[]} One entry per problem; empty when the binding is valid.
 */
export function validateBinding(binding) {
  /** @type {Problem[]} */
  const problems = [];
  const add = (/** @type {string} */ path, /** @type {string} */ message) => problems.push({ path, message });
  const text = (/** @type {unknown} */ v, /** @type {string} */ path) => {
    if (typeof v !== 'string' || v.length === 0) add(path, `expected a non-empty string, got ${show(v)}`);
  };

  if (!isObject(binding)) {
    add('', `expected a JSON object, got ${show(binding)}`);
    return problems;
  }
  for (const key of Object.keys(binding)) {
    if (!TOP_LEVEL.includes(key)) add(join('', key), `unknown field; expected one of ${list(TOP_LEVEL)}`);
  }
  for (const key of ['openebf', 'binding', 'target', 'classes']) {
    if (!Object.hasOwn(binding, key)) add(key, 'required field is missing');
  }
  const has = (/** @type {string} */ key) => Object.hasOwn(binding, key);

  if (has('$schema') && typeof binding.$schema !== 'string') add('$schema', `expected a string, got ${show(binding.$schema)}`);
  if (has('openebf') && binding.openebf !== FORMAT_VERSION) {
    add('openebf', `expected the format version "${FORMAT_VERSION}", got ${show(binding.openebf)}`);
  }
  if (has('binding') && (typeof binding.binding !== 'string' || !new RegExp(BINDING_NAME_PATTERN).test(binding.binding))) {
    add('binding', `expected a lower-case name such as "openflow3d", got ${show(binding.binding)}`);
  }
  if (has('description')) text(binding.description, 'description');

  if (has('target')) {
    const target = binding.target;
    if (!isObject(target)) {
      add('target', `expected an object with "name", got ${show(target)}`);
    } else {
      for (const key of Object.keys(target)) {
        if (!['name', 'versions', 'url'].includes(key)) add(join('target', key), `unknown field; expected one of ${list(['name', 'versions', 'url'])}`);
      }
      if (!Object.hasOwn(target, 'name')) add('target.name', 'required field is missing');
      else text(target.name, 'target.name');
      if (Object.hasOwn(target, 'versions')) text(target.versions, 'target.versions');
      if (Object.hasOwn(target, 'url') && (typeof target.url !== 'string' || !isHttpUrl(target.url))) {
        add('target.url', `expected an http or https URL, got ${show(target.url)}`);
      }
    }
  }

  if (has('distributions')) {
    const d = binding.distributions;
    const names = Object.keys(DISTRIBUTIONS);
    if (!isObject(d)) {
      add('distributions', `expected an object keyed by distribution name, got ${show(d)}`);
    } else {
      for (const [name, form] of Object.entries(d)) {
        if (!names.includes(name)) add(join('distributions', name), `unknown distribution; expected one of ${list(names)}`);
        else text(form, join('distributions', name));
      }
    }
  }

  if (has('failures')) {
    const f = binding.failures;
    const keys = ['target', 'mtbf', 'mttr'];
    if (!isObject(f)) {
      add('failures', `expected an object with ${list(keys)}, got ${show(f)}`);
    } else {
      for (const key of Object.keys(f)) if (!keys.includes(key)) add(join('failures', key), `unknown field; expected one of ${list(keys)}`);
      for (const key of keys) {
        if (!Object.hasOwn(f, key)) add(join('failures', key), 'required field is missing');
        else text(f[key], join('failures', key));
      }
    }
  }

  /** @type {string[]} */
  let unbound = [];
  if (has('unboundClasses')) {
    const u = binding.unboundClasses;
    if (!isObject(u)) {
      add('unboundClasses', `expected an object of class name to reason, got ${show(u)}`);
    } else {
      unbound = Object.keys(u);
      for (const [name, reason] of Object.entries(u)) {
        const path = join('unboundClasses', name);
        if (!Object.hasOwn(classes, name)) add(path, `unknown class; expected one of ${list(Object.keys(classes))}`);
        else text(reason, path);
      }
    }
  }

  if (has('classes')) {
    const bound = binding.classes;
    if (!isObject(bound)) {
      add('classes', `expected an object keyed by class name, got ${show(bound)}`);
      return problems;
    }
    for (const name of Object.keys(classes)) {
      const isBound = Object.hasOwn(bound, name);
      const isUnbound = unbound.includes(name);
      if (!isBound && !isUnbound) add(join('classes', name), 'class is neither bound here nor listed under "unboundClasses"');
      if (isBound && isUnbound) add(join('unboundClasses', name), 'class is also bound under "classes"; list it in one place only');
    }
    for (const [name, entry] of Object.entries(bound)) {
      const path = join('classes', name);
      if (!Object.hasOwn(classes, name)) {
        add(path, `unknown class; expected one of ${list(Object.keys(classes))}`);
        continue;
      }
      if (!isObject(entry)) {
        add(path, `expected an object with "nodeType" and "fields", got ${show(entry)}`);
        continue;
      }
      for (const key of Object.keys(entry)) if (!CLASS_KEYS.includes(key)) add(join(path, key), `unknown field; expected one of ${list(CLASS_KEYS)}`);
      if (!Object.hasOwn(entry, 'nodeType')) add(join(path, 'nodeType'), 'required field is missing');
      else text(entry.nodeType, join(path, 'nodeType'));

      const leaves = parameterPaths(name);
      const leafNames = leaves.map((p) => p.path);
      const fields = isObject(entry.fields) ? entry.fields : {};
      const notRepresented = isObject(entry.notRepresented) ? entry.notRepresented : {};
      if (!isObject(entry.fields)) {
        add(join(path, 'fields'), `${Object.hasOwn(entry, 'fields') ? '' : 'required: '}expected an object of parameter path to simulator field, got ${show(entry.fields)}`);
      }
      if (Object.hasOwn(entry, 'notRepresented') && !isObject(entry.notRepresented)) {
        add(join(path, 'notRepresented'), `expected an object of parameter path to explanation, got ${show(entry.notRepresented)}`);
      }
      for (const [group, map] of /** @type {const} */ ([['fields', fields], ['notRepresented', notRepresented]])) {
        for (const [param, value] of Object.entries(map)) {
          const at = join(join(path, group), param);
          if (!leafNames.includes(param)) add(at, `not a parameter of class "${name}"; expected one of ${list(leafNames)}`);
          else text(value, at);
        }
      }
      for (const leaf of leafNames) {
        const inFields = Object.hasOwn(fields, leaf);
        const inNot = Object.hasOwn(notRepresented, leaf);
        if (!inFields && !inNot) {
          add(join(join(path, 'fields'), leaf), 'parameter is neither mapped in "fields" nor explained in "notRepresented"');
        }
        if (inFields && inNot) add(join(join(path, 'notRepresented'), leaf), 'parameter is also mapped in "fields"; list it in one place only');
      }

      if (Object.hasOwn(entry, 'values')) {
        if (!isObject(entry.values)) {
          add(join(path, 'values'), `expected an object of enum parameter path to value map, got ${show(entry.values)}`);
          continue;
        }
        for (const [param, map] of Object.entries(entry.values)) {
          const at = join(join(path, 'values'), param);
          const leaf = leaves.find((p) => p.path === param);
          if (!leaf || leaf.parameter.type !== 'enum') {
            const enums = leaves.filter((p) => p.parameter.type === 'enum').map((p) => p.path);
            add(at, `not an enum parameter of class "${name}"; expected one of ${list(enums)}`);
            continue;
          }
          if (!Object.hasOwn(fields, param)) add(at, 'value map for a parameter that is not mapped in "fields"');
          if (!isObject(map)) {
            add(at, `expected an object of OpenEBF value to simulator value, got ${show(map)}`);
            continue;
          }
          const allowed = leaf.parameter.values ?? [];
          for (const [from, to] of Object.entries(map)) {
            if (!allowed.includes(from)) add(join(at, from), `not a value of "${param}"; expected one of ${list(allowed)}`);
            else if (!['string', 'number', 'boolean'].includes(typeof to) || to === '') add(join(at, from), `expected a string, number or boolean, got ${show(to)}`);
          }
          for (const value of allowed) {
            if (!Object.hasOwn(map, value)) add(join(at, value), 'value is missing from the map; a value map must cover every value of the parameter');
          }
        }
      }
    }
  }
  return problems;
}
