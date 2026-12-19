# Development notes

## Bun 1.5 lint migration

Linting now uses Bun's native rules, and formatting uses `bun fmt`. The former
five Stylistic checks have been replaced by `bun run fmt:check`, which runs as
part of `verify`. `@stylistic/eslint-plugin`, `eslint`, `@eslint/js`, `globals`,
and `typescript-eslint` are no longer dependencies. See Bun's
[ESLint migration guide](https://bun.com/guides/lint/migrate-from-eslint).

`bun lint --doctor` reports native rules, JavaScript plugin rules, and packages
that are still needed.

## Bun type checker

`bun run typecheck` now runs `bun check` instead of `tsc --noEmit`. The
`typescript` dependency has been removed. Bun includes its type checker and
standard library declarations; the existing `tsconfig.json` covers application
sources, tests, and build scripts without changes. The `@types/bun`,
`@types/node`, and library-specific declaration packages remain necessary.

The runtime, tests, JavaScript bundle build, and standalone executable build use
Bun directly. None imports the TypeScript compiler API or uses `tsc` to emit
JavaScript or declaration files. The hand-written `src/types/index.d.ts` remains
part of the project.

Bun 1.5 follows TypeScript 7.1 semantics, rather than the removed TypeScript 5.9.3
compiler. Both checkers passed before the switch; the existing strict settings,
explicit environment types, and bundler module resolution work with Bun's
checker. Bun's exact compiler version is available with
`bun -p process.versions.typescript` and can change when Bun is upgraded.

Editors still use their own TypeScript language service. Removing the local
compiler means they will generally use their bundled version, so editor and
CI diagnostics can differ. If a matching workspace language service becomes
necessary, TypeScript can be installed again solely for editor integration.
See Bun's [type-checking documentation](https://bun.com/docs/runtime/check).

## Removing unused dependencies and Lodash

`deep-freeze` was an unused development dependency: no source, test, or build
script imports it. It has been removed without adding a local implementation.

The only application import from `lodash-es` was `sortBy` in
`src/processing/meta.ts`, sorting metadata by `type`, then `src_file`. It now
uses native `Array.prototype.sort` on the newly created metadata array, so
the file managers' maps are unchanged. Explicit string comparisons preserve
the previous case-sensitive ordering, including punctuation and non-ASCII
filenames. Equal keys retain their input order. Using `localeCompare` here
would change the ordering based on language collation rules.

The regression test covers unsorted inputs, all three metadata types,
case differences, punctuation, accented names, and equal normalized paths.
It passed against both the original Lodash implementation and its replacement.

`lodash-es` and `@types/lodash-es` have been removed; their unused transitive
`@types/lodash` dependency is also gone. The separate `lodash` package remains
an indirect dependency through `archiver` → `archiver-utils`.

## Replacing Commander

The CLI uses `node:util.parseArgs`, which is built into Bun, instead of
Commander. `src/cli/args.ts` defines each option's type, alias, destination
property, value label, and description in one table. `command-line.ts` uses
that table for parsing and help output; `index.ts` handles output and command
execution. Parsing itself does not print, exit, or perform file operations.
See Bun's [argument parsing guide](https://bun.com/docs/guides/process/argv).

Native tokenization handles grouped short options, attached values, repeated
options, and `--`. Tokenization runs with `strict: false`, followed by explicit
checks for unknown options, missing string values, and values supplied to
boolean flags. This retains Commander's greedy required-value behaviour:
`--source --quiet` means a source named `--quiet`, rather than enabling quiet
mode. Command selection uses parsed positional arguments, so a config or
source path named `validate`, `compile`, or `help` remains an option value.

Default and explicit `compile`, `validate <file>`, negated options and their
aliases, empty destination values, help, and version output are preserved.
Unspecified boolean configuration overrides remain absent. `compile --help`
now lists the compile options. The help layout and error wording are owned
by the project; Commander's typo suggestions and exact precedence for help
or version mixed with invalid arguments are not reproduced.

Before migration, 45 parsing and CLI process tests passed against Commander;
the same cases passed against its replacement. Additional tests cover invalid
help options, help topics, unusual unknown flags, and filenames following `--`.
`commander` is removed from the manifest and lockfile. `memfs` remains unchanged.

## Bun formatter evaluation

The formatter configuration is based on all 43 TypeScript files in `src` and
`scripts`. The initial evaluation left source files unchanged. Formatting has
since been applied for review, with the local exceptions described below.
Formatting is now checked as part of `verify`.

A formatter rewrites the layout of the whole file into one consistent style.
Unlike the former style lint rules, it also decides where to wrap expressions,
collapse arrays, and expand blocks. Bun uses Prettier-compatible formatting;
its options cannot preserve every hand-written layout. See the
[Bun formatter documentation](https://bun.com/docs/format).

### Selected options

| Option | Value | Reason |
| --- | --- | --- |
| `tabWidth`, `useTabs` | `4`, `false` | All indentation follows four-space levels; no leading tabs were found. |
| `singleQuote` | `true` | All 2,168 string literals use single quotes. Quotes inside strings can still make double quotes preferable to escaping. |
| `semi` | `true` | Preserve semicolons. Bun will also add them inside compact blocks. |
| `trailingComma` | `"es5"` | Most multiline objects and arrays have trailing commas; function calls do not. |
| `arrowParens` | `"avoid"` | Simple arrows omit parentheses in 36 cases and include them in seven. Typed parameters still require parentheses. |
| `quoteProps` | `"preserve"` | Keep explicitly quoted property names, including spreadsheet fixtures. |
| `bracketSpacing` | `true` | Use spaces inside object braces, matching most code. |
| `objectWrap` | `"preserve"` | Keep objects multiline when their opening brace is followed by a newline. This does not preserve array layouts or column alignment. |
| `printWidth` | `120` | Avoid the substantial wrapping introduced by the 80-column default. Only 18 existing nonblank lines exceed 120 characters. This is a wrapping target, not a hard limit. |
| `endOfLine` | `"auto"` | Preserve existing line endings. This Windows checkout uses CRLF and Git's `core.autocrlf` is enabled. |

Import sorting, package key sorting, JSDoc rewriting, and embedded-language
formatting are disabled to keep the proposed change focused on code layout.

### Comparison with the current source

These initial trial results ignore differences in line-ending bytes. All trials
used the selected options above and differed only in `printWidth`, before the
local exceptions described below were added.

| Width | Files changed (of 43) | Lines added | Lines removed |
| --- | --- | --- | --- |
| 80 | 41 | 1,418 | 563 |
| 100 | 35 | 729 | 440 |
| 120 | 31 | 379 | 414 |
| 140 | 30 | 310 | 423 |

Width 140 produces a smaller diff but collapses more multiline test data and
allows longer expressions. Width 120 is the proposed compromise. Neither option
preserves all existing layouts.

Changes that remain at width 120 include:

- Removing hand-aligned spaces in spreadsheet fixtures.
- Collapsing short multiline arrays and calls onto one line.
- Expanding single-line callbacks and `switch` cases.
- Normalizing parentheses, method chains, and blank lines at block boundaries.
- Adding trailing commas where multiline objects or arrays currently omit them.

Use `// prettier-ignore` before a particular statement to preserve its layout.
The comment applies to the next syntax node; it is not a start/end region for
TypeScript code. Local exceptions have been added during the formatting review.

### Layout refinements after review

- `scripts/build-config.ts` follows the global 120-column setting. Its temporary
  140-column override was removed after review; the wrapped return type is
  accepted. There is no setting that decides wrapping by the number of type
  properties, and `objectWrap` does not provide that control for type literals.
- The format-to-builder `switch` in `src/app/app.ts` has an ignore comment so
  that each case and its single return stay on the same line. There is no
  compact-case option.
- The `resume` handler in `src/bundle/bundler-functions.ts` has an ignore comment
  to keep the event name and `once(() => {` together. Even widths of 140 and 200
  split this nested call, so increasing the width does not address that layout.
- The `loadedConfig` declaration in `src/cli/config.ts` has an ignore comment to
  preserve its multiline ternary. The default formatter puts `?` and `:` at the
  start of continuation lines when it wraps, but has no independent threshold
  for forcing ternaries onto multiple lines. `experimentalTernaries` does not
  preserve this layout when the expression fits on one line.
- The mock map and affected multiline array assertions in
  `src/processing/file-manager-excel.test.ts` retain their original layout with
  ignore comments. In `file-manager-includes.test.ts`, affected expected file
  and directory lists similarly keep one string per line. Assertions that the
  formatter already preserved have no added ignore comment.

For an assertion, put the comment immediately before the statement:

```ts
// prettier-ignore
expect(im.testObjectList).toEqual([
    'include1.txt',
    'sub1/include2.txt',
    'sub2/sub22/include3.txt',
]);
```

These exceptions retain the 120-column target elsewhere and avoid disabling the
formatter for entire source or test files. Bun supports these Prettier ignore
comments; see [ignoring code](https://bun.com/docs/format#ignore-code).

### Replacing Stylistic

The formatted previews exposed seven `@stylistic/indent` errors in
`scripts/build-bin.ts`: Bun indents a ternary object two spaces farther than
the former lint rule permitted. Removing Stylistic resolves that conflict and
removes its ESLint dependency tree.

`bun run fmt:check` now enforces formatting in CI through `verify`; native
lint rules continue to check correctness. Statements marked `prettier-ignore`
retain their manual layout and skip formatting checks, including the old style
checks for indentation, quotes, semicolons, and trailing spaces. Native lint
rules still apply to those statements.

### Commands

- `bun run fmt:check`: report files that need formatting without writing them.
- `bun fmt`: apply formatting to TypeScript files in `src` and `scripts`.
- `bun fmt --no-script src/path/to/file.ts`: format just one file, bypassing the
  project's script that selects all source and build-script TypeScript files.
