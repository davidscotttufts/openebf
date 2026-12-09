# OpenEBF: the Open Equipment Behaviour Format

Specification, version 0.1 (draft)

## 1. Introduction

OpenEBF is a file format for saying how a piece of material-handling equipment behaves: how fast it moves, how long its cycles take, how much it holds, what it does when its way is blocked, and how often it fails. An equipment maker writes one record. Any simulator with a binding can read it.

This document is the specification. It is a draft. Section 16 says what that means for compatibility.

Three other files in this repository are part of the specification:

- `spec/classes.json` is the vocabulary: the equipment classes and the parameters of each. The tables in sections 6 and 7 are generated from it. If a table and the file ever disagree, the file is right.
- `schema/openebf-record-0.1.schema.json` is a JSON Schema for records, generated from the vocabulary.
- `schema/openebf-binding-0.1.schema.json` is a JSON Schema for binding documents.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as described in RFC 2119 and RFC 8174 when, and only when, they appear in capitals.

## 2. Scope and non-goals

OpenEBF describes the behaviour of equipment at the level a discrete-event simulation needs: times, speeds, capacities, simple decision rules and failures. It describes flow logic, not physics.

It covers one thing: a record of how one kind of equipment behaves, in a form no single simulator owns.

OpenEBF is not:

- **Geometry.** A record has no shape, size, mesh or position. OpenUSD and glTF carry those.
- **Control code.** A record has no program, script, expression or state machine. It holds values, not logic.
- **A simulator.** A record does nothing by itself. A simulator reads it and gives it meaning through a binding.
- **A layout or a model.** How many conveyors there are, how they connect, and which load goes where belong to the model.
- **Physics.** There is no friction, mass, motor torque or collision. A speed is the speed a planner would use, not the output of a drive model.
- **A fleet interface.** Messages to and from vehicles at run time are the business of VDA 5050 and similar interfaces.
- **A product catalogue.** Price, dimensions, certificates and part numbers belong in the Asset Administration Shell or a data sheet.

## 3. Terminology

**Record.** One JSON document that describes the behaviour of one kind of equipment.

**Class.** A kind of equipment with a fixed set of parameters, such as `conveyor` or `vehicle`. Section 7 lists the classes.

**Parameter.** One named value of a class, such as `speed`. A parameter inside a group is named by a dotted **parameter path**, such as `shuttle.speed`.

**Quantity.** A non-negative amount that is either one number or a probability distribution. Section 5.

**Vocabulary.** The classes and their parameters, held in `spec/classes.json`.

**Writer.** A person or program that produces a record.

**Reader.** A program that takes a record and uses it, usually a simulator or an importer for one.

**Binding.** A document that says how the classes and parameters map to one simulator's own model. Section 14.

**Model.** The simulator's description of a particular plant. A record describes a kind of equipment; a model uses it in one or more places.

**Unit load, load.** The thing being moved: a tote, a case, a pallet.

## 4. The record

A record is a JSON object (RFC 8259), encoded in UTF-8. It MUST NOT contain two members with the same name in one object. The conventional file extension is `.json`.

```json
{
  "openebf": "0.1",
  "id": "generic.conveyor.roller-accumulating",
  "version": "0.1.0",
  "name": "Accumulating roller conveyor",
  "class": "conveyor",
  "behaviour": {
    "speed": 0.5,
    "accumulation": "accumulating",
    "minGap": 0.05
  },
  "basis": {
    "source": "Generic planning figure for early sizing.",
    "confidence": "estimate"
  }
}
```

The members are:

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `openebf` | yes | string | The version of this format. For this specification, `"0.1"`. |
| `id` | yes | string | The identity of the record. Section 13. |
| `version` | yes | string | The version of the record, as a semantic version. Section 13. |
| `name` | yes | string | A name for people to read. |
| `manufacturer` | no | string | Who makes the equipment. |
| `model` | no | string | The maker's model name or number. |
| `class` | yes | string | The equipment class. One of the classes in section 7. |
| `behaviour` | yes | object | Parameters of that class. At least one. Section 7. |
| `failures` | no | array | Failure entries. Section 9. |
| `basis` | yes | object | Where the figures come from. Section 10. |
| `validity` | no | object | The ranges the record holds for. Section 11. |
| `extensions` | no | object | Vendor data that a reader may ignore. Section 12. |
| `notes` | no | string | Free text for people. |
| `$schema` | no | string | A pointer to a JSON Schema, for editors. It carries no meaning and is left out of the digest. |

A record MUST NOT have any other top-level member. Data that does not fit goes under `extensions`.

Within `behaviour`:

- Every member MUST be a parameter of the record's class, with a value of the parameter's type and inside its allowed range.
- A record need not state every parameter of its class. A parameter that is absent means the record says nothing about it. It does not mean zero or a default.
- A group, such as `routing` on a conveyor, is an object holding the group's parameters. A group that is present MUST hold at least one.

The parameter types are:

| Type | Value |
| --- | --- |
| quantity | A non-negative number, or a distribution object. Section 5. |
| number | A finite number, within the parameter's range. |
| integer | A whole number, within the parameter's range. |
| boolean | `true` or `false`. |
| enum | One of the parameter's listed strings. |
| group | An object of parameters. The vocabulary file calls this type `object`. |

String members MUST NOT be empty. Section 18 gives the size limits.

## 5. Quantities and distributions

A quantity is one of:

- a non-negative number, which means exactly that value every time; or
- a distribution object, which means a value drawn from that distribution each time the quantity is used.

A distribution object has a `distribution` member that names it, and the members in this table. It MUST NOT have any others.

| `distribution` | Members | Rules | Meaning |
| --- | --- | --- | --- |
| `constant` | `value` | `value` at least 0 | Always `value`. The same as the plain number. |
| `exponential` | `mean` | `mean` greater than 0 | Exponential with the given mean. |
| `uniform` | `min`, `max` | 0 ≤ `min` ≤ `max` | Any value from `min` to `max`, equally likely. |
| `normal` | `mean`, `sd` | both at least 0 | Normal with the given mean and standard deviation. |
| `lognormal` | `mean`, `sd` | `mean` greater than 0, `sd` at least 0 | Lognormal. `mean` and `sd` are those of the value itself, not of its logarithm. |
| `triangular` | `min`, `mode`, `max` | 0 ≤ `min` ≤ `mode` ≤ `max` | Triangular with the given lowest, most likely and highest values. |
| `empirical` | `values` | 1 to 1024 pairs `[value, weight]`; `value` at least 0, `weight` greater than 0 | One of the listed values, each chosen with probability `weight` divided by the sum of the weights. There is no interpolation between values. |

Every number in a distribution is in the unit of the parameter.

For `lognormal`, a reader that needs the parameters of the underlying normal distribution computes them as σ² = ln(1 + `sd`² / `mean`²) and μ = ln(`mean`) − σ² / 2.

A `normal` distribution can produce a negative sample, and a quantity is never negative. A reader MUST NOT use a negative sample. It draws again or uses zero, and its binding SHOULD say which.

Each use of a quantity is an independent draw. How a reader generates random numbers, and how it seeds them, is outside this specification.

Only a parameter of type quantity takes a distribution. A parameter of type number takes one number.

## 6. Units

A record never states a unit. Every parameter has one fixed unit, given by the vocabulary. The units are SI units, with the hour used in one rate. A writer converts to these units before writing; a reader converts from them if its simulator uses others.

<!-- BEGIN GENERATED units: from spec/classes.json by scripts/build-spec.mjs. Do not edit. -->

| Unit | Meaning | Used by |
| --- | --- | --- |
| `s` | second | `station`: `cycleTime`; `goods-to-person-station`: `pickTime`; `shuttle-aisle`: `shuttle.handlingTime`; `shuttle-aisle`: `lift.handlingTime`; `vehicle`: `handlingTime`; `palletizer`: `cycleTime`; `depalletizer`: `cycleTime`; `dock-door`: `handlingTime`; `dock-door`: `manoeuvreTime`; `dock-door`: `maxDwell`; `crew`: `breaks.after`; `crew`: `breaks.length`; every failure entry: `mtbf`, `mttr` |
| `m` | metre | `conveyor`: `minGap`; `conveyor`: `width`; `loop-sorter`: `carrierPitch` |
| `m/s` | metre per second | `conveyor`: `speed`; `shuttle-aisle`: `shuttle.speed`; `shuttle-aisle`: `lift.speed`; `vehicle`: `speed`; `loop-sorter`: `speed`; `crew`: `walkSpeed` |
| `m/s2` | metre per second squared | `shuttle-aisle`: `shuttle.acceleration`; `shuttle-aisle`: `lift.acceleration` |
| `1/h` | per hour | `crew`: `fatiguePerHour` |

<!-- END GENERATED units -->

`m/s2` is written without a caret or superscript so that it is plain ASCII. A parameter with no unit is a count, a choice or a flag.

## 7. Equipment classes

There are ten classes. Each subsection gives the parameters a record of that class may carry in `behaviour`, and the failure components it may name (section 9). A parameter path with a dot names a parameter inside a group.

In the "Allowed" column, "at least 0, or a distribution" marks a quantity.

<!-- BEGIN GENERATED classes: from spec/classes.json by scripts/build-spec.mjs. Do not edit. -->

### 7.1 Conveyor (`conveyor`)

A powered conveyor section that moves unit loads along a fixed path: roller, belt or chain.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `speed` | number | `m/s` | greater than 0 | Conveying speed. |
| `accumulation` | enum |  | `accumulating`, `non-accumulating` | Whether loads queue behind a stopped load (accumulating) or the whole section stops (non-accumulating). |
| `minGap` | number | `m` | at least 0 | Smallest clear gap kept between queued loads. |
| `width` | number | `m` | greater than 0 | Usable conveying width. |
| `routing` | group |  |  | What the section does at its downstream end. |
| `routing.whenBlocked` | enum |  | `wait`, `recirculate` | A load whose exit is full waits, or takes the next exit and comes round again. |
| `routing.mergeRule` | enum |  | `first-come`, `alternate`, `priority` | Which infeed goes first where sections merge into this one. |

Failure components: none. A failure entry applies to the whole unit.

### 7.2 Process station (`station`)

A place where each load is worked on for a cycle time and then released: packing, labelling, inspection, a machine.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `cycleTime` | quantity | `s` | at least 0, or a distribution | Time to process one load. |
| `places` | integer |  | at least 1 | Loads worked on at the same time. |
| `operation` | enum |  | `manual`, `automatic` | Worked by a person or by a machine. |

Failure components: none. A failure entry applies to the whole unit.

### 7.3 Goods-to-person pick station (`goods-to-person-station`)

A station where source loads are presented and units are picked from them into order loads.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `pickTime` | quantity | `s` | at least 0, or a distribution | Time to pick one unit. |
| `orderPositions` | integer |  | at least 1 | Order loads open at the same time. |
| `sourcePositions` | integer |  | at least 1 | Source loads presented at the same time. |
| `operation` | enum |  | `manual`, `robotic` | Picked by a person or by a robot. |

Failure components: none. A failure entry applies to the whole unit.

### 7.4 Shuttle storage aisle (`shuttle-aisle`)

An automated storage aisle with one shuttle per level and lifts at the front.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `shuttle` | group |  |  | The level shuttle. |
| `shuttle.speed` | number | `m/s` | greater than 0 | Top travel speed. |
| `shuttle.acceleration` | number | `m/s2` | greater than 0 | Acceleration and deceleration. |
| `shuttle.handlingTime` | number | `s` | at least 0 | Time to take or place one load. |
| `lift` | group |  |  | The lift at the aisle front. |
| `lift.speed` | number | `m/s` | greater than 0 | Top travel speed. |
| `lift.acceleration` | number | `m/s2` | greater than 0 | Acceleration and deceleration. |
| `lift.handlingTime` | number | `s` | at least 0 | Time to take or place one load. |
| `lift.loadsPerTrip` | integer |  | at least 1 | Loads carried per trip. |
| `lifts` | integer |  | at least 1 and at most 2 | Lifts at the aisle front. |
| `storageDepth` | integer |  | at least 1 and at most 2 | Loads deep on each side: 1 single-deep, 2 double-deep. |
| `bufferPlacesPerLevel` | integer |  | at least 0 | Hand-over places between lift and shuttle on each level, each direction. |

Failure components: `lift/<index>`, `shuttle/<index>`, or none for the whole unit.

### 7.5 Free-ranging vehicle (`vehicle`)

A vehicle that carries loads between pick-up and drop points: an autonomous mobile robot, an automated guided vehicle or a forklift.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `vehicleType` | enum |  | `amr`, `agv`, `forklift` | The kind of vehicle. |
| `speed` | number | `m/s` | greater than 0 | Travel speed. |
| `handlingTime` | number | `s` | at least 0 | Time to pick up or set down one load. |
| `trafficControl` | enum |  | `reservation`, `central-planner` | How vehicles avoid each other: reserving path segments, or a central planner. |

Failure components: `vehicle/<index>`, or none for the whole unit.

### 7.6 Loop sorter (`loop-sorter`)

A closed-loop sorter whose carriers discharge loads into chutes: tilt-tray or cross-belt.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `sorterType` | enum |  | `tilt-tray`, `cross-belt` | How a carrier discharges. |
| `speed` | number | `m/s` | greater than 0 | Loop speed. |
| `carrierPitch` | number | `m` | greater than 0 | Distance between carriers. |
| `routing` | group |  |  | What happens to a load whose chute is full. |
| `routing.maxRecirculations` | integer |  | at least 0 | Laps a load may make before it is rejected. |

Failure components: `chute/<index>`, or none for the whole unit.

### 7.7 Palletizer (`palletizer`)

A machine or robot that stacks cases onto a pallet.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `cycleTime` | number | `s` | greater than 0 | Time to place one case. |
| `casesPerLayer` | integer |  | at least 1 | Cases in one layer. |
| `layers` | integer |  | at least 1 | Layers on a full pallet. |

Failure components: none. A failure entry applies to the whole unit.

### 7.8 Depalletizer (`depalletizer`)

A machine or robot that takes cases off a pallet.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `cycleTime` | number | `s` | greater than 0 | Time to take one case. |

Failure components: none. A failure entry applies to the whole unit.

### 7.9 Dock door (`dock-door`)

A truck dock door where trailers are loaded or unloaded.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `handlingTime` | number | `s` | at least 0 | Time to load or unload one load. |
| `manoeuvreTime` | number | `s` | at least 0 | Time for a truck to back on or pull away. |
| `maxDwell` | number | `s` | greater than 0 | Longest a truck stays at the door. |

Failure components: none. A failure entry applies to the whole unit.

### 7.10 Crew (`crew`)

People who walk between places to do work.

| Parameter | Type | Unit | Allowed | Meaning |
| --- | --- | --- | --- | --- |
| `walkSpeed` | number | `m/s` | greater than 0 | Walking speed. |
| `breaks` | group |  |  | Rest breaks. |
| `breaks.after` | number | `s` | greater than 0 | Work time before a break. |
| `breaks.length` | number | `s` | greater than 0 | Length of a break. |
| `fatiguePerHour` | number | `1/h` | at least 0 | Share by which work slows for each hour since the last break (0.02 is 2% an hour). |

Failure components: none. A failure entry applies to the whole unit.

<!-- END GENERATED classes -->

## 8. Routing behaviour

Some parameters describe a decision the equipment makes about a load. They are the routing behaviour of the record.

| Class | Parameter | Decision |
| --- | --- | --- |
| `conveyor` | `accumulation` | Whether loads queue behind a stopped load, or the whole section stops. |
| `conveyor` | `routing.whenBlocked` | What a load does when its exit is full. |
| `conveyor` | `routing.mergeRule` | Which infeed goes first where sections merge. |
| `loop-sorter` | `routing.maxRecirculations` | How many laps a load makes before it is rejected. |
| `vehicle` | `trafficControl` | How vehicles keep out of each other's way. |

A record states the rule. The model supplies what the rule works on:

- Which exit a load is bound for is decided by the model, not the record.
- With `mergeRule` set to `priority`, the model says which infeed has priority.
- `whenBlocked` set to `recirculate` needs a layout in which the load can come round again. Where it cannot, the reader reports the parameter as not applied (section 14).
- Where a rejected load goes after `maxRecirculations` laps is decided by the model.

Routing behaviour is deliberately small. A rule that needs a program to express it is control code, and is out of scope.

## 9. Failure behaviour

`failures` is an array of failure entries. Each entry describes one way the equipment stops working and is repaired.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `component` | no | string | The part that fails. Absent: the whole unit. |
| `mtbf` | yes | quantity, `s` | The time from the end of one repair to the next failure. |
| `mttr` | yes | quantity, `s` | The time from a failure until the part is back in service. |

An entry MUST NOT have any other member.

`mtbf` and `mttr` are quantities, so each may be a distribution; its mean is then the mean time between failures or the mean time to repair. A plain number means the same interval every time, which is rarely what is meant for `mtbf`. A writer SHOULD give a distribution.

`mtbf` counts elapsed simulated time, whether the part is busy or idle. `mttr` includes any wait for a person to arrive. With mean values, the long-run availability of the part is `mtbf` / (`mtbf` + `mttr`).

While a part is failed it does no work. Loads on it or in it stay where they are until it is repaired.

Entries are independent of each other. Two entries for the same part describe two ways it can fail.

**Components.** A class may define failure components; section 7 lists them for each class. A `component` is the component name, a slash, and a whole-number index starting at zero with no leading zeros: `lift/0`, `shuttle/2`, `vehicle/0`, `chute/1`. A `component` that the class does not define is an error, and so is any `component` on a class that defines none.

The index counts the parts of one installed unit in the order the model numbers them. A record cannot know how many shuttles or chutes a particular installation has. A reader that finds an entry for a part its model does not have reports the entry as not applied (section 14).

A record with no `failures`, or an empty array, says nothing about failure. It does not claim that the equipment never fails.

## 10. Basis and confidence

Every record MUST carry a `basis`: a statement of where its figures come from.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `source` | yes | string | Where the figures come from, in plain words. |
| `confidence` | yes | string | `measured`, `datasheet` or `estimate`. |
| `date` | no | string | When the figures were established, as `YYYY-MM-DD`. |
| `url` | no | string | An `http` or `https` link to the source. |

A `basis` MUST NOT have any other member.

The three levels of `confidence` are:

- `measured`: the figures were observed on real equipment. `source` SHOULD say where, when and over how long.
- `datasheet`: the figures are those the maker publishes. `source` SHOULD name the document and its edition.
- `estimate`: anything else, including engineering judgement and typical values.

When the figures come from more than one kind of source, the record takes the weakest level among them.

The basis is required because a simulation result is only as good as its inputs, and a number in a file looks equally certain whatever its origin. A throughput figure built on estimates is a different thing from one built on measurements, and whoever relies on the result needs to be able to tell which they have. A format that let a record leave this out would let a guess pass for a fact.

A reader SHOULD show the `confidence` of each record it uses wherever it shows results that depend on it.

## 11. Validity ranges

`validity` says over what range of a parameter the record holds. It is an object. Each key is the path of a numeric parameter of the record's class: one of type quantity, number or integer. Each value is `[low, high]`, two numbers in the parameter's unit with `low` no greater than `high`. Both ends are included.

```json
"validity": { "speed": [0.1, 1.5] }
```

This example says the record describes the conveyor at speeds from 0.1 m/s to 1.5 m/s. A model may run the equipment at a speed other than the one in `behaviour`; the validity range says how far it can go before the record's other figures stop applying.

A key that is not a numeric parameter of the class is an error. A key MAY name a parameter that `behaviour` does not state.

A reader SHOULD warn when a model uses a value outside a stated range. A parameter with no range has no stated limit beyond the one in the vocabulary.

## 12. Extensions

`extensions` holds data this specification does not define. It is an object. Each key is a reverse-DNS name in lower case, owned by whoever defines the extension, such as `com.example.drive`. A key has the same form as an `id` (section 13). The value may be any JSON value.

- A reader MUST accept a valid record whatever its extensions hold, and MAY ignore any extension it does not know.
- An extension MUST NOT change the meaning of any member this specification defines. A record with its extensions removed MUST still be a true description of the equipment.
- An extension is data. Section 18 applies to it.

Extensions are part of the record and are covered by the digest.

An extension that proves useful to more than one simulator is a candidate for the vocabulary. `CONTRIBUTING.md` says how to propose one.

## 13. Identity, versioning and digest

**Identity.** `id` names the record. It is two or more lower-case words joined by dots. Each word is made of the letters `a` to `z`, digits and hyphens; the first word starts with a letter and no word starts with a hyphen. As a regular expression:

```
^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$
```

A publisher SHOULD start the `id` with a name it controls, such as its reversed domain name, so that two publishers cannot collide. The prefix `generic.` is reserved for the generic records in this repository.

**Version.** `version` is the version of the record, written as a semantic version (semver.org, version 2.0.0). When a published record changes, its `version` MUST change:

- the major number, when the class changes, a parameter is removed, or the record now describes different equipment;
- the minor number, when any value under `behaviour`, `failures` or `validity` is added or changed;
- the patch number, when only descriptive members change: `name`, `notes`, `basis`, `extensions`.

An `id` and `version` together name one exact record. A publisher MUST NOT publish two different records under the same pair.

**Digest.** The digest of a record is the SHA-256 hash, written as 64 lower-case hexadecimal digits, of the UTF-8 bytes of the record's canonical JSON. It lets anyone check that the record they hold is the one that was published, however it was formatted on the way.

The canonical JSON of a record is produced as follows:

1. Leave out the top-level `$schema` member, if there is one.
2. Write every object with its members sorted by name. Names are compared by UTF-16 code unit, which is the default order of string sorting in JavaScript. This applies at every depth.
3. Write no whitespace between tokens.
4. Write each number as ECMAScript's `JSON.stringify` writes it: the shortest decimal form that reads back as the same double-precision value. So `1.0` is written `1`, and `0.050` is written `0.05`.
5. Write each string as `JSON.stringify` writes it.
6. Keep arrays in their own order.

Apart from step 1, this is the JSON Canonicalization Scheme of RFC 8785, and an implementation of that scheme may be used for steps 2 to 6.

Everything else is in the digest, including `extensions`, `notes` and `basis`. Any change to a record other than to its formatting, its member order or its `$schema` changes its digest.

**Worked example.** This record:

<!-- digest-example: record -->
```json
{
  "$schema": "../schema/openebf-record-0.1.schema.json",
  "openebf": "0.1",
  "id": "example.station.label-check",
  "version": "1.0.0",
  "name": "Label check station",
  "class": "station",
  "behaviour": {
    "cycleTime": 4.0,
    "places": 1
  },
  "basis": {
    "source": "Worked example in the OpenEBF specification.",
    "confidence": "estimate"
  }
}
```

has this canonical JSON, shown here on one line with no line break at the end:

<!-- digest-example: canonical -->
```
{"basis":{"confidence":"estimate","source":"Worked example in the OpenEBF specification."},"behaviour":{"cycleTime":4,"places":1},"class":"station","id":"example.station.label-check","name":"Label check station","openebf":"0.1","version":"1.0.0"}
```

and this digest:

<!-- digest-example: digest -->
```
0ffe711bfab270d59c02bad5985c917dc74188833c28c53dfa052f75dad2d503
```

The tests in this repository check this example.

## 14. Bindings

A record is neutral. A **binding** connects it to one simulator. It is a JSON document that says, for each class and each parameter, where the value goes in that simulator's model, or that the simulator has nowhere to put it.

A binding is written by whoever knows the simulator: its maker or a user. `bindings/openflow3d.json` is the first one.

### 14.1 The binding document

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `openebf` | yes | string | The format version the binding is written for: `"0.1"`. |
| `binding` | yes | string | A short lower-case name for the binding. |
| `target` | yes | object | The simulator: `name`, and optionally `versions` (the versions the binding holds for) and `url`. |
| `description` | no | string | Free text. |
| `distributions` | no | object | For each distribution name of section 5, how the simulator writes it. A distribution that is left out is not represented. |
| `classes` | yes | object | One entry for each class the simulator represents, keyed by class name. |
| `unboundClasses` | no | object | Each class the simulator does not represent, with the reason. |
| `failures` | no | object | How the simulator writes a failure entry: `target`, `mtbf`, `mttr`. Left out: failures are not represented. |
| `$schema` | no | string | As in a record. |

An entry in `classes` has:

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `nodeType` | yes | string | The simulator's model element for the class. |
| `fields` | yes | object | Parameter path to the simulator's field for it. |
| `values` | no | object | For an enum parameter, a map from each OpenEBF value to the simulator's value. Left out: the values are used as they are. |
| `notRepresented` | no | object | Parameter path to a plain statement of what the simulator does instead. |

The text values in `distributions`, `fields` and `failures` are in the simulator's own notation. This specification does not interpret them.

A binding document MUST account for the whole vocabulary:

- Every class is either in `classes` or in `unboundClasses`, and not in both.
- For a class in `classes`, every parameter is either in `fields` or in `notRepresented`, and not in both. Parameters are named by full path; a group is not named by itself.
- Every path names a real parameter of the class.
- A map in `values` is for an enum parameter that is in `fields`, and covers every value of that parameter.

This is what makes a binding honest. It cannot leave a gap by saying nothing.

### 14.2 What a reader does

A reader that applies a record to a model:

1. MUST check the record (section 15) and MUST NOT apply a record that fails.
2. MUST apply every parameter in the record that its binding maps, converting units and enum values as needed.
3. MUST report every parameter in the record that it does not apply. It MUST NOT drop one silently. This covers a parameter the binding lists as not represented, a parameter of a class that is not bound, a parameter whose value the simulator cannot take, and a routing rule the layout cannot support.
4. MUST report, in the same way, every failure entry it does not apply and every quantity whose distribution it does not represent. It MAY use a stand-in, such as the mean of the distribution, if the report says so.
5. MAY refuse the record instead of applying part of it. A refusal that names the reason is a report.

A report names the record, the parameter path and the reason, and reaches the person running the simulation: in a log, a message or the results. An entry in a file nobody is shown is not a report.

A parameter that the record does not state is not reported. The reader uses its own default, and SHOULD be able to tell the user which values came from the record and which did not.

The rule exists because a silent drop is the worst outcome. The user believes the model reflects the record, and it does not.

## 15. Conformance

**A valid record** meets every requirement of sections 4 to 13 and the size limits of section 18. The JSON Schema checks most of this. It cannot check rules that compare two values, so a record that passes the schema is not yet known to be valid. The rules the schema does not check are:

- `min` ≤ `max` in a uniform distribution, and `min` ≤ `mode` ≤ `max` in a triangular one;
- `low` ≤ `high` in a validity range;
- that `basis.date` is a real calendar date;
- that no object has two members with the same name.

The reference validator in this repository checks all but the last, which is lost when the JSON is parsed.

**Writers.** There are two levels.

- *Writer level 1.* Every record the writer produces is valid.
- *Writer level 2, for published records.* Level 1, and also: the `id` starts with a name the publisher controls; the version rules of section 13 are kept; `basis.date` is present; and the digest is published with the record.

**Readers.** There are two levels.

- *Reader level 1.* The reader accepts only a format version it knows; checks each record and refuses an invalid one; has a binding document that is valid under section 14.1; follows section 14.2; and keeps to section 18.
- *Reader level 2, for a stated list of classes.* Level 1, and also, for each class in the list: every parameter is represented, every distribution of section 5 is represented, failure entries are represented, and the reader warns when a model uses a value outside a validity range.

A claim of conformance names the level and the format version, and for reader level 2 the classes. There is no certification. A claim is the claimant's own statement.

## 16. Versioning of the specification

The format version has two numbers, `major.minor`, and is carried in the `openebf` member of every record and binding.

Version 0.x is a draft. Until 1.0, any minor version may make breaking changes: a class or parameter may be renamed or removed, a unit or a range may change, and the record shape may change. A record written for 0.1 is not promised to be valid under 0.2. `CHANGELOG.md` lists every change and says which are breaking.

From 1.0, a minor version will only add: new classes, new optional parameters, new enum values, new distributions. A breaking change will need a new major version.

A reader MUST refuse a record whose `openebf` version it does not know. It MUST NOT guess.

The vocabulary, the schemas and this document are versioned together.

## 17. Relationship to other standards

OpenEBF is meant to sit beside existing standards, not to replace any of them. Each covers ground that OpenEBF leaves alone.

| Standard | Covers | OpenEBF adds |
| --- | --- | --- |
| OpenUSD | Geometry, appearance, scene composition | Behaviour of the equipment the geometry shows |
| glTF | Geometry and appearance for delivery | The same |
| VDA 5050 | Messages between vehicles and a fleet controller at run time | Planning figures for the vehicle before it exists in a plant |
| Asset Administration Shell | Identity, documentation and technical data of an asset | A simulation-ready behaviour record among that data |
| ISO 16400 (equipment behaviour catalogues) | A general pattern for describing equipment behaviour in a virtual production system: properties, states, transitions and the models that give each state's values | A concrete, free vocabulary for material-handling equipment, with distributions, failures, routing rules and the basis of each figure |

The rest of this section is a set of proposals. None of them is part of any of these standards, and none has been reviewed by the bodies that maintain them. Each gives one way a record could be referenced, using only what the other standard already allows.

In each case the reference carries two things: where to get the record (a URL, or the `id` and `version`), and its digest, so that the reader can check it has the right one.

**OpenUSD.** A prim that represents the equipment could carry the reference in its `customData` dictionary, under an `openebf` key holding `record` and `digest`. This needs no new schema. An applied API schema would be the more formal route and could follow if there is interest.

**glTF.** A node could carry the same two values under `extras`, as `extras.openebf`. The `extras` member exists for application data of this kind. A named glTF extension would be the more formal route.

**VDA 5050.** The record is planning data and does not belong in run-time messages, so nothing would be added to the protocol. A vehicle maker could publish a record beside the vehicle's factsheet, with `manufacturer` and `model` in the record matching the manufacturer and series name in the factsheet. The two overlap a little and mean different things: a factsheet gives limits, such as a maximum speed, while a record gives the figures a planner should expect in service.

**Asset Administration Shell.** A submodel of the asset could hold the record as a file element, with the digest as a property beside it. No submodel template for this exists; one would need to be defined and given semantic identifiers.

**ISO 16400.** ISO 16400 is the closest standard in purpose: it also describes equipment behaviour for simulation. It defines a catalogue template with properties and a behaviour made of states, with each state's values given by formulas, models or data, and catalogue items that fill a template for one maker's equipment. An OpenEBF record could be carried as, or converted to, such an item: a class corresponds to a template, a record to an item, and timing parameters such as `cycleTime` to the operation time of a working state. Distributions, failures, routing rules and `basis` have no counterpart in the parts of ISO 16400 that are free to read, and would travel as extensions, which ISO 16400 allows. ISO 16400 distinguishes nominal items (as designed) from physical items (with data from operation); a record whose `basis.confidence` is `measured` is the nearest to a physical item. This mapping has not been checked against the full text of the standard. See [docs/iso-16400.md](docs/iso-16400.md).

## 18. Security considerations

A record is data. It contains no code, and a reader MUST NOT treat any part of it as code. This includes `extensions`, `notes` and every string: a reader MUST NOT evaluate, execute or interpret them as expressions, scripts, templates or commands.

A reader MUST NOT fetch anything because a record names it. `basis.url` and `$schema` are for people and editors. A reader that follows them on its own gives the author of a record a way to make it send requests.

Records come from outside and may be wrong or hostile. A reader MUST bound what it accepts. A valid record keeps to these limits, and a reader MUST refuse a record that exceeds them:

| What | Limit |
| --- | --- |
| The record, as a file | 1 048 576 bytes (1 MiB) |
| `name`, `manufacturer`, `model`, `id`, `version` | 200 characters each |
| `notes`, `basis.source` | 10 000 characters each |
| `basis.url` | 2 000 characters |
| `failures` | 256 entries |
| An empirical distribution | 1 024 pairs |

A reader SHOULD also bound the nesting depth of `extensions`. The reference library stops at 64 levels when it computes a digest.

Text from a record is untrusted. A reader that shows `name`, `notes` or `basis.source` in a web page or a report MUST escape it for that setting.

A digest shows that a record has not changed. It does not show who wrote it or that its figures are true. Authenticity needs a signature or a trusted channel, which this version does not define. `basis.confidence` is the writer's own claim, and a reader has no means to check it.

A record can make a simulation slow or its results wrong with values that are valid but extreme, such as a very short `mtbf`. A reader that runs records from sources it does not know SHOULD limit run time by its own means.
