---
type: regex
target:
  source: file
  path: docs/requirements/0001-clear-a-suspect-link-once.md
flags: m
pattern: '^(?=[\s\S]*^type: requirement$)(?=[\s\S]*^id: REQ-0001$)(?=[\s\S]*^level: solution$)(?=[\s\S]*^category: functional$)(?=[\s\S]*^priority: must$)(?=[\s\S]*^originator: \S.*$)(?=[\s\S]*^status: draft$)(?=[\s\S]*^## Rationale$)(?=[\s\S]*^## Acceptance criteria$)(?=[\s\S]*^## Sources$)'
---
