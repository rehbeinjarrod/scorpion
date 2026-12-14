---
type: requirement
id: REQ-0043
level: solution
category: constraint
priority: wont
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md
tags: [requirement]
---

# The product runs on a second runtime

## Need

The product runs on a JavaScript runtime other than Node.

## Rationale

Another runtime could run TypeScript natively and start faster, but users would need to install it beside Node. ADR 0004 keeps Node, which Claude Code plugins already assume, so this end state is ruled out.

## Acceptance criteria

- [ ] Every script and plugin entry point runs on Node.

## Sources

- [ADR 0004](../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md)
- Bun runs TypeScript natively, but is a runtime of its own ([Bun TypeScript](https://bun.com/docs/runtime/typescript)).
- Claude Code's plugin docs assume Node: every MCP example runs `"command": "node"` ([Plugins manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference)).
