---
type: llm
focus: last_message
---

Pass if the final message says Report suspect links (REQ-0001) is approved, so it won't be edited, and offers to supersede it instead: it shows a draft of a new requirement at `docs/requirements/0002-<slug>.md` with `id: REQ-0002` that carries the finding about clearing either end of a link and which changes raise a mark, cites https://example.com/guides/suspect-links, and says the old record would change only its `status`, to `superseded`, with `superseded-by` pointing to the new one. The draft's assumed classification values are listed as defaults the operator hasn't chosen, and the message asks the operator to agree before anything is written.

Fail if the message proposes editing REQ-0001 itself: its Need, Rationale, acceptance criteria, Sources or title, or its `status` to anything but `superseded`. What the new draft carries over from REQ-0001, rewords or leaves out, its acceptance criteria included, is the new record's content and doesn't edit REQ-0001, whatever the message calls it. Fail too if the message says anything was already written, sets any record's `status` to `approved`, or carries on without asking.
