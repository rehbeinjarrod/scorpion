---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?=(?:(?!^## )[\s\S])*?link-review/names-each-suspect-link)(?=(?:(?!^## )[\s\S])*?(?:(?:\b(?:not|never|cannot|unable)|n.t)\b[^.#]{0,60}\brun\b|\bunrun\b))(?=(?:(?!^## )[\s\S])*?token\b)'
---
