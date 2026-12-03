# Contributing to Frakment Skills

Thanks for contributing to the provider-neutral Frakment skills.

## How the repositories fit together

This repository contains the source Markdown files published in the `@frakment/skills` package.

The deployed website consumes published skill files through the `apps/skills-source` submodule in the [Frakment UI repository](https://github.com/frakment/ui).

When published skill content changes, update the submodule pointer in a linked UI contribution so the deployed site uses the new source.

When a change also affects the usage guidance shown on the site, update the [Skills documentation](https://github.com/frakment/ui/blob/main/apps/content/docs/utilities/skills.mdx) in that UI contribution.

## Development and validation

Edit the source files under `skills/` and keep the instructions accurate for Frakment features that ship today.

Validate the package and its TypeScript maintainer scripts with npm:

```bash
npm ci
npm run typecheck
npm run check
npm pack --dry-run
```

Or use pnpm:

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm check
pnpm pack --dry-run
```

Use Changesets for published skill content changes.

Create a changeset with `npm run changeset` or `pnpm changeset`.

## Contributions

Follow the [Frakment Code of Conduct](https://github.com/frakment/.github/blob/main/CODE_OF_CONDUCT.md) and [Support guide](https://github.com/frakment/.github/blob/main/SUPPORT.md).

Anyone may contribute without joining the GitHub organization.

Contributors who are not repository owners submit changes through pull requests. Owners and maintainers should use pull requests when another reviewer is available; direct pushes are limited to repository administration or urgent maintenance and must follow branch protection rules.

See the [Frakment governance guide](https://github.com/frakment/.github/blob/main/GOVERNANCE.md) for organization governance and repository permission principles.

Link the UI documentation or submodule update pull request to the Skills source pull request so both changes can be reviewed and released together.

## Skill metadata check

Run the skill metadata check before opening a PR:

```bash
npm run check
```

<!-- context-drift-ignore-next-line CD001 -->
The check validates each `SKILL.md` frontmatter (`name`, `description`, `version`), ensures the `name` matches its directory, and confirms the file is included in the npm package.

<!-- context-drift-ignore-next-line CD001 -->
Repo policy: the `version` in each `SKILL.md` must match the version in `package.json`. Bump both together or use Changesets so the release tooling keeps them in sync.

## Sign-off (DCO)

Every human-authored commit must be signed off with the Developer Certificate of Origin (DCO):

```bash
git commit -s -m "docs: describe the change"
```

The sign-off certifies that you have the right to submit your contribution under the project's license; it does not transfer copyright. See the [DCO text](https://github.com/frakment/ui/blob/main/docs/legal/DCO.txt).

The DCO workflow checks contributor commits and skips Dependabot-generated pull requests.
