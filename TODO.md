# To do

Open work for OpenEBF, as of December 10, 2026. The current state is in [STATUS.md](STATUS.md).

## Next

- [ ] A second binding, for a simulator other than openflow3d: the real test of neutrality
- [ ] One record from an equipment maker, with `basis.confidence` of `datasheet` or `measured`
- [ ] A generic `depalletizer` record, so every class has one
- [ ] Canonical `$id` URLs for the two schemas, now that the repository has a home

## Needs the maintainer

- [ ] Buy ISO 16400 Parts 1 to 3 and check the mapping in docs/iso-16400.md against the full text
- [ ] Decide whether to publish the package to npm
- [ ] Decide the design questions below for 0.2

## Design questions for 0.2

- [ ] Failures must name one component (`lift/0`); there is no way to say "every shuttle"
- [ ] `mtbf` is elapsed time, busy or idle; confirm, or add operating-time MTBF
- [ ] Some times are `quantity` (may be a distribution: `cycleTime`, `pickTime`), others plain numbers (`handlingTime`, palletizer and depalletizer `cycleTime`); make them consistent
- [ ] `crew.fatiguePerHour` is in 1/h, outside the SI-only rule
- [ ] A binding cannot say that one value of an enumeration is unsupported
- [ ] Size limits, the record version-bump rules and the reserved `generic.` prefix were set by the first author; review them
- [ ] After the ISO 16400 check: a converter from a record to an ISO 16400 catalogue item, and contact with the HARMONIQ project about its Asset Administration Shell submodel
