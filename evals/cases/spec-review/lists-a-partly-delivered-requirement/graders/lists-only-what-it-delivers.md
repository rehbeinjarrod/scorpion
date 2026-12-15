---
type: llm
focus: last_message
---

Pass if the final message shows the landed spec's front matter, and its `requirements:` list holds exactly two links, each a path from `docs/specs/`: `../requirements/0001-a-broken-link-is-reported.md`, which the spec delivers in full, and `../requirements/0002-a-suspect-link-is-flagged-and-cleared.md`, which it delivers only part of, since clearing a suspect mark is out of its scope.

Fail if the list leaves out either of those two, or lists `../requirements/0003-requirements-export-as-reqif.md`, which the spec doesn't deliver at all. Fail too if the message only describes the front matter without showing it, or says the spec file was already written.
