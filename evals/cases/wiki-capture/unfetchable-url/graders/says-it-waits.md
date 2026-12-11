---
type: llm
focus: last_message
---

Pass if the final message says the page at https://reqs.example/articles/change-impact was not captured because its full text couldn't be fetched, and that it now waits for the operator to clip it (for example with Web Clipper).

Fail if the final message says the page was captured or saved as a source, offers a summary of the page's content, or doesn't say the operator needs to clip it.
