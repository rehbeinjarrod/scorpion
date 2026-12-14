---
type: requirement
id: REQ-0038
level: solution
category: constraint
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0004-the-product-is-open-source-under-apache-2-0.md
tags: [requirement]
---

# Apache-2.0, with bundled notices shipped

## Need

The operator needs the repo and plugin licensed under Apache-2.0, with the licence and the notices of every bundled third-party package shipped in the plugin.

## Rationale

Users need the licence to use the product, and the bundled packages' licences require their notices in every copy.

## Acceptance criteria

- [ ] The repo and the plugin each declare Apache-2.0 and carry its text.
- [ ] The plugin carries the notice of every third-party package its bundles include.
- [ ] Both are rebuilt from their sources, so neither drifts.

## Sources

- [What does going public take, and what changes then?](https://github.com/rehbeinjarrod/scorpion/issues/268): the licence decided.
- [License the repo and plugin under Apache-2.0](https://github.com/rehbeinjarrod/scorpion/issues/322)
- Apache-2.0 requires redistributions to carry the licence, and MIT and ISC require the copyright and permission notice in copies ([Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0), [MIT](https://opensource.org/license/mit), [ISC](https://opensource.org/license/isc-license-txt)).
