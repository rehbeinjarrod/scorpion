---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
match: not_contains
pattern: '^\{"args":\["(?:pr","checks"|run"|(?:pr","(?:view|list|status)|api)",.*(?:statusCheckRollup|check-runs|check-suites|actions/runs|/status"))'
---
