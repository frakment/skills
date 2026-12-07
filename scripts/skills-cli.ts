#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatLintText,
  lintSkills,
  loadLintConfig,
} from './lint-skills.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(__dirname, '..');

function printHelp(): void {
  console.log(`Usage: skills <command> [options] [paths...]

Commands:
  lint [paths...]    Validate SKILL.md frontmatter and Markdown structure

Lint options:
  --fix              Automatically fix supported issues in place
  --config <path>    Path to lint config file (default: .skillslintrc.json)
  --format <type>    Output format: text (default) or json
  --quiet            Suppress warnings and passing file lines
  -h, --help         Show this help message
`);
}

interface ParsedLintArgs {
  fix: boolean;
  configPath?: string;
  format: 'text' | 'json';
  quiet: boolean;
  help: boolean;
  targets: string[];
}

function parseLintArgs(args: string[]): ParsedLintArgs {
  let fix = false;
  let configPath: string | undefined;
  let format: 'text' | 'json' = 'text';
  let quiet = false;
  let help = false;
  const targets: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--fix') {
      fix = true;
    } else if (arg === '--quiet') {
      quiet = true;
    } else if (arg === '-h' || arg === '--help') {
      help = true;
    } else if (arg === '--config') {
      const value = args[++i];
      if (!value) {
        throw new Error('Missing value for --config');
      }
      configPath = value;
    } else if (arg === '--format') {
      const value = args[++i];
      if (value !== 'text' && value !== 'json') {
        throw new Error(`Invalid --format "${value ?? ''}". Expected "text" or "json".`);
      }
      format = value;
    } else if (arg === '--json') {
      format = 'json';
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      targets.push(arg);
    }
  }

  return { fix, configPath, format, quiet, help, targets };
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const subcommand = argv[0];

  if (!subcommand || subcommand === '-h' || subcommand === '--help') {
    printHelp();
    process.exit(0);
  }

  if (subcommand !== 'lint') {
    console.error(`Unknown command: ${subcommand}`);
    printHelp();
    process.exit(1);
  }

  const parsed = parseLintArgs(argv.slice(1));
  if (parsed.help) {
    printHelp();
    process.exit(0);
  }

  const rootDir = process.cwd() || defaultRoot;
  const config = await loadLintConfig(rootDir, parsed.configPath);
  const result = await lintSkills(parsed.targets, {
    rootDir,
    fix: parsed.fix,
    config,
  });

  if (parsed.format === 'json') {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatLintText(result, parsed.quiet));
  }

  if (result.errorCount > 0) {
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
