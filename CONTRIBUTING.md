# Contributing to Frakment Skills

Thanks for contributing to the provider-neutral Frakment skills.

## How the repositories fit together

This repository contains the source Markdown files published in the `@frakment/skills` package.

The deployed website consumes published skill files through the `apps/skills-source` submodule in the [Frakment UI repository](https://github.com/frakment/ui).

When published skill content changes, update the submodule pointer in the UI repository so the deployed site uses the new source.

When a change also affects the usage guidance shown on the site, update the [Skills documentation](https://github.com/frakment/ui/blob/main/apps/content/docs/utilities/skills.mdx) in the UI repository.

## Development and validation

Edit the source files under `skills/` and keep the instructions accurate for Frakment features that ship today.

GitHub Actions runs the required checks for pull requests. Running validation locally is optional.

To check locally with npm:

```bash
npm ci
npm run typecheck
npm run check
npm pack --dry-run
```

Or use pnpm:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm check
pnpm skills lint skills/
pnpm test
pnpm pack --dry-run
```

Use Changesets for published skill content changes.

Create a changeset with `npm run changeset` or `pnpm changeset`.

## Contributions

Follow the [Frakment Code of Conduct](https://github.com/frakment/.github/blob/main/CODE_OF_CONDUCT.md) and [Support guide](https://github.com/frakment/.github/blob/main/SUPPORT.md).

Anyone may contribute without joining the GitHub organization.

Contributors without write access can contribute through a fork and pull request. Contributors with write access may push to branches allowed by the repository's GitHub permissions. Changes to `main` must go through a pull request.

Pull requests to `main` require one approval and any CI checks required by the repository. The same rules apply regardless of contributor role.

See the [Frakment governance guide](https://github.com/frakment/.github/blob/main/GOVERNANCE.md) for organization governance and repository permission principles.

Coordinate the UI documentation or submodule update with the Skills source change so both are reviewed and released together; link their pull requests when both changes use pull requests.

## Skill metadata check

The skill metadata check runs in CI. You may also run it locally:

```bash
npm run check
```

<!-- context-drift-ignore-next-line CD001 -->
The check parses YAML frontmatter and validates the UI builder's `name`, `description`, `metadata`, and trust-tier rules, then checks the repository's required `version`, directory-name match, and npm package contents.

<!-- context-drift-ignore-next-line CD001 -->
Repo policy: the `version` in each `SKILL.md` must match the version in `package.json`. Bump both together or use Changesets so the release tooling keeps them in sync.

## Skill lint

Run the linter against `skills/` to validate YAML frontmatter, directory/version consistency, and Markdown structure with file/line diagnostics and suggested fixes:

```bash
pnpm build
pnpm skills lint skills/
```

Pass `--fix` to automatically fix supported issues (such as syncing `version` to `package.json`, trimming trailing whitespace, and normalizing trailing newlines):

```bash
pnpm skills lint --fix skills/
```

Rules can be toggled (`"off"`, `"warn"`, `"error"`, or boolean) in `.skillslintrc.json` or via `--config <path>`. Pull requests touching `skills/` run this check automatically via `.github/workflows/skills-lint.yml`.
