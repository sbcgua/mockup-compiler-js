import type { CliArgs, ConfigOverloads } from '../types/index';

type ArgOption = {
    key: keyof CliArgs;
    short?: string;
    description: string;
} & ({ type: 'boolean'; negated?: true } | { type: 'string'; valueName: string });

// One definition drives parsing, property names, and help output.
export const argOptions: Record<string, ArgOption> = {
    'no-color': { key: 'color', type: 'boolean', short: 'b', negated: true, description: 'suppress colors' },
    'quiet': { key: 'quiet', type: 'boolean', short: 'q', description: 'show no output' },
    'watch': {
        key: 'watch',
        type: 'boolean',
        short: 'w',
        description: 'keep watching the files and re-render when changed',
    },
    'config': {
        key: 'config',
        type: 'string',
        short: 'c',
        valueName: 'path',
        description: 'read config from this file',
    },
    'source': { key: 'source', type: 'string', short: 's', valueName: 'path', description: 'source directory' },
    'destination': {
        key: 'destination',
        type: 'string',
        short: 'd',
        valueName: 'path',
        description: 'destination uncompressed dir',
    },
    'clean-dest': { key: 'cleanDest', type: 'boolean', short: 'n', description: 'clean dest dir on startup' },
    'bundle-path': {
        key: 'bundlePath',
        type: 'string',
        short: 'z',
        valueName: 'path',
        description: 'path to zip/txt file to build',
    },
    'no-bundle': {
        key: 'bundle',
        type: 'boolean',
        short: 'Z',
        negated: true,
        description: 'suppress zip/txt file (which may be enabled in config)',
    },
    'include': { key: 'include', type: 'string', short: 'i', valueName: 'path', description: 'path to include' },
    'eol': {
        key: 'eol',
        type: 'string',
        short: 'e',
        valueName: 'eolchar',
        description: 'end-of-line char: lf or crlf',
    },
    'with-meta': {
        key: 'withMeta',
        type: 'boolean',
        short: 'm',
        description: 'calculate meta file (with source file hashes)',
    },
    'verbose': { key: 'verbose', type: 'boolean', short: 'v', description: 'verbose errors' },
    'in-mem': {
        key: 'inMem',
        type: 'boolean',
        description: 'write mocks in memory and emit only the bundle output',
    },
    'bundle-format': {
        key: 'bundleFormat',
        type: 'string',
        valueName: 'format',
        description: 'bundle format: text or zip (default) or text+zip',
    },
};

export function argsToConfig(args: CliArgs): ConfigOverloads {
    if (args.eol && !/^(lf|crlf)$/i.test(args.eol)) {
        console.error('EOL must be "lf" or "crlf"');
        process.exit(1);
    }

    const config: ConfigOverloads = {
        sourceDir: args.source,
        destDir: args.destination,
        bundlePath: args.bundlePath,
        noBundle: args.bundle === false,
        includes: args.include ? [args.include] : undefined,
        inMemory: args.inMem,
        eol: args.eol,
        quiet: args.quiet,
        withMeta: args.withMeta,
        cleanDestDirOnStart: args.cleanDest,
        bundleFormat: args.bundleFormat,
        verbose: args.verbose,
    };

    for (const key of Object.keys(config) as Array<keyof ConfigOverloads>) {
        if (config[key] === undefined) delete config[key];
    }
    return config;
}
