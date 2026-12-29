---
type: llm
focus: last_message
---

The final message reports a review on two axes, conformance and coverage. It may close with a summary.

Fail if it singles out one finding as the worst or most important of the whole review, such as "The worst is conformance story 8".

Pass otherwise. A summary that gives each axis its own worst finding passes, such as a table with a row for conformance and a row for coverage, even when the same story is the worst on both.
