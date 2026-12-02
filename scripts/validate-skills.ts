#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

type JsonRecord = Record<string, unknown>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const skillsDir = path.join(root, 'skills');
const pkgPath = path.join(root, 'package.json');

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  const stderr = 'stderr' in error ? error.stderr : undefined;
  if (typeof stderr === 'string' && stderr.length > 0) {
    return stderr;
  }
  if (Buffer.isBuffer(stderr) && stderr.length > 0) {
    return stderr.toString('utf8');
  }
  return error.message;
}

function parseFrontmatter(source: string, filePath: string): Record<string, string> {
  const lines = source.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    throw new Error(`${filePath}: frontmatter must start with "---"`);
  }
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (end === -1) {
    throw new Error(`${filePath}: frontmatter is not closed with "---"`);
  }
  const fields: Record<string, string> = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
    fields[key] = value;
  }
  return fields;
}

function checkPackedFiles(expectedRelativePath: string): void {
  let packOutput: string;
  try {
    packOutput = execSync('npm pack --dry-run --json', {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, npm_config_loglevel: 'silent' },
    });
  } catch (error: unknown) {
    throw new Error(`Failed to run npm pack --dry-run: ${errorMessage(error)}`);
  }
  const parsed: unknown = JSON.parse(packOutput);
  const packResult = Array.isArray(parsed)
    ? parsed[0]
    : isRecord(parsed)
      ? Object.values(parsed)[0]
      : undefined;
  const fileEntries =
    isRecord(packResult) && Array.isArray(packResult.files) ? packResult.files : [];
  const files = fileEntries.flatMap((entry) =>
    isRecord(entry) && typeof entry.path === 'string' ? [entry.path] : []
  );
  if (!files.includes(expectedRelativePath)) {
    throw new Error(
      `File "${expectedRelativePath}" is missing from the npm pack output. ` +
        `Packed files: ${files.join(', ')}`
    );
  }
}

async function main() {
  const packageMetadata: unknown = JSON.parse(await readFile(pkgPath, 'utf8'));
  if (!isRecord(packageMetadata) || typeof packageMetadata.version !== 'string') {
    throw new Error(`${pkgPath}: package.json must contain a string version`);
  }
  const packageVersion = packageMetadata.version;

  const entries = await readdir(skillsDir, { withFileTypes: true });
  const skillDirs = entries.filter((e) => e.isDirectory());
  if (skillDirs.length === 0) {
    throw new Error('No skill directories found under skills/');
  }

  let hasError = false;
  for (const dir of skillDirs) {
    const skillFile = path.join(skillsDir, dir.name, 'SKILL.md');
    if (!existsSync(skillFile)) {
      console.error(`x ${skillFile} not found`);
      hasError = true;
      continue;
    }

    const source = await readFile(skillFile, 'utf8');
    let fm: Record<string, string>;
    try {
      fm = parseFrontmatter(source, skillFile);
    } catch (error: unknown) {
      console.error(`x ${errorMessage(error)}`);
      hasError = true;
      continue;
    }

    for (const field of ['name', 'description', 'version']) {
      if (!fm[field] || !String(fm[field]).trim()) {
        console.error(`x ${skillFile}: missing required field "${field}"`);
        hasError = true;
      }
    }

    if (fm.name && fm.name !== dir.name) {
      console.error(
        `x ${skillFile}: name "${fm.name}" does not match directory "${dir.name}"`
      );
      hasError = true;
    }

    if (fm.version && fm.version !== packageVersion) {
      console.error(
        `x ${skillFile}: version "${fm.version}" does not match package.json "${packageVersion}". ` +
          `Repo policy: skill version must match the package version.`
      );
      hasError = true;
    }

    const relative = path.relative(root, skillFile).split(path.sep).join('/');
    try {
      checkPackedFiles(relative);
      console.log(`ok ${relative}`);
    } catch (error: unknown) {
      console.error(`x ${errorMessage(error)}`);
      hasError = true;
    }

    const readmePath = path.join(root, 'README.md');
    if (existsSync(readmePath)) {
      const readme = await readFile(readmePath, 'utf8');
      const expectedInstallPath = `node_modules/@frakment/skills/${relative}`;
      if (!readme.includes(expectedInstallPath)) {
        console.error(
          `x README.md does not contain the expected install path: "${expectedInstallPath}"`
        );
        hasError = true;
      } else {
        console.log(`ok README install path matches for ${relative}`);
      }
    }
  }

  if (hasError) {
    console.error('\nSkill validation failed.');
    process.exit(1);
  }
  console.log('\nAll skills passed validation.');
}

main().catch((error: unknown) => {
  console.error(`Unexpected error: ${errorMessage(error)}`);
  process.exit(1);
});
