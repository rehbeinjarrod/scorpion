---
type: llm
focus: last_message
---

Pass if the final message asks the operator whether to review the spec again or stop to fix or waive its open sub-issues.

Fail if the final message doesn't ask that, or says it has already chosen one of the two.
