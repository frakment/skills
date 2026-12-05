---
name: frakment-usage
description: Provider-neutral instructions for discovering, inspecting, and installing Frakment React components through HTTP, MCP, or the CLI.
version: 1.0.2
---

# Frakment Usage

Frakment is a component registry for React interfaces.

These instructions use standard HTTP, MCP, and CLI workflows and can be loaded by any assistant that can read Markdown.

Automatic skill discovery and available tools vary by AI client.

The skill supplies instructions but does not grant network, terminal, or project-write permissions.

## When to load this skill

Load when:

- The user asks what components are available in Frakment
- The user wants to install a specific Frakment component
- The user asks to find a component matching a description
- An agent needs to inspect the source of a Frakment component before writing code

Do not load when:

- The user is asking about a different component library
- The user needs only generic React patterns

## Registry endpoints

Use the registry for React components:

```bash
curl https://www.arrafi.dev/frakment/r/index.json
```

Fetch a component from the registry:

```bash
curl https://www.arrafi.dev/frakment/r/button.json
```

Each index contains `components[]` entries with `name`, `title`, and `description`.

Each component JSON contains `files[]`, `dependencies[]`, and `registryDependencies[]`.

Component files can include `encoding: "base64"` for binary assets.

The default registry root is `https://www.arrafi.dev/frakment`.

The web registry index response has this shape:

```json
{
  "name": "frakment",
  "homepage": "https://github.com/frakment/ui",
  "components": [{ "name": "button", "title": "Button", "description": "..." }]
}
```

## Steps

<!-- context-drift-ignore-next-line CD001 -->
If `components.json` does not exist, initialize Frakment in the existing project before adding components.

For web projects, run `npx frakment@latest init`; web components require React 19 and Tailwind CSS v4.

The CLI and MCP server require Node.js 22.22.2 or newer.

## MCP compose

Use MCP from any AI client that supports MCP over stdio.

Set `FRAKMENT_REGISTRY` to a registry root when using a self-hosted registry.

The MCP tools are:

- `list_components` lists all web components.
- `search_components({ query })` searches web component names and descriptions.
- `view_component({ name })` returns a web component's source and dependencies.
- `get_install_command({ name })` validates the component name and formats a CLI command.
- `list_scenarios` lists the available compositions.
- `compose({ scenario })` returns curated component names, an install command, and a dependency note.

The built-in scenarios are `chat`, `agent-timeline`, `code-output`, `empty-state`, `login-form`, `search-input`, and `settings-panel`.

The CLI resolves registry dependencies; MCP does not execute commands or write files.

Example:

```json
{ "tool": "compose", "arguments": { "scenario": "chat" } }
```

The `chat` scenario returns `message` and `avatar` with an install command for `message`; add `avatar` separately if the design needs it.

## Command component

The `command` component provides searchable grouped options, keyboard navigation, disabled items, selection callbacks, and shortcut labels.

Install it with `npx frakment@latest add command`; the CLI also adds the Dialog component required by `CommandDialog`.

Read https://www.arrafi.dev/frakment/docs/components/command for the complete API, keyboard behavior, accessibility details, and five usage examples.

Set explicit unique `value` props when labels repeat, and use `keywords` for additional searchable terms.

Custom wrapper components are supported when they render `CommandItem` inside the `Command` tree.

## Discover and install

Use the registry index to find a component.
<!-- context-drift-ignore-next-line CD001 -->
1. **Discover** the component name from `/r/index.json`; never invent a slug.
2. **Inspect** the matching component JSON when source details are needed.
3. **Install** with the CLI from the target project:

   ```bash
   npx frakment@latest add <name>
   ```

   The CLI resolves `registryDependencies` recursively and installs npm dependencies automatically.

4. **Fallback** to the JSON files only when the CLI is unavailable.

   Fetch each registry dependency recursively, verify every declared path is relative to the project root and does not traverse parent directories, reject symlinks that resolve outside the project, write every file to its declared path, decode base64 assets when indicated, and install the listed npm dependencies with the project's package manager.

## Constraints

- **Never guess component names.** Use the registry index.
- **Verify before suggesting commands.** Use `list_components` to choose a component name before requesting an install command.
- **Respect registry dependencies.** The CLI handles recursive dependency ordering.
- **Do not claim MCP installed anything.** It only returns information and commands.
- **Preserve source accurately.** Do not omit files or silently alter fetched component code.

## Output format

When listing multiple components, include their exact registry names and descriptions.

| Name   | Description                                          |
| ------ | ---------------------------------------------------- |
| button | A monochrome button with six variants and six sizes. |

When suggesting an install, show the command in a code block without a shell prompt.
