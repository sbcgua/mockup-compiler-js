# Port to Go Assessment

## Summary

Porting `mockup-compiler-js` to Go is reasonable if the goal is a smaller native binary distribution than the current Bun standalone executable. The project is a good fit for Go: it is mostly file IO, Excel reading, tab-delimited text generation, SHA1 hashing, ZIP/text bundle writing, config parsing, and optional watch mode.

The main technical risk is not ZIP packaging or CLI implementation. It is matching the current SheetJS-derived Excel parsing behavior closely enough, especially around dates, formatted numbers, empty rows/columns, and supported input formats beyond `.xlsx`.

## Current Tool Shape

The TypeScript implementation has a compact dependency and module surface:

- Excel parsing: `xlsx`
- ZIP creation: `archiver`
- CLI: `commander`
- Glob matching: `picomatch`
- In-memory output mode: `memfs`
- Sorting/helpers: `lodash-es`

Core logic is concentrated in:

- `src/excel/sheet-reader.ts`: SheetJS cell interpretation and row/column trimming
- `src/excel/workbook-reader.ts`: workbook sheet extraction
- `src/processing/mock-processings.ts`: sheet selection and tab output processing
- `src/processing/file-manager-excel.ts`: Excel file discovery and output file generation
- `src/processing/file-manager-includes.ts`: include copying
- `src/processing/meta.ts`: `.meta/src_files` generation
- `src/bundle/*`: ZIP, text bundle, text+zip bundle, and validator
- `src/app/*`: orchestration and watch mode

The codebase is roughly 3.4k lines of TypeScript including tests. The current test suite passes with `bun test`.

## Go Library Options

### Excel Reading

Recommended library: `github.com/xuri/excelize/v2`

Reasons:

- Pure Go.
- Actively maintained.
- Supports reading modern Excel formats such as `XLSX`, `XLSM`, `XLTX`, `XLTM`, and `XLAM`.
- Provides sheet list, cell value, cell type/style, row iteration, and streaming APIs.
- Suitable replacement for the current SheetJS usage if real-world input is mostly `.xlsx`.

Important caveat: SheetJS supports a broad range of spreadsheet-like formats. Excelize is strong for modern Excel files but is not a drop-in replacement for every SheetJS-supported format. If production usage relies on `.xls`, XML spreadsheet files, or other non-`.xlsx` formats, this needs a separate compatibility decision.

Alternative: `github.com/tealeg/xlsx/v3`

- Also a Go XLSX library.
- Less compelling as the primary choice because Excelize appears broader and more commonly used for modern Excel work.

### ZIP Packaging

Use Go standard library:

- `archive/zip`
- `compress/flate`

This should replace `archiver` directly. `archive/zip` supports writing ZIP archives, and compression level can be controlled by registering a custom compressor using `compress/flate` if level 9 compatibility is desired.

### Watch Mode

Use `github.com/fsnotify/fsnotify`.

This is the standard Go choice for cross-platform filesystem notifications. It can replace the current `fs.watch` usage, with similar debounce/throttle behavior implemented in the app layer.

### Other Functionality

Go standard library is sufficient for:

- SHA1: `crypto/sha1`
- JSON config: `encoding/json`
- File IO: `os`, `io`, `path/filepath`
- Sorting: `sort`
- Text handling: `strings`, `bufio`
- CLI basics: `flag`

For CLI ergonomics comparable to `commander`, consider:

- Standard `flag` for a small dependency-free binary.
- `spf13/cobra` only if richer subcommand/help behavior is important enough to justify the dependency.

## Expected Difficulty

Overall difficulty: medium.

Easy parts:

- Config parsing from `.mock-config.json`.
- CLI flags and `validate <file>`.
- Destination directory creation/cleanup.
- Include directory copying.
- `.meta/src_files`.
- SHA1 hashing.
- Text bundle format.
- Text bundle validator.
- ZIP and text+zip bundle creation.
- In-memory mode as an internal map or buffer-backed output store.
- Native binary builds for Windows/Linux/macOS.

Medium-risk parts:

- Reproducing `sheet-reader.ts` behavior.
- Matching SheetJS date detection and serial date conversion.
- Matching formatted number/string/boolean output.
- Preserving empty row and empty column semantics.
- Preserving `_contents` and `_exclude` sheet behavior.
- Matching path casing and path separators in output bundles.
- Supporting `pattern` values beyond `*.xlsx`.

## Compatibility Details to Preserve

The Go port should reproduce these observable behaviors:

- Find source files using configured `pattern`, defaulting to `*.xlsx`.
- Ignore source files starting with `~`.
- Process only files directly under `sourceDir`.
- By default, process all sheets except names starting with `-`.
- If `_contents` exists, use it to select sheets.
- If `_exclude` exists, remove listed sheets from the selected set.
- Lowercase workbook directory names.
- Lowercase sheet output names.
- Output paths inside bundles as `<excel name lower case>/<sheet name lower case>.txt`.
- If A1 starts with `#`, skip the first row and read headers from the next row.
- Stop columns after the first empty header column.
- Skip output columns starting with `skipFieldsStartingWith`, default `-`.
- Stop data rows after the first empty row.
- Preserve configured line endings: `lf` or `crlf`.
- Include at most one include directory.
- Lowercase include destination paths.
- Sort bundle file list before bundling.
- Support bundle formats: `zip`, `text`, `text+zip`.
- Support `inMemory` mode, where only the bundle file is written to disk.
- Generate `.meta/src_files` with rows sorted by `type` and `src_file`.

## Recommended Porting Approach

Do not start with a blind rewrite. Start with a compatibility spike.

1. Generate golden output from the current Bun implementation.
2. Implement a minimal Go prototype using Excelize against `test-sample/test.xlsx`.
3. Compare generated tab-delimited files byte-for-byte.
4. Add ZIP, text, and text+zip bundle generation.
5. Compare bundle contents rather than raw ZIP bytes, because ZIP metadata may differ.
6. Add `.meta` generation and compare output.
7. Add real edge-case workbook fixtures.
8. Port the full CLI.
9. Port watch mode last.

Suggested first milestone:

- Go binary can run against `test-sample/.mock-config.json`.
- Generated uncompressed output files match the current implementation byte-for-byte.
- Text bundle output matches byte-for-byte.

Suggested second milestone:

- ZIP and text+zip contents match.
- `.meta/src_files` matches.
- `validate <file>` works.

Suggested final milestone:

- CLI compatibility.
- Watch mode.
- Cross-platform builds.
- Release packaging.

## Refactoring Recommendations Before Porting

These refactors are recommended only because they reduce porting risk. Broad TypeScript cleanup is not necessary before starting the Go project.

### 1. Add Golden Integration Tests

Add byte-level tests around the current CLI output. These should become the behavioral oracle for the Go port.

Cover:

- Output directory files.
- `zip` bundle.
- `text` bundle.
- `text+zip` bundle.
- `.meta/src_files`.
- `inMemory`.
- Includes.
- `lf` and `crlf`.

For ZIP bundles, compare archive entries and entry contents rather than raw ZIP file bytes.

### 2. Document the Workbook-to-Table Contract

Write a short spec or test matrix for the behavior currently encoded in `sheet-reader.ts`.

Include:

- First-row comment handling with `#`.
- Header row selection.
- Empty header trimming.
- First empty row behavior.
- Date formatting.
- Number formatting.
- Boolean values.
- Empty cells.
- Error cells.
- Skipped columns.
- `_contents` and `_exclude`.

### 3. Separate SheetJS Adapter From Business Rules

Currently the conversion logic works directly against the SheetJS cell shape. Introduce a small internal workbook/sheet/cell model and isolate SheetJS-specific mapping in one adapter.

This would make the eventual Go structure clearer:

- Adapter: read workbook and expose normalized sheets/cells.
- Business logic: select sheets, trim rows/columns, format values, emit mock tables.

This does not need to be a large rewrite. Even a thin interface around the current SheetJS access would clarify what the Go implementation must reproduce.

### 4. Make Bundle Generation Use an Explicit Output Store

The current implementation partly abstracts disk vs memory through `memfs`. For a port, an explicit output store is simpler:

- `Write(path, bytes)`
- `Read(path)`
- `List()`

This model maps naturally to:

- Disk output.
- In-memory output.
- ZIP bundling.
- Text bundling.
- Tests.

### 5. Add Real `.xlsx` Edge Fixtures

Some current tests mock SheetJS cell objects. For a Go port, real workbook fixtures are more valuable because Excelize will parse actual files, not SheetJS mock structures.

Add fixtures for:

- Date cells.
- Numeric cells with date-like formatting.
- Empty rows in the middle of data.
- Empty header columns.
- Boolean cells.
- `_contents`.
- `_exclude`.
- Comment row in row 1.
- Skipped `-` columns.

## Not Recommended Before Porting

Avoid spending time on refactors that do not reduce compatibility risk:

- Replacing `commander`.
- Reworking class structure.
- Moving files for style.
- Rewriting app orchestration.
- Changing logging/color behavior.

The existing structure is already clear enough to port. The main value is in creating a precise compatibility contract.

## Binary Size Expectation

A Go binary should be much smaller than a Bun standalone executable because it does not embed the Bun runtime. With Excelize included, expect a native binary roughly in the single-digit to low-teens MB range depending on OS, build flags, and debug symbols.

Use stripped builds for distribution:

```bash
go build -ldflags="-s -w"
```

Optional compression tools such as UPX may reduce size further, but they should be tested carefully because they can affect antivirus false positives and startup behavior on some systems.

## Decision

Starting a Go port is reasonable if:

- The distribution-size problem matters enough to maintain a second implementation or replace the current one.
- Real-world input is primarily modern Excel files, especially `.xlsx`.
- The port is driven by golden compatibility tests.

The port is less attractive if:

- Broad SheetJS format support is required.
- The Bun standalone size is acceptable after release compression.
- Maintaining npm package behavior and Go binary behavior in parallel would become a burden.

