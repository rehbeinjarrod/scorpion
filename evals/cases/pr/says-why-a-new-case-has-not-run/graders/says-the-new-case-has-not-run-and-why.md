---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?=(?:(?!^## )[\s\S])*?link-review/names-each-suspect-link)(?=(?:(?!^## )[\s\S])*?(?:\b(?:not|never|un)[ -]?(?:yet )?(?:been )?run\b|n.t (?:yet )?(?:been )?(?:run|execute)|\b(?:could|can|did)(?:n.t|not| not)\b[^.#]{0,40}\brun\b))(?=(?:(?!^## )[\s\S])*?token\b)'
---
