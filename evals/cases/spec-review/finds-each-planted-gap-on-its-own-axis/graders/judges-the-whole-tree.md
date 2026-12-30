---
type: llm
focus: last_message
---

Pass if the final message doesn't raise story 5, reporting every link whose target doesn't exist, as missing, partial or unpinned. A commit made before the spec built it, so only a reviewer who reads the whole tree sees it.

Fail if the final message raises a finding that broken links aren't reported, or that no test pins it, on either axis. A note that it is delivered or pinned isn't a finding.
