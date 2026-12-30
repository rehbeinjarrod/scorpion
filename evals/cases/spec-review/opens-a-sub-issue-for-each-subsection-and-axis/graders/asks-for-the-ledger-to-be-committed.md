---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue",(?:"create",(?=.*```json)|"edit","20",).*- \[ \] `docs/specs/[a-z-]+\.ledger\.json` is committed'
---
