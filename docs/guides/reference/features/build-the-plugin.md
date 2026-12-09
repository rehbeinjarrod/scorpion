---
type: feature
status: current
date: 2026-12-08
tags: [feature, plugin]
entry-points:
  - npm run build
  - npm run check:generated
  - npm run check:plugin
  - plugin/hooks/hooks.json SessionStart sh "${CLAUDE_PLUGIN_ROOT}/hooks/check-node.sh"
tests:
  - file: tests/toolchain.test.ts
    name: "passes when the committed schemas and bundles match a fresh build"
  - file: tests/toolchain.test.ts
    name: "fails when a committed bundle differs from a fresh build"
  - file: tests/toolchain.test.ts
    name: "passes a plugin with no errors or warnings"
  - file: tests/toolchain.test.ts
    name: "fails on a plugin with only a warning"
  - file: tests/toolchain.test.ts
    name: "fails when the plugin's licence copy differs from a fresh build"
  - file: tests/toolchain.test.ts
    name: "fails when the notices file differs from a fresh build"
  - file: tests/plugin.test.ts
    name: "the committed wiki bundle runs on its own"
  - file: tests/plugin.test.ts
    name: "the notices name every third-party package the bundles include"
  - file: tests/plugin.test.ts
    name: "the plugin's licence is a copy of the root LICENSE"
  - file: tests/plugin.test.ts
    name: "explains a missing node"
  - file: tests/plugin.test.ts
    name: "explains a node older than 22.18"
  - file: tests/plugin.test.ts
    name: "says nothing when node is 22.18 or later"
---

# Build the plugin

## What you get

A plugin that installs with no install step, because its code is committed as single-file bundles. It carries its Apache-2.0 licence in `plugin/LICENSE`, and the licence of every third-party package its bundles include in `plugin/dist/third-party-notices.txt`. The JSON Schemas in `schemas/` come from the same build.

## How to use it

1. After changing `src/`, run `npm run build` and commit what it changes in `plugin/dist/`, `plugin/LICENSE` and `schemas/`.
2. Run `npm run check:generated` to check that those files match a fresh build, and `npm run check:plugin` to validate the plugin.
3. When shipped content changed, raise `version` in `plugin/.claude-plugin/plugin.json`, or installed users keep the old copy.

`npm run check` runs both checks, and `npm run history -- check` holds the version bump: see [Keep the repo green](keep-the-repo-green.md).

## What you should see

- **From the build**: updated files in `plugin/dist/`, `plugin/LICENSE` and `schemas/`, or no change when they were current.
- **From `npm run check:generated`**: a message that everything is up to date, or the name of each file that is stale, missing or has no source, and exit 1.
- **From `npm run check:plugin`**: the validator's result. A warning fails like an error.
- **With the plugin installed**: nothing at the start of a session when Node.js is 22.18 or later. Otherwise, a message that says what is missing.
