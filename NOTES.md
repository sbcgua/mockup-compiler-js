# Development notes

## Bun 1.5 lint migration

The five existing formatting checks still use `@stylistic/eslint-plugin` with
their original options. `eslint`, `@eslint/js`, `globals`, and `typescript-eslint`
are no longer direct dependencies, but the first three remain transitively
because Stylistic requires ESLint as a peer. Removing that dependency tree would
require replacing Stylistic's checks, for example with `bun fmt`, which uses
different formatting conventions. See Bun's [ESLint migration guide](https://bun.com/guides/lint/migrate-from-eslint).

`bun lint --doctor` reports native rules, JavaScript plugin rules, and packages
that are still needed. TypeScript remains installed for the `typecheck` script.
