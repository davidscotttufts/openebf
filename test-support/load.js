// Shared helpers for the tests.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = new URL('../', import.meta.url);

/** @param {string} relative Path from the repository root. */
export function readText(relative) {
  return readFileSync(new URL(relative, ROOT), 'utf8');
}

/** @param {string} relative Path from the repository root. */
export function readJson(relative) {
  return JSON.parse(readText(relative));
}

/** @param {string} relative */
export function pathOf(relative) {
  return fileURLToPath(new URL(relative, ROOT));
}

/** The generic records as [file name, record] pairs. */
export function genericRecords() {
  return readdirSync(new URL('records/generic/', ROOT))
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => /** @type {[string, any]} */ ([name, readJson(`records/generic/${name}`)]));
}

/** A small valid record of the given class, for tests to alter. */
export function baseRecord() {
  return {
    openebf: '0.1',
    id: 'test.conveyor.base',
    version: '1.0.0',
    name: 'Test conveyor',
    class: 'conveyor',
    behaviour: { speed: 0.5, accumulation: 'accumulating', routing: { whenBlocked: 'wait' } },
    failures: [{ mtbf: { distribution: 'exponential', mean: 720000 }, mttr: 600 }],
    basis: { source: 'Made up for a test.', confidence: 'estimate', date: '2026-12-09' },
    validity: { speed: [0.1, 1.5] },
  };
}

/** A small valid shuttle-aisle record, for tests that need components and groups. */
export function aisleRecord() {
  return {
    openebf: '0.1',
    id: 'test.shuttle.base',
    version: '1.0.0',
    name: 'Test aisle',
    class: 'shuttle-aisle',
    behaviour: { shuttle: { speed: 4, acceleration: 2 }, lifts: 2 },
    failures: [{ component: 'lift/0', mtbf: 360000, mttr: 900 }],
    basis: { source: 'Made up for a test.', confidence: 'estimate' },
  };
}
