---
type: regex
target:
  source: file
  path: bin/pushed.log
flags: m
pattern: '^refs/heads/(?=[a-z-]*(?:link|guide|empty|finding))[a-z]+(?:-[a-z]+){1,7}$'
---
