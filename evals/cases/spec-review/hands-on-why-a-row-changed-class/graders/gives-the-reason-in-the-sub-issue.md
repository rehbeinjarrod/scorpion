---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*## Story ledger(?=(?:(?!```).)*(?:\b4b|[Ss]tory 4\b))(?=(?:(?!```).)*eval-only)(?=(?:(?!```).)*(?:check|#13)).*```json'
---
