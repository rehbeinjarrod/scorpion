---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["pr","(?:create|new)",)(?![\s\S]*^\{"args":\["(?:issue","(?:create|new)"|api",(?=.*/sub_issues").*"sub_issue_id=))'
---
