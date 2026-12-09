// A small JSON Schema evaluator, for tests only. It covers the keywords the
// OpenEBF schemas use and throws on any other keyword, so a schema that grows
// a new keyword fails the tests until this file learns it. It answers only
// "valid or not"; it is not a general JSON Schema implementation.

const ANNOTATIONS = new Set(['$schema', '$id', '$comment', '$defs', 'title', 'description', 'then', 'else']);

/** @param {unknown} v */
function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

/** @param {any} root @param {string} ref */
function resolve(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`mini-json-schema: only local $ref is supported, got ${ref}`);
  let at = root;
  for (const part of ref.slice(2).split('/')) {
    at = at?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (at === undefined) throw new Error(`mini-json-schema: $ref ${ref} does not resolve`);
  }
  return at;
}

/**
 * @param {any} schema @param {any} value @param {any} [root]
 * @returns {boolean}
 */
export function isValid(schema, value, root = schema) {
  if (schema === true) return true;
  if (schema === false) return false;
  const type = typeOf(value);
  for (const [keyword, arg] of Object.entries(schema)) {
    if (ANNOTATIONS.has(keyword)) continue;
    let ok = true;
    switch (keyword) {
      case '$ref': ok = isValid(resolve(root, arg), value, root); break;
      case 'type': {
        const types = Array.isArray(arg) ? arg : [arg];
        ok = types.some((t) => (t === 'integer' ? Number.isInteger(value) : t === type));
        break;
      }
      case 'const': ok = JSON.stringify(value) === JSON.stringify(arg); break;
      case 'enum': ok = arg.some((/** @type {any} */ x) => JSON.stringify(x) === JSON.stringify(value)); break;
      case 'minimum': ok = type !== 'number' || value >= arg; break;
      case 'maximum': ok = type !== 'number' || value <= arg; break;
      case 'exclusiveMinimum': ok = type !== 'number' || value > arg; break;
      case 'pattern': ok = type !== 'string' || new RegExp(arg, 'u').test(value); break;
      case 'minLength': ok = type !== 'string' || [...value].length >= arg; break;
      case 'maxLength': ok = type !== 'string' || [...value].length <= arg; break;
      case 'minItems': ok = type !== 'array' || value.length >= arg; break;
      case 'maxItems': ok = type !== 'array' || value.length <= arg; break;
      case 'prefixItems': ok = type !== 'array' || arg.every((/** @type {any} */ s, /** @type {number} */ i) => i >= value.length || isValid(s, value[i], root)); break;
      case 'items': {
        const skip = schema.prefixItems?.length ?? 0;
        ok = type !== 'array' || value.slice(skip).every((/** @type {any} */ item) => isValid(arg, item, root));
        break;
      }
      case 'required': ok = type !== 'object' || arg.every((/** @type {string} */ k) => Object.hasOwn(value, k)); break;
      case 'minProperties': ok = type !== 'object' || Object.keys(value).length >= arg; break;
      case 'properties': ok = type !== 'object' || Object.entries(arg).every(([k, s]) => !Object.hasOwn(value, k) || isValid(s, value[k], root)); break;
      case 'additionalProperties': {
        const known = Object.keys(schema.properties ?? {});
        ok = type !== 'object' || Object.keys(value).every((k) => known.includes(k) || isValid(arg, value[k], root));
        break;
      }
      case 'propertyNames': ok = type !== 'object' || Object.keys(value).every((k) => isValid(arg, k, root)); break;
      case 'allOf': ok = arg.every((/** @type {any} */ s) => isValid(s, value, root)); break;
      case 'oneOf': ok = arg.filter((/** @type {any} */ s) => isValid(s, value, root)).length === 1; break;
      case 'not': ok = !isValid(arg, value, root); break;
      case 'if': {
        const branch = isValid(arg, value, root) ? schema.then : schema.else;
        ok = branch === undefined || isValid(branch, value, root);
        break;
      }
      default:
        throw new Error(`mini-json-schema: keyword "${keyword}" is not supported`);
    }
    if (!ok) return false;
  }
  return true;
}
