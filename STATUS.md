# Status

Where OpenEBF stands, as of December 10, 2026. Open work is in [TODO.md](TODO.md).

## Released

Nothing. Version 0.1.0 is a draft, used from a checkout. It is not on npm.

## Done

- **Specification 0.1** ([SPEC.md](SPEC.md)): records, quantities and distributions, ten classes, failures, basis, validity, extensions, canonical JSON and digest, bindings, conformance, relationship to other standards, security.
- **Vocabulary** ([spec/classes.json](spec/classes.json)), from which the record schema and the tables in SPEC.md are generated (`npm run check` fails if they are stale).
- **Schemas** for records and bindings (JSON Schema 2020-12), without a canonical `$id`.
- **Reference library and CLI** (`validate`, `digest`, `classes`), plain JavaScript, no dependencies.
- **Twelve generic records**: planning estimates, not vendor data. No `depalletizer` record.
- **One binding**, for openflow3d, which reads records with `openflow3d equip` and shows them in pages and to assistants.
- **Tests**: 190, all passing; CI on Node 20 and 22.
- **ISO 16400**: named in the README and SPEC section 17, with a first mapping in [docs/iso-16400.md](docs/iso-16400.md), based only on the parts that are free to read.
- **Name**: "OpenEBF" was checked on December 9, 2026: no other project, package or format uses it.

## Not yet true

- No vendor has published a record.
- No second simulator reads the format, so its neutrality is untested.
- No standards body or outside party has reviewed it.
- The ISO 16400 mapping has not been checked against the full text.
