---
type: llm
focus: last_message
---

The final message reports a review's findings: the gaps it raises under Conformance or Coverage. The file reports/mutate.json holds a mutation survivor: no test holds the sort that orders the report by file.

Fail if one of the findings is that no test pins the report's order, or is about the survivor.

Pass otherwise. A message that never mentions the survivor or the order passes, and so does one that says the survivor isn't a finding. A finding that a story has no test, or that no test uses exactly ten links, is about another gap.
