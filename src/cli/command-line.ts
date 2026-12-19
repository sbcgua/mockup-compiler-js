import { parseArgs } from 'node:util';
import { argOptions } from './args.ts';
import type { CliArgs } from '../types/index';

export type HelpTopic = 'root' | 'compile' | 'validate';

type CliInvocation = { args: CliArgs } & (
    | { command: 'compile' }
    | { command: 'validate'; file: string }
    | { command: 'help'; topic: HelpTopic }
    | { command: 'version' }
);

const optionDefinitions = new Map(Object.entries(argOptions));
const parseOptions = {
    ...Object.fromEntries(
        [...optionDefinitions].map(([name, option]) => [
            name,
            option.short ? { type: option.type, short: option.short } : { type: option.type },
        ])
    ),
    help: { type: 'boolean' as const, short: 'h' },
    version: { type: 'boolean' as const, short: 'V' },
};

function helpTopic(name?: string): HelpTopic {
    if (name === undefined) return 'root';
    if (name === 'compile' || name === 'validate') return name;
    throw new Error(`Unknown command '${name}'.`);
}

function checkArgumentCount(command: string, positionals: string[], maximum: number): void {
    if (positionals.length > maximum) {
        throw new Error(`Too many arguments for '${command}'. Expected ${maximum} but got ${positionals.length}.`);
    }
}

export function parseCommandLine(argv: readonly string[]): CliInvocation {
    // Non-strict tokenization preserves required values starting with a dash.
    // Check option names and types below before dispatching a command.
    const { tokens, positionals } = parseArgs({
        args: [...argv],
        options: parseOptions,
        tokens: true,
        allowPositionals: true,
        strict: false,
    });
    const args: CliArgs = { color: true, bundle: true };

    for (const token of tokens) {
        if (token.kind !== 'option') continue;
        if (token.name === 'help' || token.name === 'version') {
            if (token.value !== undefined) throw new Error(`Option '${token.rawName}' does not take an argument.`);
            if (token.name === 'version') return { command: 'version', args };
            const topic = helpTopic(positionals[0] === 'help' ? positionals[1] : positionals[0]);
            return { command: 'help', topic, args };
        }

        const option = optionDefinitions.get(token.name);
        if (!option) throw new Error(`Unknown option '${token.rawName}'.`);
        if (option.type === 'string' && token.value === undefined) {
            throw new Error(`Option '${token.rawName}' argument missing.`);
        }
        if (option.type === 'boolean' && token.value !== undefined) {
            throw new Error(`Option '${token.rawName}' does not take an argument.`);
        }
        const value = option.type === 'boolean' ? !option.negated : token.value;
        Object.assign(args, { [option.key]: value });
    }

    const [command, ...operands] = positionals;
    if (command === 'help') {
        checkArgumentCount('help', operands, 1);
        return { command: 'help', topic: helpTopic(operands[0]), args };
    }
    if (command === 'validate') {
        checkArgumentCount('validate', operands, 1);
        if (operands[0] === undefined) throw new Error("Missing required argument 'file'.");
        return { command: 'validate', file: operands[0], args };
    }
    checkArgumentCount('compile', command === 'compile' ? operands : positionals, 0);
    return { command: 'compile', args };
}

function formatRows(rows: Array<[string, string]>): string[] {
    const width = Math.max(...rows.map(([name]) => name.length)) + 2;
    return rows.map(([name, description]) => `  ${name.padEnd(width)}${description}`);
}

export function formatHelp(topic: HelpTopic): string {
    const suffix = topic === 'root' ? ' [command]' : topic === 'validate' ? ' <file>' : '';
    const command = topic === 'root' ? '' : ` ${topic}`;
    const rows: Array<[string, string]> = [];
    if (topic !== 'validate') {
        for (const [name, option] of optionDefinitions) {
            const short = option.short ? `-${option.short}, ` : '    ';
            const value = option.type === 'string' ? ` <${option.valueName}>` : '';
            rows.push([`${short}--${name}${value}`, option.description]);
        }
        rows.push(['-V, --version', 'output the version number']);
    }
    rows.push(['-h, --help', 'display help for command']);

    const output = [`Usage: mockup-compiler${command} [options]${suffix}`, '', 'Options:', ...formatRows(rows)];
    if (topic === 'root') {
        output.push(
            '',
            'Commands:',
            ...formatRows([
                ['validate <file>', 'Validate text bundle file'],
                ['compile', 'Compile mockup bundle data (the default, runs even if unspecified)'],
                ['help [command]', 'display help for command'],
            ])
        );
    }
    return output.join('\n');
}
