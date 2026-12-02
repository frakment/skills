#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagePath = path.join(root, 'package.json');
const packageMetadata: unknown = JSON.parse(await readFile(packagePath, 'utf8'));
if (!isRecord(packageMetadata) || typeof packageMetadata.version !== 'string') {
  throw new Error(`${packagePath}: package.json must contain a string version`);
}
const packageVersion = packageMetadata.version;
const skillsDir = path.join(root, 'skills');
const skillDirs = (await readdir(skillsDir, { withFileTypes: true })).filter((entry) =>
  entry.isDirectory()
);

if (skillDirs.length === 0) {
  throw new Error('No skill directories found under skills/');
}

for (const dir of skillDirs) {
  const filePath = path.join(skillsDir, dir.name, 'SKILL.md');
  const source = await readFile(filePath, 'utf8');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');

  if (lines[0]?.trim() !== '---' || end === -1) {
    throw new Error(`${filePath}: invalid frontmatter`);
  }

  const versionIndex = lines.findIndex(
    (line, index) => index > 0 && index < end && /^\s*version\s*:/.test(line)
  );
  if (versionIndex === -1) {
    throw new Error(`${filePath}: missing frontmatter version`);
  }

  lines[versionIndex] = `version: ${packageVersion}`;
  await writeFile(filePath, lines.join(newline), 'utf8');
}
