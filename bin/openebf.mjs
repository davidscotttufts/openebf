#!/usr/bin/env node
// The openebf command-line tool. See `openebf --help`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { classes, digest, failureComponents, LIMITS, parameterPaths, validateBinding, validateRecord } from '../src/index.js';
import { isObject, rangeText } from '../src/validate.js';

const USAGE = `Usage:
  openebf validate <file-or-dir>...   Check records and binding documents. Exit 1 on any problem.
  openebf digest <file>...            Print the SHA-256 digest of each record.
  openebf classes                     Print the class and parameter table.
  openebf --version                   Print the version of this tool.

A directory is searched for .json files. A document with a "binding" field is
checked as a binding; anything else is checked as a record.`;

/** @param {string} path @returns {string[]} */
function jsonFilesIn(path) {
  if (!statSync(path).isDirectory()) return [path];
  /** @type {string[]} */
  const out = [];
  for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const child = joinPath(path, entry.name);
    if (entry.isDirectory()) out.push(...jsonFilesIn(child));
    else if (entry.isFile() && entry.name.endsWith('.json')) out.push(child);
  }
  return out;
}

/** Read and parse a file, refusing one that is too large. @param {string} file */
function readJson(file) {
  const size = statSync(file).size;
  if (size > LIMITS.fileBytes) throw new Error(`file is ${size} bytes; the limit is ${LIMITS.fileBytes}`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** @param {string[]} targets @returns {number} exit code */
function validate(targets) {
  if (targets.length === 0) return usageError('validate needs at least one file or directory');
  let problems = 0;
  let files = 0;
  /** @type {Map<string, string>} */
  const seen = new Map();
  const report = (/** @type {string} */ file, /** @type {string} */ path, /** @type {string} */ message) => {
    problems += 1;
    console.log(`${file}: ${path || '(document)'}: ${message}`);
  };
  for (const target of targets) {
    /** @type {string[]} */
    let found;
    try {
      found = jsonFilesIn(target);
    } catch (error) {
      report(target, '', `cannot read: ${/** @type {Error} */ (error).message}`);
      continue;
    }
    if (found.length === 0) report(target, '', 'no .json files found');
    for (const file of found) {
      files += 1;
      let doc;
      try {
        doc = readJson(file);
      } catch (error) {
        report(file, '', `cannot read as JSON: ${/** @type {Error} */ (error).message}`);
        continue;
      }
      const isBinding = isObject(doc) && Object.hasOwn(doc, 'binding');
      for (const p of isBinding ? validateBinding(doc) : validateRecord(doc)) report(file, p.path, p.message);
      if (!isBinding && isObject(doc) && typeof doc.id === 'string' && typeof doc.version === 'string') {
        const key = `${doc.id}@${doc.version}`;
        const first = seen.get(key);
        if (first !== undefined && first !== file) report(file, 'id', `"${doc.id}" version ${doc.version} is also in ${first}`);
        else seen.set(key, file);
      }
    }
  }
  if (problems > 0) {
    console.error(`${problems} problem${problems === 1 ? '' : 's'} in ${files} file${files === 1 ? '' : 's'}`);
    return 1;
  }
  console.log(`${files} file${files === 1 ? '' : 's'} valid`);
  return 0;
}

/** @param {string[]} files @returns {number} exit code */
function digests(files) {
  if (files.length === 0) return usageError('digest needs at least one file');
  let failed = false;
  for (const file of files) {
    try {
      console.log(`${digest(readJson(file))}  ${file}`);
    } catch (error) {
      failed = true;
      console.error(`${file}: ${/** @type {Error} */ (error).message}`);
    }
  }
  return failed ? 1 : 0;
}

function printClasses() {
  /** @type {string[][]} */
  const rows = [['CLASS', 'PARAMETER', 'TYPE', 'UNIT', 'ALLOWED']];
  for (const name of Object.keys(classes)) {
    for (const { path, parameter } of parameterPaths(name)) {
      const allowed = parameter.type === 'enum' ? (parameter.values ?? []).join(' | ')
        : parameter.type === 'quantity' ? 'at least 0, or a distribution'
        : rangeText(parameter);
      rows.push([name, path, parameter.type, parameter.unit ?? '-', allowed || '-']);
    }
    const components = failureComponents[name];
    if (components) rows.push([name, '(failure components)', '-', '-', components.map((c) => `${c}/<index>`).join(' | ')]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
  for (const row of rows) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd());
  return 0;
}

/** @param {string} message */
function usageError(message) {
  console.error(`openebf: ${message}\n\n${USAGE}`);
  return 2;
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'validate': return validate(rest);
    case 'digest': return digests(rest);
    case 'classes': return printClasses();
    case '--version':
    case '-v': {
      const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
      console.log(pkg.version);
      return 0;
    }
    case '--help':
    case '-h':
      console.log(USAGE);
      return 0;
    case undefined:
      return usageError('no command given');
    default:
      return usageError(`unknown command "${command}"`);
  }
}

process.exitCode = main();
