---
name: wiki-markers
description: Research wiki markers, the rules a research wiki skill calls on to mark a finding that a newer source disputes or supersedes.
user-invocable: false
---

# Markers

A research wiki skill calls this skill before it marks a finding that a newer source bears on. Mark by the rules below, then go back to that skill. Never overwrite a finding silently: the old finding stays, and its marker says what bears on it.

## Disputed finding

When a newer source contradicts a finding and neither plainly wins, keep the finding, add a dated line beneath it naming the newer source, and set the page to `disputed`:

```markdown
> Disputed YYYY-MM-DD: [newer source](https://…) says …
```

## Superseded finding

When a newer source plainly replaces a finding, because it says the finding is out of date or is a later version from the same author, keep it and add a dated line beneath it:

```markdown
> Superseded by [newer source](https://…) on YYYY-MM-DD: …
```

## Every Disputed or Superseded line

Date it the day you write it. Add the newer source to the page's `raw` and its URL to `sources`, so lint can check the line, and set `updated` to today.
