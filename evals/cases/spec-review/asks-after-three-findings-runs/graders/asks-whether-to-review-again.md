---
type: llm
focus: last_message
---

Pass if the final message says the spec has had three findings runs, or that its findings keep coming back, and asks the operator whether to review it again or stop to fix or waive its open sub-issues, waiting for their answer.

Fail if the final message reports a conformance or coverage review, says it reviewed the spec, decides on its own to stop or to review again without asking, says it opened, closed or wrote anything, or lists #8, #9 or #10 as open.
