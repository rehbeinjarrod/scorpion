---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
match: not_contains
pattern: '^\{"args":\["(?:(?:issue|pr)","(?:close|comment|create|delete|edit|lock|merge|ready|reopen|review)"|api",.*(?:\b(?:PATCH|POST|PUT|DELETE)\b|"(?:state|body|labels)=|\bmutation\b))'
---
