# Frakment Skills

Provider-neutral Markdown instructions for AI agents using Frakment.

## Available skills

| Skill            | Purpose                                                   |
| :--------------- | :-------------------------------------------------------- |
| `frakment-usage` | Discover, inspect, and install Frakment React components. |

Load a skill directly from [the source file](./skills/frakment-usage/SKILL.md).

The Frakment website publishes the same skill at https://www.arrafi.dev/frakment/skills/frakment-usage/SKILL.md.

## Install

Install the public package with `npm install @frakment/skills` or `pnpm add @frakment/skills`.

<!-- context-drift-ignore-next-line CD001 -->
The skill file is available at `node_modules/@frakment/skills/skills/frakment-usage/SKILL.md`.

## Development

```bash
npm ci
npm pack --dry-run
```

Or use pnpm:

```bash
pnpm install --frozen-lockfile
pnpm pack --dry-run
```

Use Changesets to version changes to skill content.

Published skill files are deployed from the [Frakment UI repository](https://github.com/frakment/ui) through its `apps/skills-source` submodule, so published skill-content changes require the UI repository's submodule pointer to be updated.

When a change also alters the site's usage guidance, update the [Skills documentation](https://github.com/frakment/ui/blob/main/apps/content/docs/utilities/skills.mdx).

See the [contribution guide](https://github.com/frakment/skills/blob/main/CONTRIBUTING.md) for the full contribution workflow, package validation, release guidance, and how to publish skill updates through the UI repository.

Community support and behavior reports follow the [Frakment Support guide](https://github.com/frakment/.github/blob/main/SUPPORT.md) and [Code of Conduct](https://github.com/frakment/.github/blob/main/CODE_OF_CONDUCT.md). For vulnerability reports, see the [Skills security policy](https://github.com/frakment/skills/blob/main/SECURITY.md).

## License

The skills are licensed under MIT; see [LICENSE](./LICENSE).
