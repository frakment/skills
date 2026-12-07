import { existsSync } from 'node:fs';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml, YAMLParseError } from 'yaml';

export type RuleSeverity = 'off' | 'warn' | 'error';
export type DiagnosticSeverity = 'warning' | 'error';

export type LintRuleId =
  | 'frontmatter-present'
  | 'frontmatter-valid-yaml'
  | 'frontmatter-name-required'
  | 'frontmatter-name-format'
  | 'frontmatter-name-matches-dir'
  | 'frontmatter-description-required'
  | 'frontmatter-version-required'
  | 'frontmatter-version-matches-package'
  | 'frontmatter-metadata-object'
  | 'frontmatter-trust-tier'
  | 'frontmatter-dependencies-valid'
  | 'structure-h1-required'
  | 'structure-when-to-load'
  | 'structure-constraints'
  | 'structure-no-empty-sections'
  | 'structure-heading-hierarchy'
  | 'structure-trailing-newline'
  | 'structure-no-trailing-whitespace';

export interface LintConfig {
  rules: Partial<Record<LintRuleId, RuleSeverity | boolean>>;
}

export interface LintDiagnostic {
  file: string;
  line: number;
  column?: number;
  rule: LintRuleId;
  severity: DiagnosticSeverity;
  message: string;
  suggestion?: string;
  fixable?: boolean;
}

export interface LintFileResult {
  file: string;
  diagnostics: LintDiagnostic[];
  fixedCount: number;
}

export interface LintRunResult {
  files: LintFileResult[];
  errorCount: number;
  warningCount: number;
  fixedCount: number;
}

export interface LintOptions {
  rootDir?: string;
  fix?: boolean;
  config?: LintConfig;
  packageVersion?: string;
}

type JsonRecord = Record<string, unknown>;

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const ALLOWED_TRUST_TIERS = new Set(['Verified', 'Community', 'Experimental']);

export const DEFAULT_RULE_SEVERITIES: Record<LintRuleId, RuleSeverity> = {
  'frontmatter-present': 'error',
  'frontmatter-valid-yaml': 'error',
  'frontmatter-name-required': 'error',
  'frontmatter-name-format': 'error',
  'frontmatter-name-matches-dir': 'error',
  'frontmatter-description-required': 'error',
  'frontmatter-version-required': 'error',
  'frontmatter-version-matches-package': 'error',
  'frontmatter-metadata-object': 'error',
  'frontmatter-trust-tier': 'error',
  'frontmatter-dependencies-valid': 'error',
  'structure-h1-required': 'error',
  'structure-when-to-load': 'warn',
  'structure-constraints': 'warn',
  'structure-no-empty-sections': 'warn',
  'structure-heading-hierarchy': 'warn',
  'structure-trailing-newline': 'warn',
  'structure-no-trailing-whitespace': 'warn',
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toDisplayPath(filePath: string, rootDir: string): string {
  const rel = path.relative(rootDir, filePath);
  const target = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : filePath;
  return target.split(path.sep).join('/');
}

function resolveRuleSeverity(rule: LintRuleId, config?: LintConfig): RuleSeverity {
  const override = config?.rules?.[rule];
  if (override === undefined) {
    return DEFAULT_RULE_SEVERITIES[rule];
  }
  if (typeof override === 'boolean') {
    return override ? DEFAULT_RULE_SEVERITIES[rule] : 'off';
  }
  return override;
}

function toDiagnosticSeverity(severity: RuleSeverity): DiagnosticSeverity | null {
  if (severity === 'off') {
    return null;
  }
  return severity === 'warn' ? 'warning' : 'error';
}

function findFrontmatterKeyLine(lines: string[], endIndex: number, key: string): number {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const pattern = new RegExp(`^\\s*${escaped}\\s*:`);
  for (let i = 1; i < endIndex; i++) {
    if (pattern.test(lines[i] ?? '')) {
      return i + 1;
    }
  }
  return 1;
}

function findNestedMetadataKeyLine(lines: string[], endIndex: number, key: string): number {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const pattern = new RegExp(`^\\s+['"]?${escaped}['"]?\\s*:`);
  for (let i = 1; i < endIndex; i++) {
    if (pattern.test(lines[i] ?? '')) {
      return i + 1;
    }
  }
  return findFrontmatterKeyLine(lines, endIndex, 'metadata');
}

interface FrontmatterBounds {
  endLineIndex: number;
  yamlText: string;
}

function extractFrontmatter(lines: string[]): FrontmatterBounds | null {
  if (lines[0]?.trim() !== '---') {
    return null;
  }
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === '---') {
      return {
        endLineIndex: i,
        yamlText: lines.slice(1, i).join('\n'),
      };
    }
  }
  return null;
}

interface HeadingEntry {
  level: number;
  text: string;
  line: number;
  lineIndex: number;
}

function extractHeadings(lines: string[], startIndex: number): HeadingEntry[] {
  const headings: HeadingEntry[] = [];
  let inFence = false;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    const match = /^(#{1,6})\s+(.+?)\s*#*$/u.exec(line);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].trim(),
        line: i + 1,
        lineIndex: i,
      });
    }
  }
  return headings;
}

/**
 * Load lint configuration from `.skillslintrc.json` or an explicit config path.
 */
export async function loadLintConfig(
  rootDir: string,
  configPath?: string
): Promise<LintConfig> {
  const resolvedPath = configPath
    ? path.resolve(rootDir, configPath)
    : path.join(rootDir, '.skillslintrc.json');

  if (!existsSync(resolvedPath)) {
    if (configPath) {
      throw new Error(`Lint config file not found: ${resolvedPath}`);
    }
    return { rules: {} };
  }

  const raw: unknown = JSON.parse(await readFile(resolvedPath, 'utf8'));
  if (!isRecord(raw)) {
    throw new Error(`${resolvedPath}: config must be a JSON object`);
  }

  const rules: Partial<Record<LintRuleId, RuleSeverity | boolean>> = {};
  if (raw.rules !== undefined) {
    if (!isRecord(raw.rules)) {
      throw new Error(`${resolvedPath}: "rules" must be an object`);
    }
    for (const [key, value] of Object.entries(raw.rules)) {
      if (!(key in DEFAULT_RULE_SEVERITIES)) {
        throw new Error(`${resolvedPath}: unknown lint rule "${key}"`);
      }
      if (
        value !== 'off' &&
        value !== 'warn' &&
        value !== 'error' &&
        typeof value !== 'boolean'
      ) {
        throw new Error(
          `${resolvedPath}: rule "${key}" must be "off", "warn", "error", or boolean`
        );
      }
      rules[key as LintRuleId] = value;
    }
  }

  return { rules };
}

/**
 * Read the package version from `package.json` in `rootDir`.
 */
export async function readPackageVersion(rootDir: string): Promise<string> {
  const pkgPath = path.join(rootDir, 'package.json');
  const raw: unknown = JSON.parse(await readFile(pkgPath, 'utf8'));
  if (!isRecord(raw) || typeof raw.version !== 'string' || !raw.version.trim()) {
    throw new Error(`${pkgPath}: package.json must contain a non-empty string version`);
  }
  return raw.version;
}

function applyFixes(
  source: string,
  config: LintConfig | undefined,
  packageVersion: string | undefined
): { content: string; fixedCount: number } {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const hasTrailingNewline = source.endsWith('\n');
  let lines = source.split(/\r?\n/);
  if (hasTrailingNewline && lines[lines.length - 1] === '') {
    lines.pop();
  }

  let fixedCount = 0;

  const bounds = extractFrontmatter(lines);
  if (bounds && packageVersion) {
    let parsed: unknown;
    let yamlOk = true;
    try {
      parsed = parseYaml(bounds.yamlText);
    } catch {
      yamlOk = false;
    }

    if (yamlOk && isRecord(parsed)) {
      const versionRequiredSev = resolveRuleSeverity('frontmatter-version-required', config);
      const versionMatchSev = resolveRuleSeverity('frontmatter-version-matches-package', config);

      if (
        (typeof parsed.version !== 'string' || !parsed.version.trim()) &&
        versionRequiredSev !== 'off'
      ) {
        const versionIdx = lines.findIndex(
          (line, idx) => idx > 0 && idx < bounds.endLineIndex && /^\s*version\s*:/.test(line)
        );
        if (versionIdx !== -1) {
          lines[versionIdx] = `version: ${packageVersion}`;
        } else {
          lines.splice(bounds.endLineIndex, 0, `version: ${packageVersion}`);
        }
        fixedCount += 1;
      } else if (
        typeof parsed.version === 'string' &&
        parsed.version !== packageVersion &&
        versionMatchSev !== 'off'
      ) {
        const versionIdx = lines.findIndex(
          (line, idx) => idx > 0 && idx < bounds.endLineIndex && /^\s*version\s*:/.test(line)
        );
        if (versionIdx !== -1) {
          lines[versionIdx] = `version: ${packageVersion}`;
          fixedCount += 1;
        }
      }
    }
  }

  if (resolveRuleSeverity('structure-no-trailing-whitespace', config) !== 'off') {
    let trimmedAny = false;
    lines = lines.map((line) => {
      const trimmed = line.replace(/[ \t]+$/u, '');
      if (trimmed !== line) {
        trimmedAny = true;
      }
      return trimmed;
    });
    if (trimmedAny) {
      fixedCount += 1;
    }
  }

  let nextContent = lines.join(newline);
  if (resolveRuleSeverity('structure-trailing-newline', config) !== 'off') {
    if (!source.endsWith('\n') || source.endsWith('\n\n') || source.endsWith('\r\n\r\n')) {
      while (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
      }
      nextContent = lines.join(newline) + newline;
      if (nextContent !== source) {
        fixedCount += 1;
      }
    } else {
      nextContent += newline;
    }
  } else if (hasTrailingNewline) {
    nextContent += newline;
  }

  return { content: nextContent, fixedCount };
}

/**
 * Lint a single `SKILL.md` source string and return diagnostics (and optionally fixed content).
 */
export function lintSkillSource(
  source: string,
  filePath: string,
  options: LintOptions = {}
): { diagnostics: LintDiagnostic[]; fixedContent?: string; fixedCount: number } {
  const rootDir = options.rootDir ?? process.cwd();
  const displayFile = toDisplayPath(filePath, rootDir);
  const config = options.config;

  let currentSource = source;
  let fixedCount = 0;

  if (options.fix) {
    const fixResult = applyFixes(source, config, options.packageVersion);
    currentSource = fixResult.content;
    fixedCount = fixResult.fixedCount;
  }

  const lines = currentSource.split(/\r?\n/);
  if (currentSource.endsWith('\n') && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const diagnostics: LintDiagnostic[] = [];
  const pushDiagnostic = (
    rule: LintRuleId,
    line: number,
    message: string,
    suggestion?: string,
    fixable?: boolean,
    column?: number
  ) => {
    const sev = toDiagnosticSeverity(resolveRuleSeverity(rule, config));
    if (!sev) {
      return;
    }
    diagnostics.push({
      file: displayFile,
      line: Math.max(1, line),
      ...(column !== undefined ? { column } : {}),
      rule,
      severity: sev,
      message,
      ...(suggestion ? { suggestion } : {}),
      ...(fixable ? { fixable: true } : {}),
    });
  };

  const bounds = extractFrontmatter(lines);
  let bodyStartIndex = 0;

  if (!bounds) {
    pushDiagnostic(
      'frontmatter-present',
      1,
      'Expected YAML frontmatter delimited by "---" at the start of the file.',
      'Add a YAML frontmatter block at line 1 with name, description, and version fields.'
    );
  } else {
    bodyStartIndex = bounds.endLineIndex + 1;
    let parsed: unknown;
    let yamlValid = false;

    try {
      parsed = parseYaml(bounds.yamlText);
      yamlValid = true;
    } catch (error: unknown) {
      const yamlErr = error instanceof YAMLParseError ? error : undefined;
      const errLine = yamlErr?.linePos?.[0]?.line ? yamlErr.linePos[0].line + 1 : 2;
      const errCol = yamlErr?.linePos?.[0]?.col;
      pushDiagnostic(
        'frontmatter-valid-yaml',
        errLine,
        `Invalid YAML frontmatter: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
        'Fix the YAML syntax or duplicate keys inside the frontmatter block.',
        false,
        errCol
      );
    }

    if (yamlValid) {
      if (!isRecord(parsed)) {
        pushDiagnostic(
          'frontmatter-valid-yaml',
          2,
          'Frontmatter must be a YAML mapping/object.',
          'Ensure frontmatter contains key-value pairs such as name, description, and version.'
        );
      } else {
        // name checks
        const nameLine = findFrontmatterKeyLine(lines, bounds.endLineIndex, 'name');
        if (typeof parsed.name !== 'string' || !parsed.name.trim()) {
          pushDiagnostic(
            'frontmatter-name-required',
            nameLine,
            'Frontmatter requires a non-empty string "name" field.',
            'Add `name: <skill-directory-name>` to the frontmatter.'
          );
        } else {
          if (!SKILL_NAME_PATTERN.test(parsed.name)) {
            pushDiagnostic(
              'frontmatter-name-format',
              nameLine,
              `Invalid skill name "${parsed.name}". Must be lowercase alphanumeric segments separated by hyphens.`,
              `Rename to match /^[a-z0-9]+(?:-[a-z0-9]+)*$/ (e.g. "${path.basename(path.dirname(filePath)).toLowerCase()}").`
            );
          }
          const dirName = path.basename(path.dirname(filePath));
          if (dirName && dirName !== '.' && parsed.name !== dirName) {
            pushDiagnostic(
              'frontmatter-name-matches-dir',
              nameLine,
              `Frontmatter name "${parsed.name}" does not match parent directory "${dirName}".`,
              `Set \`name: ${dirName}\` or rename the skill directory to "${parsed.name}".`
            );
          }
        }

        // description checks
        const descLine = findFrontmatterKeyLine(lines, bounds.endLineIndex, 'description');
        if (typeof parsed.description !== 'string' || !parsed.description.trim()) {
          pushDiagnostic(
            'frontmatter-description-required',
            descLine,
            'Frontmatter requires a non-empty string "description" field.',
            'Add a concise, single- or multi-line `description` string explaining what the skill does.'
          );
        }

        // version checks
        const versionLine = findFrontmatterKeyLine(lines, bounds.endLineIndex, 'version');
        if (typeof parsed.version !== 'string' || !parsed.version.trim()) {
          pushDiagnostic(
            'frontmatter-version-required',
            versionLine === 1 ? bounds.endLineIndex + 1 : versionLine,
            'Frontmatter requires a non-empty string "version" field.',
            options.packageVersion
              ? `Add \`version: ${options.packageVersion}\` to frontmatter (fixable with --fix).`
              : 'Add a `version` string matching package.json (fixable with --fix).',
            true
          );
        } else if (options.packageVersion && parsed.version !== options.packageVersion) {
          pushDiagnostic(
            'frontmatter-version-matches-package',
            versionLine,
            `Skill version "${parsed.version}" does not match package.json "${options.packageVersion}".`,
            `Update to \`version: ${options.packageVersion}\` (fixable with --fix).`,
            true
          );
        }

        // metadata & trustTier checks
        if (parsed.metadata !== undefined) {
          const metaLine = findFrontmatterKeyLine(lines, bounds.endLineIndex, 'metadata');
          if (!isRecord(parsed.metadata)) {
            pushDiagnostic(
              'frontmatter-metadata-object',
              metaLine,
              'Frontmatter "metadata" must be an object.',
              'Change `metadata` to a YAML mapping (or remove it if unused).'
            );
          } else {
            const declaredTier = parsed.metadata['dev.frakment/trustTier'];
            if (
              declaredTier !== undefined &&
              (typeof declaredTier !== 'string' || !ALLOWED_TRUST_TIERS.has(declaredTier))
            ) {
              const tierLine = findNestedMetadataKeyLine(
                lines,
                bounds.endLineIndex,
                'dev.frakment/trustTier'
              );
              pushDiagnostic(
                'frontmatter-trust-tier',
                tierLine,
                `Invalid Frakment trust tier "${String(declaredTier)}".`,
                'Use one of: Verified, Community, Experimental.'
              );
            }
          }
        }

        // dependencies checks
        const depsLine = findFrontmatterKeyLine(lines, bounds.endLineIndex, 'dependencies');
        if (parsed.dependencies !== undefined) {
          if (!Array.isArray(parsed.dependencies)) {
            pushDiagnostic(
              'frontmatter-dependencies-valid',
              depsLine,
              'Frontmatter "dependencies" must be an array of strings.',
              'Change `dependencies` to a YAML sequence of skill names.'
            );
          } else {
            for (const dep of parsed.dependencies) {
              if (typeof dep !== 'string' || !dep.trim()) {
                pushDiagnostic(
                  'frontmatter-dependencies-valid',
                  depsLine,
                  'Frontmatter "dependencies" must contain only non-empty strings.',
                  'Remove invalid dependency entries.'
                );
              } else if (!SKILL_NAME_PATTERN.test(dep)) {
                pushDiagnostic(
                  'frontmatter-dependencies-valid',
                  depsLine,
                  `Invalid skill dependency "${dep}". Must match /^[a-z0-9]+(?:-[a-z0-9]+)*$/.`,
                  `Rename dependency to a valid skill name.`
                );
              }
            }
          }
        }
      }
    }
  }

  // Structural Markdown checks
  const headings = extractHeadings(lines, bodyStartIndex);
  const h1 = headings.find((h) => h.level === 1);
  if (!h1) {
    pushDiagnostic(
      'structure-h1-required',
      Math.min(bodyStartIndex + 1, Math.max(1, lines.length)),
      'Skill body must contain a top-level "# Title" (H1) heading.',
      'Add a `# <Skill Title>` heading after the frontmatter.'
    );
  }

  const hasWhenToLoad = headings.some(
    (h) => h.level === 2 && /\bwhen to (?:load|use)\b/iu.test(h.text)
  );
  if (!hasWhenToLoad) {
    pushDiagnostic(
      'structure-when-to-load',
      h1 ? h1.line : Math.min(bodyStartIndex + 1, Math.max(1, lines.length)),
      'Skill is missing a "## When to load" (or "## When to use") section.',
      'Add a `## When to load this skill` section with clear trigger conditions.'
    );
  }

  const hasConstraints = headings.some(
    (h) => h.level === 2 && /\bconstraints\b/iu.test(h.text)
  );
  if (!hasConstraints) {
    pushDiagnostic(
      'structure-constraints',
      h1 ? h1.line : Math.min(bodyStartIndex + 1, Math.max(1, lines.length)),
      'Skill is missing a "## Constraints" section.',
      'Add a `## Constraints` section documenting guardrails and boundaries.'
    );
  }

  // Heading hierarchy & empty sections
  for (let i = 0; i < headings.length; i++) {
    const current = headings[i];
    const prev = i > 0 ? headings[i - 1] : undefined;

    if (prev && current.level > prev.level + 1) {
      pushDiagnostic(
        'structure-heading-hierarchy',
        current.line,
        `Heading level skipped from H${prev.level} to H${current.level} ("${current.text}").`,
        `Use H${prev.level + 1} instead of H${current.level} to preserve heading hierarchy.`
      );
    }

    const next = headings[i + 1];
    const sliceEnd = next ? next.lineIndex : lines.length;
    const hasContent = lines
      .slice(current.lineIndex + 1, sliceEnd)
      .some((line) => line.trim().length > 0);
    if (!hasContent && (!next || next.level <= current.level)) {
      pushDiagnostic(
        'structure-no-empty-sections',
        current.line,
        `Section "${current.text}" has no content.`,
        'Add instructions under this heading or remove the empty section.'
      );
    }
  }

  // Trailing whitespace check
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/[ \t]+$/u.test(line)) {
      pushDiagnostic(
        'structure-no-trailing-whitespace',
        i + 1,
        'Line has trailing whitespace.',
        'Remove trailing spaces or tabs (fixable with --fix).',
        true,
        line.replace(/[ \t]+$/u, '').length + 1
      );
    }
  }

  // Trailing newline check
  if (
    currentSource.length > 0 &&
    (!currentSource.endsWith('\n') ||
      currentSource.endsWith('\n\n') ||
      currentSource.endsWith('\r\n\r\n'))
  ) {
    pushDiagnostic(
      'structure-trailing-newline',
      Math.max(1, lines.length),
      'File must end with a single newline.',
      'Ensure the file ends with exactly one newline (fixable with --fix).',
      true
    );
  }

  return {
    diagnostics,
    ...(options.fix && currentSource !== source ? { fixedContent: currentSource } : {}),
    fixedCount,
  };
}

/**
 * Resolve input paths (directories or `SKILL.md` files) into a sorted, deduplicated list of `SKILL.md` paths.
 */
export async function resolveSkillFiles(targets: string[], rootDir: string): Promise<string[]> {
  const inputs = targets.length > 0 ? targets : ['skills'];
  const collected = new Set<string>();

  async function walk(targetPath: string): Promise<void> {
    const info = await stat(targetPath);
    if (info.isFile()) {
      collected.add(targetPath);
      return;
    }
    if (info.isDirectory()) {
      const directSkill = path.join(targetPath, 'SKILL.md');
      if (existsSync(directSkill)) {
        collected.add(directSkill);
        return;
      }
      const entries = await readdir(targetPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          await walk(path.join(targetPath, entry.name));
        }
      }
    }
  }

  for (const rawTarget of inputs) {
    const resolved = path.resolve(rootDir, rawTarget);
    if (!existsSync(resolved)) {
      throw new Error(`Path not found: ${rawTarget}`);
    }
    await walk(resolved);
  }

  return [...collected].sort();
}

/**
 * Lint one or more skill paths or directories.
 */
export async function lintSkills(
  targets: string[],
  options: LintOptions = {}
): Promise<LintRunResult> {
  const rootDir = options.rootDir ?? process.cwd();
  const packageVersion = options.packageVersion ?? (await readPackageVersion(rootDir));
  const skillFiles = await resolveSkillFiles(targets, rootDir);

  if (skillFiles.length === 0) {
    throw new Error('No SKILL.md files found in target paths.');
  }

  const files: LintFileResult[] = [];
  let errorCount = 0;
  let warningCount = 0;
  let fixedCount = 0;

  for (const filePath of skillFiles) {
    const source = await readFile(filePath, 'utf8');
    const result = lintSkillSource(source, filePath, {
      ...options,
      rootDir,
      packageVersion,
    });

    if (options.fix && result.fixedContent !== undefined) {
      await writeFile(filePath, result.fixedContent, 'utf8');
    }

    for (const diag of result.diagnostics) {
      if (diag.severity === 'error') {
        errorCount += 1;
      } else {
        warningCount += 1;
      }
    }
    fixedCount += result.fixedCount;

    files.push({
      file: toDisplayPath(filePath, rootDir),
      diagnostics: result.diagnostics,
      fixedCount: result.fixedCount,
    });
  }

  return { files, errorCount, warningCount, fixedCount };
}

/**
 * Format lint results for terminal output.
 */
export function formatLintText(result: LintRunResult, quiet = false): string {
  const lines: string[] = [];

  for (const fileResult of result.files) {
    const visible = quiet
      ? fileResult.diagnostics.filter((d) => d.severity === 'error')
      : fileResult.diagnostics;

    if (visible.length === 0 && !quiet) {
      const fixNote = fileResult.fixedCount > 0 ? ` (${fileResult.fixedCount} fixed)` : '';
      lines.push(`ok ${fileResult.file}${fixNote}`);
      continue;
    }

    for (const diag of visible) {
      const loc = diag.column ? `${diag.file}:${diag.line}:${diag.column}` : `${diag.file}:${diag.line}`;
      lines.push(`${loc} ${diag.severity} [${diag.rule}] ${diag.message}`);
      if (diag.suggestion) {
        lines.push(`  Suggestion: ${diag.suggestion}`);
      }
    }
  }

  const summaryParts = [
    `${result.files.length} file(s) checked`,
    `${result.errorCount} error(s)`,
    `${result.warningCount} warning(s)`,
  ];
  if (result.fixedCount > 0) {
    summaryParts.push(`${result.fixedCount} fix(es) applied`);
  }
  lines.push('');
  lines.push(summaryParts.join(', '));

  return lines.join('\n');
}
