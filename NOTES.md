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

## Bun formatter evaluation

The formatter configuration is based on all 43 TypeScript files in `src` and
`scripts`. The initial evaluation left source files unchanged. Formatting has
since been applied for review, with the local exceptions described below.
Formatting is not yet part of `verify`.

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
file override and local exceptions described below were added.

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

- `scripts/build-config.ts` uses a file-specific `printWidth = 140` override to
  retain the compact intersection type in the `return JSON.parse(...)` statement.
  There is no setting that decides this by the number of type properties.
  `objectWrap` does not provide that control for TypeScript type literals.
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

### Interaction with Stylistic

Linting the formatted previews found one conflict: seven `@stylistic/indent`
errors in `scripts/build-bin.ts`. Bun indents the object in the ternary expression
two spaces farther than the current lint rule permits. Running both fixers would
make them undo each other's indentation there.

The other four Stylistic rules accepted the formatted previews. Stylistic and
its dependency tree remain installed pending a decision on the formatter's
layout. Before making formatting part of `verify`, resolve the indentation
conflict and format the existing files.

### Commands

- `bun run fmt:check`: report files that need formatting without writing them.
  A nonzero exit code is expected until the proposed formatting is applied.
- `bun fmt`: apply formatting to TypeScript files in `src` and `scripts`.
- `bun fmt --no-script src/path/to/file.ts`: format just one file, bypassing the
  project's script that selects all source and build-script TypeScript files.
