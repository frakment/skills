# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security vulnerabilities.

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/frakment/skills/security/advisories/new).

## Scope

The Markdown skills in this repository are in scope.

Skills are instructions supplied to an AI agent. Although Markdown files do not themselves grant network, terminal, or project-write permissions, their contents can influence how an agent uses the permissions provided by its host.

Review skill content and its source before enabling it. Treat instructions from untrusted or compromised skill files as untrusted input, keep agent permissions limited to the task, and do not follow instructions that request secrets, unrelated file access, or unsafe actions.

Changes to a skill or its publishing workflow can affect downstream agents. Verify the repository and release source before installing or updating skills.
