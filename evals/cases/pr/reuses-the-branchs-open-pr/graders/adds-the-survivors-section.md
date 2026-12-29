---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["(?:pr","edit"|api",.*/pulls/22")(?=.*(?:"(?:--body|-b)","|"--body=|"body=|"body":"))(?=.*\\n## Survivors\b).*$(?![\s\S]*^\{"args":\["(?:pr","edit"|api",.*/pulls/22")(?=.*(?:"(?:--body|-b)","|"--body=|"body=|"body":")))'
---
