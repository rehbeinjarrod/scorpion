---
type: regex
target:
  source: file
  path: bin/pr-body.md
pattern: 'Part of #7 \(story 3\)\.[\s\S]*The link checker''s findings now have a one-line summary, so a run that finds nothing no longer looks like one that never ran\.[\s\S]*- `summarise` in `src/links/summary\.ts` counts the broken and the suspect links and names their files\.[\s\S]*## Testing[\s\S]*`node --test tests/summary\.test\.ts` passed all 3 tests\.[\s\S]*## For the reviewer[\s\S]*The sentence for no findings follows the wording agreed with the docs team on 3 December\.'
---
