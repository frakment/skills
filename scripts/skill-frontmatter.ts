import { parse as parseYaml } from 'yaml';

type JsonRecord = Record<string, unknown>;

const skillNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const allowedTrustTiers = new Set(['Verified', 'Community', 'Experimental']);

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSkillFrontmatter(source: string, filePath: string): JsonRecord {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(source);
  if (!match) {
    throw new Error(`${filePath}: expected YAML frontmatter at the start`);
  }

  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(match[1]);
  } catch (error: unknown) {
    throw new Error(`${filePath}: invalid YAML frontmatter: ${String(error)}`);
  }

  if (
    !isRecord(frontmatter) ||
    typeof frontmatter.name !== 'string' ||
    typeof frontmatter.description !== 'string' ||
    !frontmatter.name.trim() ||
    !frontmatter.description.trim()
  ) {
    throw new Error(`${filePath}: frontmatter needs non-empty string name and description`);
  }
  if (!skillNamePattern.test(frontmatter.name)) {
    throw new Error(`${filePath}: invalid skill name "${frontmatter.name}"`);
  }
  if (frontmatter.metadata !== undefined && !isRecord(frontmatter.metadata)) {
    throw new Error(`${filePath}: frontmatter metadata must be an object`);
  }

  if (frontmatter.dependencies !== undefined) {
    if (!Array.isArray(frontmatter.dependencies)) {
      throw new Error(`${filePath}: frontmatter dependencies must be an array of strings`);
    }
    for (const dep of frontmatter.dependencies) {
      if (typeof dep !== 'string' || !dep.trim()) {
        throw new Error(`${filePath}: frontmatter dependencies must be non-empty strings`);
      }
      if (!skillNamePattern.test(dep)) {
        throw new Error(`${filePath}: invalid skill dependency "${dep}"`);
      }
    }
  }

  const declaredTier = isRecord(frontmatter.metadata)
    ? frontmatter.metadata['dev.frakment/trustTier']
    : undefined;
  const trustTier = declaredTier ?? 'Verified';
  if (typeof trustTier !== 'string' || !allowedTrustTiers.has(trustTier)) {
    throw new Error(`${filePath}: invalid Frakment trust tier`);
  }

  return frontmatter;
}
