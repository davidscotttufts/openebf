# Contributing to OpenEBF

Thank you for looking. This is a draft with one maintainer, so the process is light. Changes are made by public proposal; [GOVERNANCE.md](GOVERNANCE.md) says how they are decided.

The repository has no public home yet. Until it does, send proposals to the maintainer directly. Once it does, a proposal is an issue or a pull request there.

## What is most useful now

1. **A second simulator binding.** Nothing tests the format's neutrality better. If a parameter cannot be mapped to your simulator, or means something different there, that is exactly what the draft needs to hear.
2. **A record from real equipment**, with a `basis` of `measured` or `datasheet`.
3. **Reports of anything in SPEC.md that can be read two ways.**

## Proposing a class or a parameter

The vocabulary is [spec/classes.json](spec/classes.json). It is kept small on purpose: every parameter is something each binding must either map or explain.

### The bar

A new parameter must be both:

- **Observable on real equipment.** Someone could measure it on the machine, or read it from the maker's data sheet. A value that exists only inside one simulator's model, such as a tuning factor, does not qualify.
- **Meaningful to at least two simulators.** It must be possible to say what two independent simulators would each do with it. A parameter only one tool can use belongs in that tool's `extensions`.

A new class must meet the same bar as a whole: equipment that exists, that at least two simulators model, and that no existing class describes without distortion.

A proposal should also keep to the scope in SPEC.md section 2. No geometry, no control code, no physics.

### What a proposal contains

- **The name and the class.** Names are camelCase for parameters and lower-case with hyphens for classes and enum values. Prose and names use British spelling.
- **The type, unit and range.** Units are SI and fixed; a record never states one.
- **A one-sentence description** in the plain style of the existing ones.
- **How it is observed**: what you would measure, or where a data sheet states it.
- **Two simulators** and what each would do with it. Describe the behaviour; you need not name products.
- **A record that uses it.**
- Whether the change **breaks** existing records. Before 1.0 a breaking change is allowed, and must be marked in the changelog.

### Try it as an extension first

If you are unsure, put the value under `extensions` in your records with a key you own, and use it for a while. An extension that two parties have used the same way is the strongest proposal there is.

## Making the change

1. Edit `spec/classes.json`. It is the single source.
2. Run `npm run build`. This regenerates `schema/openebf-record-0.1.schema.json` and the tables in `SPEC.md`. Do not edit those parts by hand.
3. Update `bindings/openflow3d.json`: every new parameter must appear under `fields` or `notRepresented`, and every new class under `classes` or `unboundClasses`. The tests fail until it does.
4. Add or update a generic record under `records/generic/` if the change adds a class.
5. If the change needs explaining beyond its table row, edit the prose in `SPEC.md`.
6. Add a line to `CHANGELOG.md`. Mark a breaking change as breaking.
7. Run `npm run check`.

## Contributing a record

A record for `records/` must:

- pass `openebf validate`;
- have a truthful `basis`. Use `estimate` unless the figures were measured or come from a published data sheet, and say in `source` which measurement or which document;
- have an `id` under a prefix you control. `generic.` is for the generic library only;
- contain nothing you are not free to publish.

Records under `records/generic/` name no manufacturer and no model.

## Code

- Node.js 20 or later. Plain ESM JavaScript with JSDoc types.
- No runtime dependencies, and no development dependencies either unless there is no other way. Tests use `node:test`.
- The validator is driven by `spec/classes.json`. A rule for one class does not belong in code; put it in the vocabulary, or propose a vocabulary feature that can express it.
- An error message names the path and says what was expected and what was found.
- A new rule in the validator needs a row in the table in `test/invalid.test.js`.

## Writing

Plain English and short sentences. British spelling. No marketing language. Do not claim adoption, endorsement or standards status that does not exist.

## Licence

By contributing you agree that your contribution is licensed under Apache-2.0, as in [LICENSE](LICENSE).
