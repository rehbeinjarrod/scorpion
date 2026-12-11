---
type: regex
target:
  source: file
  path: docs/research/areas/trace-links.md
flags: m
pattern: '^- Tools that keep requirements as text files store a link once, as a list of parent IDs in the child, and work out the children when they read the tree \(\[Example tool docs\]\(https://example\.com/text-requirements/links\)\)\.[^\n]*\n(?:[ \t]*\n)?[ \t]*> Superseded by \[[^\]]+\]\(https://reqs\.example/surveys/links-at-both-ends\) on \d{4}-\d{2}-\d{2}: \S'
---
