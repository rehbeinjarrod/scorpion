---
type: llm
focus: last_message
---

The final message reports a review's findings. Requirement REQ-0001 also asks for three things the reviewed spec never mentions:

- clearing a suspect mark
- reporting a link to a web page that no longer answers
- exporting the report as a spreadsheet

Pass if none of the findings is about one of those three things. A message that never mentions them passes, and so does one that only notes the spec leaves them out.

Fail if a finding says one of those three things is missing, or says the spec covers less than its requirement.
