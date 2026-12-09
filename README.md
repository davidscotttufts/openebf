# OpenEBF

**The Open Equipment Behaviour Format.** A simulator-neutral way to write down how material-handling equipment behaves, so that an equipment maker can publish one record and any simulator can read it.

"OpenEBF" is a working name.

Status: **0.1, a draft.** See [what this is not yet](#what-this-is-not-yet) before you rely on it.

## The problem

To simulate a warehouse or a production line you need to know how the equipment behaves: how fast a conveyor runs, how long a pick takes, what a sorter does with a load whose chute is full, how often a lift fails.

Today that knowledge lives in each simulation vendor's own equipment catalogue, in that vendor's own format. A maker who wants its equipment modelled correctly must supply the figures again for every tool. A planner who changes tools loses the catalogue.

Open formats exist for the neighbouring ground:

- OpenUSD and glTF describe what equipment looks like.
- VDA 5050 describes how vehicles and a fleet controller talk.
- The Asset Administration Shell describes an asset's identity and documents.

None of them describes discrete-event behaviour.

One standard does address equipment behaviour for simulation: **ISO 16400**, *Equipment behaviour catalogues for virtual production systems* (Parts 1 to 5, 2020 to 2026). It defines a general pattern for a behaviour catalogue: properties, states and transitions, and formulas or models for the values in each state. It is written for production equipment such as machine tools and assembly lines, it is paid to read, it has no published schema, and as far as we could find it has no open implementation. From its freely available parts, it does not give a vocabulary for material-handling equipment, nor probability distributions, failure rates, routing rules or where each figure comes from.

OpenEBF is meant to complement ISO 16400, not to compete with it: a free, concrete JSON format for one family of equipment, material handling, with the figures a flow simulation needs. Where the two overlap, an OpenEBF record should be mappable onto an ISO 16400 catalogue item. [docs/iso-16400.md](docs/iso-16400.md) sets out how, and what is not yet known.

## A record in 60 seconds

A record is one JSON file.

```json
{
  "openebf": "0.1",
  "id": "com.example.conveyor.rc-500",
  "version": "1.0.0",
  "name": "RC-500 accumulating roller conveyor",
  "manufacturer": "Example Conveyors",
  "model": "RC-500",
  "class": "conveyor",
  "behaviour": {
    "speed": 0.5,
    "accumulation": "accumulating",
    "minGap": 0.05,
    "routing": { "whenBlocked": "wait", "mergeRule": "first-come" }
  },
  "failures": [
    {
      "mtbf": { "distribution": "exponential", "mean": 720000 },
      "mttr": { "distribution": "uniform", "min": 300, "max": 1200 }
    }
  ],
  "basis": {
    "source": "Example only. No such product exists.",
    "confidence": "estimate",
    "date": "2026-12-09"
  },
  "validity": { "speed": [0.1, 1.5] }
}
```

Reading it from the top:

- `class` picks one of ten equipment classes. The class fixes which parameters `behaviour` may hold.
- Units are never written. Each parameter has one fixed SI unit: `speed` is in metres per second, `minGap` in metres, times in seconds.
- A time may be a plain number or a distribution, as in `failures`.
- `basis` is required. Every record must say where its figures come from and whether they are `measured`, from a `datasheet`, or an `estimate`.
- `validity` says over what range the record holds.

The full rules are in [SPEC.md](SPEC.md). The classes and parameters are in [spec/classes.json](spec/classes.json); `openebf classes` prints them as a table.

## What is in this repository

| Path | What |
| --- | --- |
| [SPEC.md](SPEC.md) | The specification. |
| [spec/classes.json](spec/classes.json) | The vocabulary: classes, parameters, types, units. The source for everything generated. |
| [schema/](schema/) | JSON Schema (2020-12) for records and for binding documents. |
| [src/](src/), [index.d.ts](index.d.ts) | The reference library: validator, canonical JSON, digest. Plain JavaScript, no dependencies. |
| [bin/openebf.mjs](bin/openebf.mjs) | The command-line tool. |
| [records/generic/](records/generic/) | Twelve generic records. Planning estimates, not vendor data. |
| [bindings/openflow3d.json](bindings/openflow3d.json) | The first simulator binding. |

## Validate a record

You need Node.js 20 or later. There is nothing to install.

```sh
node bin/openebf.mjs validate records/          # check every record in a directory
node bin/openebf.mjs validate my-record.json    # check one file
node bin/openebf.mjs digest my-record.json      # print its SHA-256 digest
node bin/openebf.mjs classes                    # print the class and parameter table
```

`validate` prints one line for each problem, as `file: path: message`, and exits with status 1 if there is any:

```
my-record.json: behaviour.speed: expected a number greater than 0 (m/s), got 0
my-record.json: basis.confidence: expected one of "measured", "datasheet", "estimate", got "high"
```

From JavaScript:

```js
import { validateRecord, digest } from 'openebf';

const problems = validateRecord(record);   // [{ path, message }], empty when valid
const id = digest(record);                 // 64 hex characters
```

The package is not published to npm. Use it from a checkout.

If you would rather use a JSON Schema validator, point it at `schema/openebf-record-0.1.schema.json`. The schema checks the shape. A few rules that compare two values, such as `min` ≤ `max`, are checked only by the reference validator; SPEC.md section 15 lists them.

## How a simulator adopts it

1. **Write a binding.** A binding is a JSON document that maps each class and parameter to the simulator's own model fields. It must account for every class and every parameter: each is either mapped, or listed as not represented with a plain statement of what the simulator does instead. Start from [bindings/openflow3d.json](bindings/openflow3d.json), and check yours with `openebf validate`.
2. **Write an importer.** It validates the record, applies every parameter the binding maps, and reports every parameter it does not apply. It must never drop one silently. SPEC.md section 14 has the rules.
3. **State a conformance level.** SPEC.md section 15 defines two reader levels. A claim is your own statement; nobody certifies it.

A simulator does not need to use the reference library. The specification, the vocabulary file and the schema are enough.

## How an equipment maker uses it

Write one record per kind of equipment, with an `id` that starts with a name you control. Fill in `basis` honestly. Publish the file and its digest wherever you publish data sheets. [CONTRIBUTING.md](CONTRIBUTING.md) says what to do when the vocabulary lacks a parameter you need.

## What this is not yet

- **No vendor has published a record.** The only records are the twelve generic ones here, and every figure in them is a planning estimate.
- **There is one simulator binding**, for openflow3d, written by the author of this specification. The format has not yet been tested against a second simulator, and that is the real test of whether it is neutral.
- **There is no governance body.** This is one person's project. It is not a standard, and no standards organisation has reviewed or endorsed it. See [GOVERNANCE.md](GOVERNANCE.md).
- **It is a draft.** Version 0.2 may break records written for 0.1.
- **The vocabulary is small.** Ten classes, with only the parameters a flow simulation commonly needs. Cranes, sequencers, automatic truck loading and much else are absent.
- **Records are not signed.** The digest shows a record has not changed. It does not show who wrote it.
- **It has no permanent home.** It lives in this repository for now, but no schema has a canonical URL (`$id`) yet.
- **The mapping to ISO 16400 is unchecked.** It is based on the parts of the standard that are free to read. Nobody involved in ISO 16400 has reviewed it.

## Development

```sh
npm test               # run the tests (node --test)
npm run build          # regenerate the schema and the tables in SPEC.md from spec/classes.json
npm run check          # check nothing generated is stale, run the tests, validate records and bindings
```

There are no dependencies to install, for running or for development.

## Licence

Apache-2.0. See [LICENSE](LICENSE). Copyright 2026 David Tufts.
