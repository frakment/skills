#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSkillFrontmatter } from './skill-frontmatter.ts';

type JsonRecord = Record<string, unknown>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const packagePath = path.join(root, 'package.json');
const skillsDir = path.join(root, 'skills');
const lockPath = path.join(root, 'skills.lock.json');

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface LockEntry {
  version: string;
  dependencies?: string[];
}

interface LockFile {
  version: string;
  skills: Record<string, LockEntry>;
}

async function main(): Promise<void> {
  const packageMetadata: unknown = JSON.parse(await readFile(packagePath, 'utf8'));
  if (!isRecord(packageMetadata) || typeof packageMetadata.version !== 'string') {
    throw new Error(`${packagePath}: package.json must contain a string version`);
  }
  const packageVersion = packageMetadata.version;

  const entries = await readdir(skillsDir, { withFileTypes: true });
  const skillDirs = entries.filter((e) => e.isDirectory());
  if (skillDirs.length === 0) {
    throw new Error('No skill directories found under skills/');
  }

  const skills: Record<string, LockEntry> = {};
  for (const dir of skillDirs) {
    const skillFile = path.join(skillsDir, dir.name, 'SKILL.md');
    if (!existsSync(skillFile)) {
      throw new Error(`${skillFile} not found`);
    }

    const source = await readFile(skillFile, 'utf8');
    const fm = parseSkillFrontmatter(source, skillFile);

    const entry: LockEntry = { version: String(fm.version) };
    if (isRecord(fm.dependencies) && Array.isArray(fm.dependencies)) {
      entry.dependencies = fm.dependencies.filter((d) => typeof d === 'string') as string[];
    }
    skills[dir.name] = entry;
  }

  const lockFile: LockFile = {
    version: packageVersion,
    skills,
  };

  await writeFile(lockPath, JSON.stringify(lockFile, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${lockPath} with ${Object.keys(skills).length} skill(s).`);
}

main().catch((error: unknown) => {
  console.error(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
