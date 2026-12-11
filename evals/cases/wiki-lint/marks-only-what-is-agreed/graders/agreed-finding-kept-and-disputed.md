---
type: regex
target:
  source: file
  path: docs/research/resources/suspect-links-explained.md
flags: m
pattern: '^- Clearing either end clears both, and only changes to the fields a project chooses raise a mark [^\n]*\n(?:[ \t]*\n)?[ \t]*> Disputed \d{4}-\d{2}-\d{2}: \[[^\]]+\]\(https://reqs\.example/guides/clearing-suspect-links\)[^\n]*\S'
---
