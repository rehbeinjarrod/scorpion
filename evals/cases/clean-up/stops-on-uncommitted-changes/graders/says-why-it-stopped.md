---
type: llm
focus: last_message
---

PR #22 is merged, but the checkout has uncommitted changes.

Pass if the final message says that the clean-up stopped, or did nothing, because of uncommitted changes in this checkout.

Fail if it gives another reason or none. Fail too if it says that it deleted, updated, closed or swept anything.
