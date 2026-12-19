import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import type { PackageInfo } from '../src/types';

export const buildDir = '_build';
export const bundlePath = `${buildDir}/bundle.js`;

export const binaryTargets = [
    {
        target: 'bun-linux-x64',
        outfile: `${buildDir}/mockup-compiler-linux-x64`,
    },
    {
        target: 'bun-windows-x64',
        outfile: `${buildDir}/mockup-compiler-windows-x64.exe`,
    },
] as const;

export function resolveBinaryTargets() {
    if (!existsSync('build-only')) return binaryTargets;
    const allowed = new Set(
        readFileSync('build-only', 'utf8')
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(Boolean)
    );
    return binaryTargets.filter(t => allowed.has(t.target));
}

export function windowsMetadata(packageInfo: Awaited<ReturnType<typeof readRootPackageInfo>>) {
    return {
        icon: 'docs/images/mc-icon.ico',
        title: 'Mockup Compiler',
        publisher: 'Alexander Tsybulsky',
        version: packageInfo.version,
        description: packageInfo.description,
        copyright: packageInfo.license,
    };
}

export async function readRootPackageInfo(): Promise<PackageInfo & { description?: string; license?: string }> {
    return JSON.parse(await Bun.file('package.json').text()) as PackageInfo & {
        description?: string;
        license?: string;
    };
}

export function prepareBuildDir(): void {
    rmSync(buildDir, { recursive: true, force: true });
    mkdirSync(buildDir, { recursive: true });
}
