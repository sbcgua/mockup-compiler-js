import { mkdirSync, statSync } from 'node:fs';
import { buildDir, readRootPackageInfo, resolveBinaryTargets, windowsMetadata } from './build-config.ts';

async function buildAotExecutable(): Promise<void> {
    // AOT cannot cross-compile. Keep build-only filtering consistent with build:bin.
    const platform = process.platform === 'win32' ? 'windows' : process.platform;
    const hostTarget = `bun-${platform}-${process.arch}`;
    const target = resolveBinaryTargets().find(t => t.target === hostTarget);
    if (!target) {
        throw new Error(`No AOT target for ${hostTarget}; check binaryTargets and build-only`);
    }

    const outfile = target.outfile.replace(/(\.exe)?$/, '-aot$1');
    const packageInfo = await readRootPackageInfo();
    mkdirSync(buildDir, { recursive: true });

    // Compile the TypeScript sources directly so AOT can use their type information.
    // Use the CLI while the installed Bun typings don't yet declare the AOT build options.
    const command = [
        process.execPath,
        'compile',
        './src/cli/index.ts',
        '--outfile',
        outfile,
        '--minify',
        '--trim',
        '--no-compile-function-source',
        '--define',
        `__BUNDLED_PACKAGE_INFO__=${JSON.stringify(JSON.stringify(packageInfo))}`,
    ];
    if (process.platform === 'win32') {
        for (const [name, value] of Object.entries(windowsMetadata(packageInfo))) {
            if (value !== undefined) command.push(`--windows-${name}`, value);
        }
    }

    const child = Bun.spawn(command, { stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' });
    const exitCode = await child.exited;
    if (exitCode !== 0) throw new Error(`Bun AOT build failed for ${hostTarget} (exit ${exitCode})`);

    const size = statSync(outfile).size;
    console.log(`AOT executable ready: ${outfile} (${size} bytes, ${(size / 1024 / 1024).toFixed(2)} MiB)`);
}

if (import.meta.main) {
    await buildAotExecutable();
}
