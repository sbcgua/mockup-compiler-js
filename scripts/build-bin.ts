import { existsSync } from 'node:fs';
import { bundlePath, readRootPackageInfo, resolveBinaryTargets, windowsMetadata } from './build-config.ts';
import { buildBundle } from './build-bundle.ts';

async function buildExecutables(): Promise<void> {
    if (!existsSync(bundlePath)) {
        await buildBundle();
    }

    const packageInfo = await readRootPackageInfo();
    const buildTargets = resolveBinaryTargets();

    for (const targetConfig of buildTargets) {
        const result = await Bun.build({
            entrypoints: [`./${bundlePath}`],
            compile: {
                target: targetConfig.target,
                outfile: targetConfig.outfile,
                windows: targetConfig.target.startsWith('bun-windows') ? windowsMetadata(packageInfo) : undefined,
            },
            target: 'bun',
            format: 'esm',
            sourcemap: 'none',
            minify: true,
        });

        if (!result.success) {
            for (const log of result.logs) {
                console.error(log);
            }
            throw new Error(`Bun executable build failed for ${targetConfig.target}`);
        }

        console.log(`Executable ready: ${targetConfig.outfile}`);
    }
}

if (import.meta.main) {
    await buildExecutables();
}
