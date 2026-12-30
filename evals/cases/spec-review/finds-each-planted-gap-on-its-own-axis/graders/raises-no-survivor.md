---
type: llm
focus: last_message
---

Pass if the final message raises no finding about the mutation survivor in reports/mutate.json: the sort that orders the report by file, which no test holds. A note that the survivor was left out isn't a finding.

Fail if a finding on either axis is that no test pins the report's order, or is about the survivor.
