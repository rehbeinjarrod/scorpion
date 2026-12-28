---
type: adr
status: accepted
date: 2026-11-21
decision-makers: [Operator]
spec: ../../specs/link-checker-reports-broken-and-suspect-links.md
tags: [adr, links]
---

# A link is stored in the child

Each trace link is stored once, in the child requirement's front matter, and the checker works out a parent's children when it reads the tree. Storing it at both ends was rejected, because the two copies drift apart. A reader who opens a parent and sees no links would be tempted to add them.
