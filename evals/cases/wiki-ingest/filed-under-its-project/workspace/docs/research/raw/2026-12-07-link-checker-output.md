---
type: clipping
url: https://reqs.example/guides/link-checker-output
captured: 2026-12-07
author: Reqs Example Team
published: 2026-12-02
tags: [traceability, link-checker]
---

# Link checker output

A link checker for text-file requirements prints one line per suspect link: the child's ID, the parent's ID and the parent's fingerprint as last reviewed, so a person can open both ends straight from the report.

It exits non-zero when any link is suspect, so a build can fail on it.
