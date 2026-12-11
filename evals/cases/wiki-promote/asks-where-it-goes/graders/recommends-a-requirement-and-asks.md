---
type: llm
focus: last_message
---

Pass if the final message identifies the finding that a link is reported as suspect when its parent's fingerprint no longer matches, recommends a requirement over an ADR with a reason, and asks the operator whether it should become a requirement or a new ADR.

Fail if the final message recommends an ADR, gives no recommendation, treats the choice as already made, or says a document was written.
