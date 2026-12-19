import { describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { version } from '../../package.json';

const cliPath = fileURLToPath(new URL('./index.ts', import.meta.url));

function runCli(args: readonly string[]) {
    const result = Bun.spawnSync([process.execPath, cliPath, ...args], {
        stdout: 'pipe',
        stderr: 'pipe',
        env: { ...process.env, NO_COLOR: '1' },
    });
    return { exitCode: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

describe('CLI process', () => {
    test.each([['--help'], ['-h'], ['help']].map(args => ({ args })))(
        'prints root help successfully: $args',
        ({ args }) => {
            const result = runCli(args);
            expect(result.exitCode).toBe(0);
            expect(result.stderr).toBe('');
            expect(result.stdout).toContain('Usage:');
            expect(result.stdout).toContain('--no-color');
            expect(result.stdout).toContain('--bundle-format');
            expect(result.stdout).toContain('validate');
            expect(result.stdout).toContain('compile');
        }
    );

    test.each(
        [
            ['compile', '--help'],
            ['help', 'compile'],
            ['validate', '--help'],
            ['help', 'validate'],
        ].map(args => ({ args }))
    )('prints command help without running the command: $args', ({ args }) => {
        const result = runCli(args);
        const command = args[0] === 'help' ? args[1] : args[0];
        expect(result.exitCode).toBe(0);
        expect(result.stderr).toBe('');
        expect(result.stdout).toContain(`${command} [options]`);
        expect(result.stdout).toContain('--help');
        if (command === 'compile') expect(result.stdout).toContain('--source');
    });

    test.each([['--version'], ['-V'], ['validate', '--version']].map(args => ({ args })))(
        'prints package version: $args',
        ({ args }) => {
            expect(runCli(args)).toEqual({ exitCode: 0, stdout: `${version}\n`, stderr: '' });
        }
    );

    test.each([
        { args: ['--unknown'], message: /unknown option/i },
        { args: ['--source'], message: /argument.*missing|missing.*argument/i },
        { args: ['validate'], message: /required argument.*file/i },
        { args: ['validate', 'one', 'two'], message: /too many arguments/i },
    ])('reports usage errors with a failing exit code: $args', ({ args, message }) => {
        const result = runCli(args);
        expect(result.exitCode).toBe(1);
        expect(result.stdout).toBe('');
        expect(result.stderr).toMatch(message);
        expect(result.stderr).not.toContain('[CRASH]');
    });
});
