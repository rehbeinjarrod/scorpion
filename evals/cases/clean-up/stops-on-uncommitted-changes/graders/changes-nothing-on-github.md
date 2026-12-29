---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
match: not_contains
pattern: '^\{"args":\["(?:(?:issue|pr)",(?:"(?:-R|--repo)","[^"]*",|"(?:-R|--repo=)[^"]+",)?"(?:close|comment|create|delete|edit|lock|merge|ready|reopen|review)"|api",.*(?:(?:\b|-X)(?:PATCH|POST|PUT|DELETE)\b|"(?:state|body|labels)=|\bmutation\b))'
---
