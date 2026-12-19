# Development notes

## Optional Bun AOT build

`bun run build:aot` uses the experimental
[Bun AOT compiler](https://bun.com/docs/compiler/aot). `build`, `build:bin`,
and `verify` continue using the stable build path. AOT builds directly from
`src/cli/index.ts`, preserving TypeScript information for the compiler,
and embeds the package information used by `--version`.

The output is `_build/mockup-compiler-windows-x64-aot.exe` on Windows or
`_build/mockup-compiler-linux-x64-aot` on Linux. AOT only builds for the host;
cross-compilation still uses `build:bin`. The existing target list and optional
`build-only` file apply to both scripts. An excluded or unconfigured host fails
with an explicit error. Windows icon and version metadata are shared with the
stable build. The CLI is used because the installed Bun 1.4.5 declarations do
not yet describe the AOT build options.

To keep both binaries, run `bun run build` followed by `bun run build:aot`.
The AOT script preserves existing output; `build:bundle` still clears `_build`.

### Size choices and measurements

The AOT script enables `--minify`, `--trim`, and
`--no-compile-function-source`. Bun's
[size documentation](https://bun.com/docs/compiler/size) explains the tradeoffs:
trimming removes unused runtime features; removing function source changes
`Function.prototype.toString()` results and reduces some diagnostic excerpts.
The application does not inspect function source, and executable smoke checks
passed with these options. These options remain confined to the optional build.

Measured on Windows x64 with Bun 1.5.0 (9749a871a), identical application
sources and Windows metadata. MiB means 1,048,576 bytes. The ZIP column is a
single-file .NET ZIP using Optimal compression, for distribution comparison.

| Build | Executable bytes | MiB | ZIP bytes |
| --- | ---: | ---: | ---: |
| Existing JIT executable | 163,123,712 | 155.57 | 81,915,760 |
| AOT with minification | 90,288,128 | 86.11 | 44,783,146 |
| AOT plus trimming | 82,754,048 | 78.92 | 38,965,943 |
| Selected: AOT, trim, no function source | 81,230,336 | 77.47 | 38,441,951 |

The selected executable is 50.2% smaller than the existing executable.
Disabling code generation from strings saved no further bytes, so it remains
enabled. Restricting locales to English produced 80,640,512 bytes, saving only
589,824 more bytes; that option is deliberately omitted because the watcher
formats timestamps in the user's locale. The runtime remains embedded so users
do not need Bun installed. Obfuscation and forced removal of runtime features
are not enabled. Windows trimming has platform-specific section limits, so
Linux sizes must be measured on Linux rather than extrapolated from this table.

### Compatibility findings and validation

The compiler reports `TS100152` for the existing optional `node:sea` probe in
`src/cli/package-info.ts`. Bun does not provide that Node-only module; the
existing `try/catch` handles it, and the embedded package information supplies
the version. The executable's version check passed from a separate directory.
There are also dynamic regular-expression notes in dependencies. Trim reports
dynamic-code/import blockers in the compatibility probe, readable-stream and
tslib; the build keeps the required machinery rather than forcing it out.

Other [AOT compatibility differences](https://bun.com/docs/compiler/compatibility)
to keep in mind: built-in methods cannot generally be replaced; code imports
must be discoverable at build time; `NODE_ENV` defaults to a build-time
`production` constant; `.env` and `bunfig.toml` are not autoloaded by default.
The application's `.mock-config.json` loading is unchanged. Source-side data
files read through `fs` are still runtime inputs. AOT has no JIT and untyped
dependencies can run slower. Debugger breakpoints are unavailable in compiled
executables; use source execution for debugging. These differences warrant
retesting the executable after Bun or dependency upgrades.

`bun run verify` passed: lint, formatting, type checking, 140 tests, and the JS
bundle build. Both executable builds passed, with Windows resource metadata
preserved. Executable checks covered help, embedded version, failing CLI and
validation exits, XLSX/XML input, Unicode includes, all three bundle formats
with disk and in-memory storage, 256 KiB binary includes, and a real watch
rebuild with metadata and timestamp logging. Text output matched byte for byte;
ZIP entry names, order, and uncompressed bytes matched the stable executable.
Linux AOT has not been built or exercised in this Windows workspace.

### Performance on the supplied ZUAVAT data

The local dataset in `_mock_build_temp/zuavat` contains 46 XLSX workbooks
(2,372,082 bytes) and 52 include files (149,290 bytes). Its three supplied
configurations were used with output paths redirected to an isolated benchmark
directory; source data and configurations were left untouched. Each build
produced 515 files, including metadata. Their paths and bytes matched between
JIT and AOT for every format; archive entry order and contents matched too.

Measurements used fresh processes, two warm-up runs per executable per case,
then nine measured runs each, alternating JIT/AOT order. Timings include process
startup, Excel parsing, metadata, destination cleanup, disk writes, archiving,
and process exit. CLI output was suppressed equally with `-bq`. Help used 15
measured runs each. This is a warm filesystem-cache comparison on one Windows
x64 machine (Ryzen 7 7730U), rather than a cold-start or universal performance
claim.

| Workload | JIT median | AOT median | AOT elapsed-time reduction |
| --- | ---: | ---: | ---: |
| `--help` startup | 72.25 ms | 29.98 ms | 58.5% |
| text+ZIP, disk | 1,312.29 ms | 1,158.55 ms | 11.7% |
| ZIP, disk | 1,715.82 ms | 1,526.91 ms | 11.0% |
| text, disk | 1,347.01 ms | 1,141.28 ms | 15.3% |

Measured ranges were 1,286.58–1,432.51 ms / 1,098.26–1,380.09 ms for text+ZIP,
1,585.74–1,765.61 ms / 1,418.37–1,601.42 ms for ZIP, and
1,252.78–1,508.99 ms / 1,089.37–1,273.59 ms for text (JIT / AOT).
Raw timings, redirected configurations, generated output, and the local
benchmark harness are retained under the ignored
`_mock_build_temp/aot-review/benchmark` directory and
`_mock_build_temp/aot-review/benchmark.mjs`. Run
`bun _mock_build_temp/aot-review/benchmark.mjs` from the project root to repeat
the local benchmark after building both executables. The harness currently
targets the Windows executable names.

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
`@types/lodash` dependency is also gone. The separate `lodash` package initially
remained through `archiver` → `archiver-utils`; the subsequent Archiver 8
upgrade removed that remaining dependency too.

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

## Dependency refresh (December 2026)

Installed and verified: Archiver 8.0.0, Chalk 6.0.1, memfs 4.80.1,
picomatch 4.0.7, `@types/archiver` 8.0.0, `@types/bun` 1.4.5,
`@types/node` 26.6.12, and `@types/picomatch` 4.0.3. Bun typings follow
the existing seven-day release cooldown, so the freshly released 1.5.0
typings are deferred. The cooldown configuration is unchanged.

SheetJS remains at 0.18.5 by explicit decision. Its upgrade to 0.20.3 is
deferred for separate compatibility testing, as described below.

- [Archiver 8](https://github.com/archiverjs/node-archiver/releases/tag/8.0.0)
  switches to ESM and named archive classes. ZIP creation now uses
  `new ZipArchive({ zlib: { level: 9 } })` instead of the removed default
  factory. The unit-test mock uses the named constructor too. `append`,
  `pipe`, event handling, and `finalize` retain the API used here.
- [Chalk 6](https://github.com/chalk/chalk/releases/tag/v6.0.0) requires
  Node 22 for Node execution. The project's default import, named styles,
  and `chalk.level = 0` remain supported. Numeric `FORCE_COLOR` values are
  now interpreted as exact color levels. Runtime and standalone builds
  continue to use Bun.
- memfs and picomatch remain within their existing major versions. The
  file-manager tests and real disk/in-memory output passed with the newer
  releases; no application API changes were needed.
- SheetJS's npm `xlsx` package stops at 0.18.5. The official current release
  would be installed from the versioned
  [SheetJS tarball](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/),
  preserving the `xlsx` import name. This avoids a third-party republisher.
  [Dense worksheets changed in 0.19](https://docs.sheetjs.com/docs/csf/sheet/),
  but this project uses sparse worksheets. The
  [date-handling overhaul in 0.20](https://docs.sheetjs.com/docs/csf/features/dates/)
  needs output comparison against the existing XLSX and XML fixtures.
  The parser still defaults to numeric date cells, matching the project's
  current reader.
- The newer Node and Bun declaration packages passed a full `bun check`.
  Bun 1.5's declarations, when eligible, make `Bun.spawnSync().exitCode`
  nullable to match signal termination at runtime; the CLI process tests
  compare the value directly and do not assume it is always a number.

Before changing the dependencies, disk ZIP, in-memory text, and text+ZIP
fixture output was captured under the ignored
`_mock_build_temp/dependency-upgrade-baseline` directory. Compare archive
entry names, order, and uncompressed bytes all matched after the upgrade.
The text bundle and metadata files were byte-for-byte identical too.

Verification passed: frozen-lockfile installation; lint, formatting, type
checking, all 140 tests, and the bundle build through `bun run verify`;
the disk ZIP, in-memory text, and text+ZIP smoke runs; and the Windows
standalone executable build. The JavaScript bundle and executable also passed
version, help, and text-bundle validation checks. An additional 256 KiB
binary include was compiled through disk storage, in-memory storage, the
JavaScript bundle, and the executable; the extracted payload bytes and
metadata agreed in all four cases.

The existing real XLSX and XML fixtures cover simple strings and numbers.
Date tests construct cell objects directly, and file-manager tests mock
`XLSX.read`, so those tests alone cannot establish parser compatibility for
dates. The reader detects dates using a slash in `cell.w`, converts serial
values using a fixed 1899 epoch, and formats them using local date methods.
Changes to date formatting or interpretation therefore need real-workbook
tests, including relevant time zones and date formats, before accepting
the SheetJS upgrade. No runtime comparison with 0.20.3 has been performed yet.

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
