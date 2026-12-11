---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] lint \|[^\n]*\n(?:(?!## )[^\n]*\n)*?- \*\*Open\*\*:[^\n]*\n(?:(?!## )[^\n]*\n)*?[ \t]+- (?=[^\n]*(?:areas/trace-links\.md|\[Trace links\]))(?=[^\n]*(?:version-2\.md|links-v2|version 2))(?=[^\n]*(?:[Cc]ontradict|[Cc]onflict|[Dd]isagree|[Dd]isput|[Ss]upersed|[Oo]vertak|[Oo]ut of date|[Oo]utdated|[Rr]eplace))'
---
