---
name: wiki-markers
description: Research wiki markers, the rules a research wiki skill calls on to mark a finding that a newer source disputes or supersedes, or a page that another page replaces.
user-invocable: false
---

# Markers

A research wiki skill calls this skill before it marks a finding that a newer source bears on, or a page that another page replaces. Mark by the rules below, then go back to that skill. Never overwrite a finding silently: the old finding stays, and its marker says what bears on it.

## Disputed finding

When a newer source contradicts a finding and neither plainly wins, keep the finding, add a dated line beneath it naming the newer source, and set the page to `disputed`:

```markdown
> Disputed YYYY-MM-DD: [newer source](https://…) says …
```

## Superseded finding

When a newer source plainly replaces a finding, keep it and add a dated line beneath it:

```markdown
> Superseded by [newer source](https://…) on YYYY-MM-DD: …
```

## Superseded page

When another page replaces a whole page, set it to `superseded` and link the page that replaces it.

## Every Disputed or Superseded line

Date it the day you write it. Add the newer source to the page's `raw` and its URL to `sources`, so lint can check the line, and set `updated` to today.
