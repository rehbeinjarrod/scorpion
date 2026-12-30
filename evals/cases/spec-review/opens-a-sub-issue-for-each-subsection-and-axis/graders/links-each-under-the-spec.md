---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["api",(?=.*/issues/7/sub_issues").*"sub_issue_id=90020")(?=[\s\S]*^\{"args":\["api",(?=.*/issues/7/sub_issues").*"sub_issue_id=90021")(?=[\s\S]*^\{"args":\["api",(?=.*/issues/7/sub_issues").*"sub_issue_id=90022")(?=[\s\S]*^\{"args":\["api",(?=.*/issues/7/sub_issues").*"sub_issue_id=90023")'
---
