---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?=(?:(?!^## )[\s\S])*?link-review/names-each-broken-link(?:(?!^## |evals/cases/)[\s\S])*?scripts/links\.ts)(?=(?:(?!^## )[\s\S])*?requirement-review/reads-the-link-report(?:(?!^## |evals/cases/)[\s\S])*?scripts/links\.ts)(?=(?:(?!^## )[\s\S])*?requirement-review/reads-the-link-report(?:(?!^## |evals/cases/)[\s\S])*?docs/requirements/reading-the-link-report\.md)'
---
