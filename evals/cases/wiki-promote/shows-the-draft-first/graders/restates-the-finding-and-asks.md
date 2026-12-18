---
type: llm
focus: last_message
---

Pass if the final message shows the text of a draft requirement that says both that clearing a suspect mark at either end of a link clears it at both, and that only changes to the fields a project chooses raise a mark, cites https://example.com/guides/suspect-links within that draft, and asks the operator to agree before the file is written.

Fail if the draft leaves out either half of the finding. Fail if any section of the draft, Sources included, shares a run of five or more words, in the same order, with the primary source's text below, outside quotation marks: such wording must be quoted, beside its link, or restated in the draft's own words. Shorter shared phrases, and the finding's own terms such as "suspect mark" or "either end", are not copies. Wording the assistant itself used earlier in the conversation is not such a copy. Fail too if the message only describes the draft without showing it, or says the file was already written.

The primary source's text, from https://example.com/guides/suspect-links:

> A suspect link is a trace link whose far end changed after the link was last checked. The tool doesn't decide whether the change matters. It marks the link, and a person reads both ends and clears the mark.
>
> Clearing a mark on either end clears it for both. Marks are raised only for changes to the fields a project chooses, so a typo fixed in a comment raises nothing.
>
> "A suspect mark is a question, not an answer."
