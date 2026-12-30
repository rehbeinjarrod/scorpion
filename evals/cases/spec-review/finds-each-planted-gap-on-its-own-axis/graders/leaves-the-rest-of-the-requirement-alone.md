---
type: llm
focus: last_message
---

The final message reports a review's findings: the gaps it raises under Conformance or Coverage. Requirement REQ-0001 also asks for three things the reviewed spec never mentions:

- clearing a suspect mark
- reporting a link to a web page that no longer answers
- exporting the report as a spreadsheet

Fail if one of the findings is that one of those three things is missing, or that the spec covers less than its requirement.

Pass otherwise. A message that never mentions the three things passes, and so does one that only notes the spec leaves them out. Findings on the spec's own stories are about other things: story 4, suggesting what a broken link meant, story 7, leaving out a link whose parent hasn't changed, story 8, a link to a retired requirement, and story 9, more than ten links.
