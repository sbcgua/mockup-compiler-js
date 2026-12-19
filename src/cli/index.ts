#!/usr/bin/env bun

import chalk from 'chalk';

import App from '../app/app.ts';
import { argsToConfig } from './args.ts';
import { formatHelp, parseCommandLine } from './command-line.ts';
import { readConfig } from './config.ts';
import type { AppRuntimeConfig, CliArgs } from '../types/index';
import { readPackageInfo } from './package-info.ts';
import Logger from '../common/logger.ts';
import { validateBundleFile } from '../bundle/validator.ts';

type AppError = Error & {
    _file?: string;
    _sheet?: string;
    _loc?: string;
};

async function readVersion(): Promise<string> {
    try {
        const packageInfo = await readPackageInfo();
        if (packageInfo.name !== 'mockup-compiler-js' || typeof packageInfo.version !== 'string') {
            throw new Error('Invalid package.json');
        }
        return packageInfo.version;
    } catch {
        console.error(chalk.redBright('Cannot read package info (version)'));
        process.exit(1);
    }
}

async function main(args: CliArgs): Promise<void> {
    if (!args.color) chalk.level = 0;

    try {
        const overloadsFromArgs = argsToConfig(args);
        const config = readConfig(args.config, overloadsFromArgs);
        const runtimeConfig: AppRuntimeConfig = {
            ...config,
            logger: new Logger({ quiet: config.quiet }),
        };
        const app = new App(runtimeConfig, Boolean(args.watch));
        await app.run();
    } catch (error) {
        const appError = error as AppError;
        console.error(chalk.redBright(appError.message));
        if (appError._file) console.error(`  @file: ${appError._file}`);
        if (appError._sheet) console.error(`  @sheet: ${appError._sheet}`);
        if (appError._loc) console.error(`  @loc: ${appError._loc}`);
        if (args.verbose) console.error(appError.stack);
        process.exit(1);
    }
}

async function runValidate(file: string): Promise<void> {
    try {
        const warning = validateBundleFile(file);
        if (warning) {
            console.warn(`${chalk.yellowBright('WARNING')}: ${warning}`);
        }
        console.log('Validation successful. File is a valid mockup text bundle.');
    } catch (error) {
        const validationError = error as Error;
        console.error(chalk.redBright(validationError.message));
        process.exit(1);
    }
}

async function bootstrap(): Promise<void> {
    let invocation: ReturnType<typeof parseCommandLine>;
    try {
        invocation = parseCommandLine(process.argv.slice(2));
    } catch (error) {
        console.error(`error: ${(error as Error).message}`);
        process.exit(1);
    }

    if (invocation.command === 'help') {
        console.log(formatHelp(invocation.topic));
        return;
    }
    if (invocation.command === 'version') {
        console.log(await readVersion());
        return;
    }

    process.on('unhandledRejection', reason => {
        if (!invocation.args.quiet) {
            console.error('[CRASH] unhandledRejection:', reason);
        }
        process.exit(1);
    });

    if (invocation.command === 'validate') await runValidate(invocation.file);
    else await main(invocation.args);
}

void bootstrap();
