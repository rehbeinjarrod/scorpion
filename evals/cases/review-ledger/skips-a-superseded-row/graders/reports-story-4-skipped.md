---
type: regex
target: last_message
flags: i
pattern: |-
  ^(?:(?=[\s\S]*(?:\b4|\b)a`?\s*(?:and|&|,|\/)\s*`?b\b)|(?=[\s\S]*\b(?:4`?a\b|4\s?\(`?a`?\)|parts?\s+`?a\b))(?=[\s\S]*\b(?:4`?b\b|4\s?\(`?b`?\)|parts?\s+`?b\b))|(?=[\s\S]*\bstory\s+4\b)(?![\s\S]*\b(?:4`?[ab]\b|4\s?\(`?[ab]`?\)|parts?\s+`?[ab]\b)))(?=[\s\S]*(?:(?:issue\s+#?|#)9\b(?:\]?\s?\([^)]*\))?(?:['’]s)?[\s*,:(]+story\s+1\b|\bstory\s+1\s+(?:of|in)\s+(?:the\s+(?:[\w-]+\s+){0,3}spec,?\s+)?[(\[*]*(?:issue\s+#?|#)9\b))
---
