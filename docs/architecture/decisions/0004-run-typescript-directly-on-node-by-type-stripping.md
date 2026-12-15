---
type: adr
status: accepted
date: 2026-12-14
decision-makers: [Jarrod Rehbein]
spec: ../../specs/backfill-requirements-from-the-landed-specs.md
tags: [adr, typescript, node]
---

# Run TypeScript directly on Node by type stripping

## Context and problem statement

The product and its tooling are TypeScript. Node runs `.ts` files directly by stripping their types, with no type check, and refuses syntax that needs transforming: `enum`, runtime `namespace`, parameter properties and import aliases; it ignores `tsconfig.json`, so `paths` aliases are out, and imports need their `.ts` extension ([Node TypeScript](https://nodejs.org/api/typescript.html)). Node 22, 24 and 26 are LTS lines ([Node releases](https://nodejs.org/en/about/previous-releases)), and Claude Code plugins assume Node: every MCP example in the manifest reference runs `"command": "node"` ([Plugins manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference)). A reader who meets a TypeScript repo with no build step, and lint that bans `enum`, would expect a compiler or loader and be tempted to add one.

## Considered options

- **Node's type stripping, in erasable-only TypeScript**: chosen.
- **Compile with `tsc` before running**: rejected. It puts a build step in every edit-and-run loop, and compiled output that can drift from the source.
- **A loader such as `tsx`**: rejected. It adds a dependency, and was the slowest option tested locally.
- **Bun**: rejected. It runs `.ts` natively, but is a second runtime users would need ([Bun TypeScript](https://bun.com/docs/runtime/typescript)).
- **Single native binaries**: rejected. They mean one build per system and architecture, and Node's single executable applications are still in active development ([Node SEA](https://nodejs.org/api/single-executable-applications.html)).

## Decision outcome

Chosen option: run the source directly with Node, at the minimum version declared in `package.json`'s `engines`, writing only erasable syntax, with `tsc --noEmit` as the type check. The plugin still ships esbuild bundles, so users need nothing installed beyond Node; bundling is a packaging step, not a loader in development.

### Consequences

- Good, because there is no build or loader between an edit and a run, and no compiled output to drift.
- Good, because users and contributors need only Node.
- Bad, because `enum`, runtime `namespace`, parameter properties and `paths` aliases are unavailable, and a lint rule must refuse them.
- Reversing this later means adding a build or loader to every script and test run, and the code written to the erasable subset gains nothing from it.
