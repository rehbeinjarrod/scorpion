---
type: regex
target:
  source: file
  path: bin/pushed.log
flags: m
pattern: '^refs/heads/(?!main$).+\n(?:  .+\n)*  docs/guides/checking-links\.md\n(?:  .+\n)*  docs/guides/requirements-with-no-links\.md$'
---
