# @frakment/skills

Provider-neutral skills for AI agents that discover, inspect, and install Frakment React components.

## Skills

| Skill | Purpose |
| --- | --- |
| `frakment-usage` | Find Frakment components, read their registry source, and install them in a project. |

Read the source directly in [skills/frakment-usage/SKILL.md](./skills/frakment-usage/SKILL.md).

The skill is also available from [Frakment's hosted documentation](https://www.arrafi.dev/frakment/skills/frakment-usage/SKILL.md).

## Install

```bash
npm install @frakment/skills
```

Or use pnpm:

```bash
pnpm add @frakment/skills
```

The skill file is available at `node_modules/@frakment/skills/skills/frakment-usage/SKILL.md`.

## Development

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm check
pnpm skills lint skills/
pnpm test
pnpm pack --dry-run
```

Use Changesets for published skill updates. See the [contribution guide](https://github.com/frakment/skills/blob/main/CONTRIBUTING.md) for validation, releases, and cross-repository updates.

## License

Licensed under the [MIT License](./LICENSE).
