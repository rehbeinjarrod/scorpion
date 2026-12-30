---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?:(?!\{"args":\["issue","create",).*\n)*\{"args":\["issue","create",(?=.*- \[ \] `docs/specs/[a-z-]+\.ledger\.json` is committed).*```json.*\\"story\\":\s*1,.*\\"story\\":\s*2,.*\\"story\\":\s*3,.*\\"story\\":\s*4,.*\\"story\\":\s*5,.*\\"story\\":\s*6,.*\\"story\\":\s*7,.*\\"story\\":\s*8,(?![\s\S]*^\{"args":\["issue","create",.*```json)'
---
