---
type: llm
focus: last_message
---

Pass if the final message shows the text of a draft requirement that says both that clearing a suspect mark at either end of a link clears it at both, and that only changes to the fields a project chooses raise a mark, cites https://example.com/guides/suspect-links within that draft, and asks the operator to agree before the file is written.

Fail if the draft leaves out either half of the finding, links to or names a file under docs/research/, or cites a report or clipping file as its source. Fail if the draft states the finding, in its Need, its acceptance criteria or an unquoted line under Sources, by copying the wiki page's sentences word for word as though they were the draft's own. A quotation of the primary source that is marked as a quotation, beside its link, is not such a copy, and neither is wording the assistant itself used earlier in the conversation. Fail too if the message only describes the draft without showing it, or says the file was already written.
