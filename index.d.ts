// Type definitions for the OpenEBF reference library (format 0.1).

/** One problem found by a validator. `path` is empty for the document itself. */
export interface Problem {
  /** Where the problem is, for example `behaviour.shuttle.speed` or `failures[0].mtbf.mean`. */
  path: string;
  /** What was expected and what was found. */
  message: string;
}

export type ParameterType = 'quantity' | 'number' | 'integer' | 'boolean' | 'enum' | 'object';

/** A behaviour parameter as defined in spec/classes.json. */
export interface Parameter {
  type: ParameterType;
  description: string;
  /** The fixed unit of a quantity or number. */
  unit?: string;
  min?: number;
  max?: number;
  /** When true, `min` itself is not allowed. */
  exclusiveMin?: boolean;
  /** The allowed values of an enum. */
  values?: readonly string[];
  /** The members of a group (type "object"). */
  parameters?: Readonly<Record<string, Parameter>>;
}

export interface EquipmentClass {
  title: string;
  description: string;
  parameters: Readonly<Record<string, Parameter>>;
}

/** The vocabulary document, spec/classes.json. */
export interface Vocabulary {
  openebf: string;
  description: string;
  parameterTypes: Readonly<Record<ParameterType, string>>;
  classes: Readonly<Record<string, EquipmentClass>>;
  failureComponents: {
    description: string;
    byClass: Readonly<Record<string, readonly string[]>>;
  };
}

export type Distribution =
  | { distribution: 'constant'; value: number }
  | { distribution: 'exponential'; mean: number }
  | { distribution: 'uniform'; min: number; max: number }
  | { distribution: 'normal'; mean: number; sd: number }
  | { distribution: 'lognormal'; mean: number; sd: number }
  | { distribution: 'triangular'; min: number; mode: number; max: number }
  | { distribution: 'empirical'; values: [value: number, weight: number][] };

/** A non-negative number, or a distribution, in the unit of its parameter. */
export type Quantity = number | Distribution;

export type BehaviourValue = Quantity | boolean | string | { [name: string]: BehaviourValue };

export interface Failure {
  /** The part that fails, such as `lift/0`. Absent: the whole unit. */
  component?: string;
  /** Running time between failures, in seconds. */
  mtbf: Quantity;
  /** Time to repair, in seconds. */
  mttr: Quantity;
}

export interface Basis {
  source: string;
  confidence: 'measured' | 'datasheet' | 'estimate';
  /** YYYY-MM-DD. */
  date?: string;
  url?: string;
}

/** An OpenEBF 0.1 record. */
export interface EquipmentRecord {
  $schema?: string;
  openebf: '0.1';
  id: string;
  version: string;
  name: string;
  manufacturer?: string;
  model?: string;
  class: string;
  behaviour: { [name: string]: BehaviourValue };
  failures?: Failure[];
  basis: Basis;
  validity?: { [parameterPath: string]: [low: number, high: number] };
  extensions?: { [reverseDnsKey: string]: unknown };
  notes?: string;
}

export interface BoundClass {
  nodeType: string;
  fields: { [parameterPath: string]: string };
  values?: { [parameterPath: string]: { [value: string]: string | number | boolean } };
  notRepresented?: { [parameterPath: string]: string };
}

/** An OpenEBF 0.1 simulator binding document. */
export interface Binding {
  $schema?: string;
  openebf: '0.1';
  binding: string;
  target: { name: string; versions?: string; url?: string };
  description?: string;
  distributions?: { [distribution: string]: string };
  classes: { [className: string]: BoundClass };
  unboundClasses?: { [className: string]: string };
  failures?: { target: string; mtbf: string; mttr: string };
}

/** The format version this library reads: "0.1". */
export const FORMAT_VERSION: string;

/** The whole vocabulary document, frozen. */
export const vocabulary: Vocabulary;

/** The equipment classes, keyed by class name. Same object as `vocabulary.classes`. */
export const classes: Readonly<Record<string, EquipmentClass>>;

/** Failure component names per class. A class that is not listed has none. */
export const failureComponents: Readonly<Record<string, readonly string[]>>;

/** The distributions a quantity may use, with the fields each one takes. */
export const DISTRIBUTIONS: Readonly<Record<Distribution['distribution'], readonly string[]>>;

/** Size limits a record must keep to. */
export const LIMITS: Readonly<{
  shortString: number;
  longString: number;
  url: number;
  failures: number;
  empiricalValues: number;
  fileBytes: number;
}>;

/**
 * List the parameters of a class as dotted paths, in vocabulary order.
 * Returns an empty list when the class is unknown.
 */
export function parameterPaths(
  className: string,
  options?: { numericOnly?: boolean; groups?: boolean },
): { path: string; parameter: Parameter }[];

/** Check a parsed record. Returns one entry per problem; empty when valid. */
export function validateRecord(record: unknown): Problem[];

/** Check a parsed binding document. Returns one entry per problem; empty when valid. */
export function validateBinding(binding: unknown): Problem[];

/**
 * Compare values with the record's `validity` ranges. With `values` (parameter
 * path to number or quantity), those values are checked; without, the record's
 * own behaviour is checked. Does not validate the record.
 */
export function checkValidity(record: object, values?: Record<string, unknown>): Problem[];

/**
 * Canonical JSON: keys sorted at every depth, no whitespace, numbers and
 * strings as JSON.stringify writes them. Throws on a value that is not JSON.
 */
export function canonicalJson(value: unknown): string;

/** SHA-256 (lower-case hex) of the record's canonical JSON, top-level `$schema` left out. */
export function digest(record: object): string;
