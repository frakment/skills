import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  formatLintText,
  lintSkillSource,
  lintSkills,
  loadLintConfig,
} from '../scripts/lint-skills.ts';

const VALID_SKILL = `---
name: sample-skill
description: Sample skill for testing.
version: 1.0.3
---

# Sample Skill

## When to load this skill

Load when testing.

## Constraints

- Stay within scope.
`;

test('passes on a valid skill with no errors or warnings', () => {
  const result = lintSkillSource(VALID_SKILL, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
  });

  assert.equal(result.diagnostics.length, 0);
  assert.equal(result.fixedCount, 0);
});

test('reports frontmatter errors with file, line, rule, and suggestion', () => {
  const source = `---
name: Bad_Name
description: ""
version: 1.0.0
metadata:
  dev.frakment/trustTier: Untrusted
---

# Sample Skill

## When to load

Load here.

## Constraints

Follow rules.
`;

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
  });

  const byRule = new Map(result.diagnostics.map((d) => [d.rule, d]));
  assert.equal(byRule.get('frontmatter-name-format')?.line, 2);
  assert.equal(byRule.get('frontmatter-name-matches-dir')?.line, 2);
  assert.equal(byRule.get('frontmatter-description-required')?.line, 3);
  assert.equal(byRule.get('frontmatter-version-matches-package')?.line, 4);
  assert.equal(byRule.get('frontmatter-version-matches-package')?.fixable, true);
  assert.match(
    byRule.get('frontmatter-version-matches-package')?.suggestion ?? '',
    /1\.0\.3/
  );
  assert.equal(byRule.get('frontmatter-trust-tier')?.line, 6);
  assert.equal(byRule.get('frontmatter-trust-tier')?.file, 'skills/sample-skill/SKILL.md');
});

test('reports YAML parse error line numbers', () => {
  const source = `---
name: sample-skill
name: duplicate-key
description: Test
version: 1.0.3
---

# Sample Skill
`;

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
  });

  const yamlErr = result.diagnostics.find((d) => d.rule === 'frontmatter-valid-yaml');
  assert.ok(yamlErr);
  assert.equal(yamlErr.severity, 'error');
  assert.ok(yamlErr.line >= 2);
});

test('reports structural issues: missing H1, skipped heading, empty section, trailing whitespace/newline', () => {
  const source = `---
name: sample-skill
description: Valid description.
version: 1.0.3
---

### Skipped Heading   

## Empty Section

## Next Section

Content here.`;

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
  });

  const rules = new Set(result.diagnostics.map((d) => d.rule));
  assert.ok(rules.has('structure-h1-required'));
  assert.ok(rules.has('structure-when-to-load'));
  assert.ok(rules.has('structure-constraints'));
  assert.ok(rules.has('structure-no-empty-sections'));
  assert.ok(rules.has('structure-no-trailing-whitespace'));
  assert.ok(rules.has('structure-trailing-newline'));
});

test('supports --fix for version sync, missing version, trailing whitespace, and trailing newline', () => {
  const source = [
    '---',
    'name: sample-skill',
    'description: Valid description.',
    'version: 0.9.0',
    '---',
    '',
    '# Sample Skill   ',
    '',
    '## When to load',
    '',
    'Always.',
    '',
    '## Constraints',
    '',
    'None.',
  ].join('\r\n');

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
    fix: true,
  });

  assert.ok(result.fixedContent);
  assert.ok(result.fixedCount >= 2);
  assert.equal(result.diagnostics.length, 0);
  assert.ok(result.fixedContent.includes('version: 1.0.3\r\n'));
  assert.ok(result.fixedContent.endsWith('\r\n'));
  assert.ok(!result.fixedContent.includes('# Sample Skill   '));
});

test('supports inserting missing version with --fix', () => {
  const source = `---
name: sample-skill
description: Valid description.
---

# Sample Skill

## When to load

Always.

## Constraints

None.
`;

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
    fix: true,
  });

  assert.ok(result.fixedContent?.includes('version: 1.0.3\n'));
  assert.equal(result.diagnostics.length, 0);
});

test('supports config toggleability (off, warn, error, boolean)', () => {
  const source = `---
name: sample-skill
description: Valid description.
version: 1.0.3
---

# Sample Skill

Just a body without When to load or Constraints.
`;

  const result = lintSkillSource(source, 'skills/sample-skill/SKILL.md', {
    rootDir: '.',
    packageVersion: '1.0.3',
    config: {
      rules: {
        'structure-when-to-load': 'off',
        'structure-constraints': 'error',
      },
    },
  });

  assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0].rule, 'structure-constraints');
  assert.equal(result.diagnostics[0].severity, 'error');
});

test('loads .skillslintrc.json, runs lintSkills on disk with --fix, and executes CLI', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'frakment-skills-lint-'));
  try {
    await writeFile(
      path.join(tempDir, 'package.json'),
      JSON.stringify({ name: 'test-skills', version: '2.1.0' }),
      'utf8'
    );
    await writeFile(
      path.join(tempDir, '.skillslintrc.json'),
      JSON.stringify({
        rules: {
          'structure-when-to-load': false,
          'structure-constraints': 'off',
        },
      }),
      'utf8'
    );

    const skillDir = path.join(tempDir, 'skills', 'demo-skill');
    await mkdir(skillDir, { recursive: true });
    const skillPath = path.join(skillDir, 'SKILL.md');
    await writeFile(
      skillPath,
      `---
name: demo-skill
description: Demo skill.
version: 1.0.0
---

# Demo Skill

Hello world.`,
      'utf8'
    );

    const config = await loadLintConfig(tempDir);
    const beforeFix = await lintSkills(['skills'], { rootDir: tempDir, config });
    assert.equal(beforeFix.errorCount, 1);
    assert.equal(beforeFix.warningCount, 1);

    const formatted = formatLintText(beforeFix);
    assert.match(formatted, /skills\/demo-skill\/SKILL\.md:4 error \[frontmatter-version-matches-package\]/);

    const afterFix = await lintSkills(['skills'], {
      rootDir: tempDir,
      config,
      fix: true,
    });
    assert.equal(afterFix.errorCount, 0);
    assert.equal(afterFix.warningCount, 0);
    assert.ok(afterFix.fixedCount >= 2);

    const updated = await readFile(skillPath, 'utf8');
    assert.ok(updated.includes('version: 2.1.0'));
    assert.ok(updated.endsWith('\n'));

    const cliPath = path.resolve('scripts/skills-cli.ts');
    const stdout = execFileSync(
      process.execPath,
      [cliPath, 'lint', 'skills/demo-skill/SKILL.md', '--format', 'json'],
      { cwd: tempDir, encoding: 'utf8' }
    );
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.errorCount, 0);
    assert.equal(parsed.warningCount, 0);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
