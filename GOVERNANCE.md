# Governance

This document is short because there is little to govern yet.

## Today

OpenEBF has a single maintainer, David Tufts, who wrote the specification and the first binding. The maintainer decides what goes in.

It is not a standard. No standards body, industry association, vendor or user group has reviewed, endorsed or adopted it. The maintainer also wrote the one simulator it is bound to, which is a conflict of interest worth stating: the format has so far only been shaped by one simulator's view of the world.

## How decisions are made

By public proposal.

- A change to the specification, the vocabulary or the schemas starts as a written proposal that anyone can read. [CONTRIBUTING.md](CONTRIBUTING.md) says what a proposal contains and the bar it must meet.
- The maintainer answers each proposal in writing: accepted, declined or changes asked for, with the reason.
- Accepted changes are recorded in [CHANGELOG.md](CHANGELOG.md), with breaking changes marked.
- Nothing is decided in private and announced afterwards.

Until the repository has a public home, "public" is a promise and not yet a mechanism. Choosing that home is the first governance task.

## Intent

If the format is adopted by parties other than its author, it should not stay under one person's control. The intent is to move it to a neutral home: a foundation or standards organisation that its users trust, with a decision process in which no single vendor, including the author's own project, can overrule the others.

No such move has been arranged, and no organisation has been approached. What would trigger it is real use: a second independent binding, or records published by an equipment maker.

Until then the maintainer will keep to three rules:

1. The specification, vocabulary and schemas stay under the Apache-2.0 licence.
2. A parameter is not added for the benefit of one simulator. The bar in CONTRIBUTING.md applies to the maintainer too.
3. A binding has no special standing. The openflow3d binding is the first, not the reference.

## Changing this document

By the same process as any other change.
