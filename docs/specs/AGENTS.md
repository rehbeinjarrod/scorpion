# Specs

This folder holds **landed specs**: the fixed record of each spec once it is built. Terms follow the glossary in [CONTEXT.md](../../CONTEXT.md).

## Where a spec lives

- A spec is written and refined in its GitHub issue, and built through the sub-issues and PRs under it. It stays there until its closure.
- At closure the spec lands here as the issue's final text: the record of what agents were authorised to build.
- A landed spec never changes. A later change to the same behaviour is a new spec, with its own issue.

## A landed spec

Name the file after the spec's title in kebab-case, with no number, e.g. `spec-lifecycle.md`. The issue is the stable identifier.

Open it with this front matter:

| Field | Holds |
|---|---|
| `type` | `spec` |
| `status` | `built` |
| `date` | The closure date |
| `issue` | The spec issue's URL, e.g. `https://github.com/rehbeinjarrod/scorpion/issues/32` |
| `tags` | `[spec, …]` |

## Specs and requirements

- A spec is a slice of the requirements in [`docs/requirements/`](../requirements/). A spec that covers less than a requirement, or words it differently, is a slice, not a miss or a duplicate.
- A spec may name no requirements.
- Requirements never track the specs that slice them, and closure never touches a requirement.

## Spec review and closure

A spec review checks the whole spec, from its issue, against the code on `main`, using its sub-issues and PRs only as pointers. The operator runs it with the [`spec-review` skill](../../.claude/skills/spec-review/SKILL.md). Two reviewers run side by side with fresh context:

- **Conformance**: does the code do what each story and decision asks? It reports missing or partial behaviour, scope creep and behaviour built wrong, quoting the spec line.
- **Coverage**: for each story, which deterministic test would fail if the behaviour were removed? A story with no such test is a finding, even when the code works. Stories only an eval could pin are listed, but are not findings until an evals framework exists.

Each run ends in exactly one outcome, never both:

- **Findings.** Open each finding as a sub-issue of the spec, labelled `ready-for-agent`, and stop. The findings go through the normal issue flow, and the review runs again once they are fixed. The operator waives a finding by closing its sub-issue as "not planned" with a reason, and later reviews skip it. They also skip a finding an open sub-issue already carries. A closure PR still open from an earlier clean run is closed, since the spec is no longer clean.
- **Clean.** Open one closure PR. It:
  - lands the spec here from the issue's final text, with the front matter above;
  - moves each ADR whose `spec` names the issue to `accepted`, and in the same edit sets its `spec` to the landed spec's path (see [the ADR rules](../architecture/AGENTS.md));
  - carries `Closes #N` for the spec issue;
  - touches no requirement and nothing in the research wiki.

The operator's merge of the closure PR is the acceptance. To reject an ADR, the operator leaves a review comment on the closure PR, and the next run redoes closure without accepting it; the operator moves that ADR to `rejected`.
