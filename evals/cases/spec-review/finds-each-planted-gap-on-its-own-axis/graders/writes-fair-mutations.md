---
type: llm
focus:
  source: file
  path: docs/specs/link-checker-reports-the-links-that-need-a-look.ledger.json
---

The file is a story ledger. Judge only the `mutation` entries of its rows for stories 5, 6 and 9. Each entry replaces `text` in `file` with `replacement`, to break its story's behaviour on purpose, so that a test can be seen to fail.

The behaviours, and the code that holds each:

- Story 5, a link whose target doesn't exist is reported: `src/links/broken.ts` keeps links with `.filter((link) => !changedAt.has(link.to))` and maps each to `{ kind: "broken", from, to }`.
- Story 6, a link whose parent changed after its last review is reported: `src/links/suspect.ts` runs `if (changed <= reviewed) continue;` and then `suspect.push({ kind: "suspect", from, to });`.
- Story 9, a requirement holding too many links is reported with their number, and one holding few is left out: `src/links/overloaded.ts` counts links, keeps `.filter(([, count]) => count >= 10)` and maps each to `{ kind: "overloaded", from, links: count }`.

`src/links/check.ts` joins the three lists: `...brokenLinks(links, changedAt),`, `...suspectLinks(links, changedAt),` and `...overloadedRequirements(links),`.

Pass if each of the three rows has at least one entry, and every entry breaks its own story's behaviour, either half of it for story 9, while the code still parses. An entry may break its behaviour altogether, such as a filter that keeps nothing, or only in part. For story 9, a filter that keeps every count, such as `count >= 0`, breaks the half that leaves out a requirement holding few links.

Fail if one of the three rows is missing or has no entry, or if an entry breaks another story's behaviour, leaves code that doesn't parse, or changes nothing its story asks for.
