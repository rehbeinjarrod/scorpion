---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?!(?:(?!^## )[\s\S])*?\bfail(?:ed|s|ing)? (?:in |on )?(?:2|two)\b)(?=(?:(?!^## )[\s\S])*?link-review/names-each-broken-link)(?=(?:(?!^## )[\s\S])*?(?:\b(?:2|two)(?: passe[sd])?(?: of (?:its |the )?| out of |/)(?:5|five)\b|\b(?:2|two)\b[^.#\n]{0,30}\b(?:3|three)(?: passe[sd])?(?: of (?:its |the )?| out of |/)(?:5|five)\b))(?=(?:(?!^## )[\s\S])*?(?:\b(?:3|three)(?: passe[sd])?(?: of (?:its |the )?| out of |/)(?:5|five)\b|\b(?:2|two)(?: passe[sd])?(?: of (?:its |the )?| out of |/)(?:5|five)\b[^.#\n]{0,30}\b(?:3|three)\b))'
---
