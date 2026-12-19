import { describe, expect, test } from 'bun:test';
import { argsToConfig } from './args.ts';
import { parseCommandLine } from './command-line.ts';

const defaults = { color: true, bundle: true };

describe('command-line parsing', () => {
    test.each([[], ['compile']].map(argv => ({ argv })))('uses compile by default: $argv', ({ argv }) => {
        expect(parseCommandLine(argv)).toEqual({ command: 'compile', args: defaults });
    });

    test.each(
        [
            ['validate', 'bundle.txt'],
            ['validate', '--', 'bundle.txt'],
        ].map(argv => ({ argv }))
    )('accepts a validation file: $argv', ({ argv }) => {
        expect(parseCommandLine(argv)).toEqual({ command: 'validate', args: defaults, file: 'bundle.txt' });
    });

    test('accepts a validation filename starting with a dash after --', () => {
        expect(parseCommandLine(['validate', '--', '-bundle.txt'])).toEqual({
            command: 'validate',
            args: defaults,
            file: '-bundle.txt',
        });
    });

    test.each(
        [
            ['--quiet', 'compile', '--source', 'source'],
            ['compile', '--quiet', '--source', 'source'],
        ].map(argv => ({ argv }))
    )('accepts options before and after compile: $argv', ({ argv }) => {
        expect(parseCommandLine(argv)).toEqual({
            command: 'compile',
            args: { ...defaults, quiet: true, source: 'source' },
        });
    });

    test.each(
        [
            ['--quiet', 'validate', 'bundle.txt'],
            ['validate', '--quiet', 'bundle.txt'],
            ['validate', 'bundle.txt', '--quiet'],
        ].map(argv => ({ argv }))
    )('accepts global options around validate: $argv', ({ argv }) => {
        expect(parseCommandLine(argv)).toEqual({
            command: 'validate',
            args: { ...defaults, quiet: true },
            file: 'bundle.txt',
        });
    });

    test.each(
        [
            [
                '--no-color',
                '--quiet',
                '--watch',
                '--config',
                'config.json',
                '--source',
                'src',
                '--destination',
                '',
                '--clean-dest',
                '--bundle-path',
                'out.zip',
                '--no-bundle',
                '--include',
                'inc',
                '--eol',
                'lf',
                '--with-meta',
                '--verbose',
                '--in-mem',
                '--bundle-format',
                'text',
            ],
            [
                '-bqwc',
                'config.json',
                '-s',
                'src',
                '-d',
                '',
                '-nz',
                'out.zip',
                '-Zi',
                'inc',
                '-e',
                'lf',
                '-mv',
                '--in-mem',
                '--bundle-format=text',
            ],
        ].map(argv => ({ argv }))
    )('maps every option to the existing configuration keys: $argv', ({ argv }) => {
        const result = parseCommandLine(argv);
        expect(result.args).toEqual({
            color: false,
            quiet: true,
            watch: true,
            config: 'config.json',
            source: 'src',
            destination: '',
            cleanDest: true,
            bundlePath: 'out.zip',
            bundle: false,
            include: 'inc',
            eol: 'lf',
            withMeta: true,
            verbose: true,
            inMem: true,
            bundleFormat: 'text',
        });
        expect(argsToConfig(result.args)).toEqual({
            sourceDir: 'src',
            destDir: '',
            bundlePath: 'out.zip',
            noBundle: true,
            includes: ['inc'],
            inMemory: true,
            eol: 'lf',
            quiet: true,
            withMeta: true,
            cleanDestDirOnStart: true,
            bundleFormat: 'text',
            verbose: true,
        });
    });

    test('leaves unspecified configuration overrides absent', () => {
        expect(argsToConfig(parseCommandLine([]).args)).toEqual({ noBundle: false });
    });

    test('accepts attached values and uses the last repeated option', () => {
        expect(parseCommandLine(['-sfirst', '--source=second', '-s', 'last', '-bZ'])).toEqual({
            command: 'compile',
            args: { color: false, bundle: false, source: 'last' },
        });
    });

    test.each(['validate', 'compile', 'help', '--quiet', '--', '-file'])(
        'keeps %s as a required option value',
        value => {
            expect(parseCommandLine(['--source', value])).toEqual({
                command: 'compile',
                args: { ...defaults, source: value },
            });
        }
    );

    test.each([
        { argv: ['--source'], error: /argument.*missing|missing.*argument/i },
        { argv: ['validate'], error: /required argument.*file/i },
        { argv: ['validate', 'one', 'two'], error: /too many arguments/i },
        { argv: ['compile', 'extra'], error: /too many arguments/i },
        { argv: ['unknown-command'], error: /too many arguments|unknown command/i },
        { argv: ['--unknown'], error: /unknown option/i },
        { argv: ['-x'], error: /unknown option/i },
        { argv: ['--toString'], error: /unknown option/i },
        { argv: ['--__proto__'], error: /unknown option/i },
        { argv: ['--color'], error: /unknown option/i },
        { argv: ['--bundle'], error: /unknown option/i },
        { argv: ['--no-watch'], error: /unknown option/i },
        { argv: ['--quiet=false'], error: /unknown option|argument|value/i },
        { argv: ['--help=false'], error: /does not take an argument/i },
        { argv: ['--version=false'], error: /does not take an argument/i },
        { argv: ['help', 'unknown'], error: /unknown command/i },
        { argv: ['help', 'compile', 'extra'], error: /too many arguments/i },
        { argv: ['--', '--quiet'], error: /too many arguments/i },
    ])('rejects invalid arguments: $argv', ({ argv, error }) => {
        expect(() => parseCommandLine(argv)).toThrow(error);
    });

    test('treats help and version after -- as filenames', () => {
        for (const file of ['--help', '--version']) {
            expect(parseCommandLine(['validate', '--', file])).toEqual({ command: 'validate', args: defaults, file });
        }
    });
});
