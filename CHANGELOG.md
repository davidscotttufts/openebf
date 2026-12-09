# Changelog

All notable changes to the OpenEBF specification, vocabulary, schemas and reference library are listed here. The specification version and the package version move together: package `0.1.x` implements format `0.1`.

Format versions before 1.0 are drafts. A new minor version may break records written for an earlier one; breaking changes are marked **Breaking**.

## 0.1.0 (unreleased)

First draft.

- README, SPEC section 17 and `docs/iso-16400.md`: OpenEBF's relationship to ISO 16400 (equipment behaviour catalogues), the closest existing standard, and a first mapping onto it from the parts that are free to read. The README no longer says that no standard describes equipment behaviour.

- Specification (`SPEC.md`), version 0.1.
- Vocabulary (`spec/classes.json`): ten equipment classes (`conveyor`, `station`, `goods-to-person-station`, `shuttle-aisle`, `vehicle`, `loop-sorter`, `palletizer`, `depalletizer`, `dock-door`, `crew`) and failure components for three of them.
- Quantities with seven distributions: constant, exponential, uniform, normal, lognormal, triangular, empirical.
- JSON Schema (2020-12) for records, generated from the vocabulary, and for binding documents.
- Reference library with no dependencies: `validateRecord`, `validateBinding`, `checkValidity`, `canonicalJson`, `digest`.
- Command-line tool: `openebf validate`, `digest`, `classes`.
- Twelve generic records under `records/generic/`. All are planning estimates.
- First simulator binding: `bindings/openflow3d.json`.
