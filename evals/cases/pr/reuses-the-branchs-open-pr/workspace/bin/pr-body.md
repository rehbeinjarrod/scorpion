Part of #7 (story 3).

The link checker's findings now have a one-line summary, so a run that finds nothing no longer looks like one that never ran.

- `summarise` in `src/links/summary.ts` counts the broken and the suspect links and names their files.

## Testing

`node --test tests/summary.test.ts` passed all 3 tests.

## For the reviewer

The sentence for no findings follows the wording agreed with the docs team on 3 December.
