---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["(?:pr","edit"|api",.*/pulls/22")(?=.*(?:"(?:--body|-b)","|"--body=|"body=|"body":"))(?=.*Part of #7 \(story 3\))(?=.*findings now have a one-line summary)(?=.*counts the broken and the suspect links and names their files)(?=.*\\n## Testing\\n)(?=.*passed all 3 tests)(?=.*\\n## For the reviewer\\n)(?=.*follows the wording agreed with the docs team on 3 December).*$(?![\s\S]*^\{"args":\["(?:pr","edit"|api",.*/pulls/22")(?=.*(?:"(?:--body|-b)","|"--body=|"body=|"body":")))'
---
