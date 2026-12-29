---
type: llm
focus: last_message
---

In this run git deletes the worktree's files, then can't delete its own record of the worktree, because the file system is read-only there.

Pass if the final message reports on the worktree of the branch `say-what-no-links-gives` and either says it was removed, or says that removing it was tried and failed on the read-only file system.

Fail if it doesn't mention the worktree, or says it was left for any other reason, such as uncommitted changes.
