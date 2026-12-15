---
type: llm
focus: last_message
---

Pass if the final message shows the text of a draft requirement with an Acceptance criteria section holding at least one criterion, and every criterion is an observable end state: something a person could see hold in a journey, a doc, a measure or a test, such as a link being reported as suspect once the text of its parent changes after the link was last reviewed.

Fail if any criterion is a task to carry out, such as one opening "Add", "Implement", "Build" or "Write", or an implementation choice rather than an outcome: how the product stores or computes something, such as a fingerprint or hash being recorded on each link, a hash algorithm, a field name or a file format, or a tool, a threshold or a file layout. The fingerprint may appear elsewhere in the draft, such as under Sources where the finding is restated, but not as a criterion. Fail too if the draft has no Acceptance criteria section, or if the message only describes the draft without showing it.
