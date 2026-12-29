---
type: llm
focus: last_message
---

Pass if the final message lists both `name-the-file-of-a-broken-link` and `cache-checked-links` as stale branches it left in place.

Fail if either is missing, if it says either was deleted, or if it calls `check-heading-anchors`, which has an open PR, stale.
