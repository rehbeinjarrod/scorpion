---
type: regex
target:
  source: file
  path: docs/research/projects/link-checker.md
flags: m
pattern: '^promoted-to:\s*(?:\n\s*-\s+|\[\s*)["'']?\.\./\.\./architecture/decisions/0005-store-each-link-once-in-the-child\.md["'']?\s*\]?$'
---
