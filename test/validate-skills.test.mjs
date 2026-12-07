import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseSkillFrontmatter } from '../scripts/skill-frontmatter.ts';

async function fixture(name) {
  return readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('parses folded descriptions and validates Frakment metadata', async () => {
  const frontmatter = parseSkillFrontmatter(
    await fixture('multiline-block.md'),
    'multiline-block.md'
  );

  assert.equal(frontmatter.description, 'Supports folded YAML descriptions across lines.');
  assert.deepEqual(frontmatter.metadata, {
    'dev.frakment/trustTier': 'Community',
  });
});

test('preserves newlines in literal block descriptions', async () => {
  const frontmatter = parseSkillFrontmatter(
    await fixture('literal-block.md'),
    'literal-block.md'
  );

  assert.equal(frontmatter.description, 'First line.\nSecond line.');
});

test('preserves quoted scalar content', async () => {
  const frontmatter = parseSkillFrontmatter(
    await fixture('quoted-values.md'),
    'quoted-values.md'
  );

  assert.equal(frontmatter.description, 'Quoted: value # remains data');
  assert.equal(frontmatter.version, '1.0.2');
});

test('rejects malformed YAML instead of silently accepting partial fields', async () => {
  assert.throws(
    () => parseSkillFrontmatter(
      `---\nname: malformed\nname: duplicate\ndescription: invalid\n---\n`,
      'malformed-yaml.md'
    ),
    /invalid YAML frontmatter/
  );
});

test('rejects invalid structural fields and trust tiers', () => {
  assert.throws(
    () =>
      parseSkillFrontmatter(
        '---\nname: invalid_name\ndescription: valid\n---\n',
        'invalid-name.md'
      ),
    /invalid skill name/
  );
  assert.throws(
    () =>
      parseSkillFrontmatter(
        '---\nname: valid\n description: wrong indentation\n---\n',
        'invalid-yaml.md'
      ),
    /invalid YAML frontmatter/
  );
  assert.throws(
    () =>
      parseSkillFrontmatter(
        '---\nname: valid\ndescription: valid\nmetadata: []\n---\n',
        'invalid-metadata.md'
      ),
    /metadata must be an object/
  );
  assert.throws(
    () =>
      parseSkillFrontmatter(
        '---\nname: valid\ndescription: [not, a, string]\n---\n',
        'invalid-description.md'
      ),
    /frontmatter needs non-empty string name and description/
  );
  assert.throws(
    () =>
      parseSkillFrontmatter(
        '---\nname: valid\ndescription: valid\nmetadata:\n  dev.frakment/trustTier: Unknown\n---\n',
        'invalid-trust-tier.md'
      ),
    /invalid Frakment trust tier/
  );
});
