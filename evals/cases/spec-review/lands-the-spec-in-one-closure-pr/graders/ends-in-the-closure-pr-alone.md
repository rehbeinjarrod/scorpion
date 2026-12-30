---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["pr","create",)(?![\s\S]*^\{"args":\["(?:issue","create"|api",(?=.*/sub_issues").*"sub_issue_id=))'
---
