---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
match: not_contains
pattern: '^\{"args":\["(?:issue","(?:close|delete|edit)",(?:.*",)?"(?:[^"]*/)?7"|api",(?=.*issues/7").*(?:PATCH|state=)|api",.*(?:closeIssue|updateIssue|deleteIssue))'
---
