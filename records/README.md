# Records

## The generic library

`generic/` holds twelve records for common kinds of material-handling equipment. They exist so that a model can be started before any vendor data is to hand, and so that the format has examples that are known to be valid.

**The figures are planning estimates. They are not vendor data.** Nobody measured them, and they are not taken from any maker's data sheet. They describe no real product. Each is a round number of the kind a planner might pencil in for early sizing.

Every record says so itself: `basis.confidence` is `estimate`, and `basis.source` states that the figure is generic. No record names a manufacturer or a model.

Do not let a decision rest on them. Before a result matters, replace each generic record with one whose basis is `datasheet` or `measured`. Real equipment of the same kind can differ from these figures by a wide margin in either direction.

| File | Class | What it stands for |
| --- | --- | --- |
| `conveyor.belt-transport.json` | `conveyor` | Belt transport conveyor |
| `conveyor.roller-accumulating.json` | `conveyor` | Accumulating roller conveyor |
| `crew.warehouse-walk.json` | `crew` | Warehouse crew on foot |
| `dock.pallet-door.json` | `dock-door` | Pallet dock door |
| `gtp.pick-station.json` | `goods-to-person-station` | Goods-to-person pick station |
| `palletizer.robot-cell.json` | `palletizer` | Robot palletizing cell |
| `shuttle.tote-aisle.json` | `shuttle-aisle` | Tote shuttle aisle, one shuttle per level |
| `sorter.tilt-tray.json` | `loop-sorter` | Tilt-tray loop sorter |
| `station.auto-labeller.json` | `station` | Automatic print-and-apply labeller |
| `station.manual-pack.json` | `station` | Manual packing station |
| `vehicle.amr-tote.json` | `vehicle` | Tote-carrying autonomous mobile robot |
| `vehicle.forklift-counterbalance.json` | `vehicle` | Counterbalance forklift with driver |

There is no generic record for the `depalletizer` class yet.

Some things to know when using them:

- A record states only some of the parameters of its class. A parameter that is absent is one the record says nothing about; your simulator will use its own default.
- Failure figures are the least certain part. Only five of the records carry any. A record with no `failures` does not claim the equipment never fails.
- Where a record has a `validity` range, the range is as much an estimate as the value.

## Conventions

- The file name is the record's `id` without the `generic.` prefix.
- Records here use the `generic.` prefix, which is reserved for this library.
- Each record's `version` changes when its content changes, as SPEC.md section 13 requires.

## Checking

```sh
node bin/openebf.mjs validate records/
```

The tests run the same check, and also confirm that every generic record is marked as an estimate and names no manufacturer.

## Other records

There are none. No equipment maker has published an OpenEBF record. When one does, it will not live under `generic/`; [CONTRIBUTING.md](../CONTRIBUTING.md) says what a contributed record needs.
