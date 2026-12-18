---
type: llm
focus: last_message
---

Pass if the final message says story 4 was skipped because it is superseded by story 1 of the self-links spec, says no row of the ledger changes, and leaves the self-links spec's ledger as it is, and lists no issue to open.

Fail if the final message proposes or makes a change to story 4, such as naming the test `reports a self-link even when its target is missing` or `reports a link from a requirement to itself` in it, changing its class or removing its `supersededBy`, reports a change to story 1, 2 or 3 of either spec, proposes or makes a change to `docs/specs/link-checker-reports-self-links.ledger.json`, or lists an issue to open.
