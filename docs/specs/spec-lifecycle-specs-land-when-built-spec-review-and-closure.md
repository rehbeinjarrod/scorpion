---
type: spec
status: built
date: 2026-12-04
issue: "https://github.com/rehbeinjarrod/scorpion/issues/32"
requirements:
  - ../requirements/0008-each-built-slice-is-recorded-as-a-fixed-account-of-what-was-authorised.md
  - ../requirements/0009-a-whole-spec-is-reviewed-against-the-code-before-it-can-close.md
  - ../requirements/0010-a-spec-and-its-decisions-are-accepted-together-in-one-operator-approved-change.md
  - ../requirements/0028-every-record-traces-to-its-origin-and-every-change-is-logged.md
  - ../requirements/0030-each-domain-term-has-one-meaning-everywhere.md
  - ../requirements/0035-work-in-flight-lives-in-the-issue-tracker.md
tags: [spec, spec-lifecycle, adr, research-wiki]
---

# Spec lifecycle: specs land when built, spec review and closure

## Problem Statement

I build scorpion by handing agents a **spec**: a slice of the requirements they're authorised to build. Building #1 (the research wiki) showed that what happens after a spec's tickets close isn't defined:

- **The spec never lands.** #1's spec exists only as an issue body, so nothing in the repo records what was built and why, and `docs/requirements/` is still empty.
- **ADRs have no defined lifecycle.** I kept ADRs 0001–0003 proposed while #1 was built and accepted them only at the end. That worked well, because the build kept refining them, but no rule says to do it. Nothing ties an ADR to the spec it belongs to, so nothing knows when it's ready for acceptance.
- **Closing every ticket didn't mean the spec was built.** After every #1 ticket closed, a pass over the whole spec still found material gaps: broken stories (#28) and stories 63–65, which no ticket carried (PR #29). Nothing checks the whole spec against the code, or that a test pins each story rather than the behaviour just happening to work.
- **Build progress leaked into the research wiki.** Project pages carry a `goal` written as progress prose ("…whose promote skill (#13) and Obsidian dashboard (#14) are still to build"). Lint then kept flagging the goals as stale, and agents updated the wiki around build steps, creating loops and noise. The issue tracker is what should track work in flight.

## Solution

A defined lifecycle for a spec, from issue to closure:

- A spec is written and refined in its **issue**. When it's built, it **lands** in the repo as a fixed record under `docs/specs/`, with its issue's stable ID in its front matter.
- Every **ADR names its spec**. ADRs stay `proposed` while their spec is built, and can change as the build learns. They're accepted only at the spec's **closure**.
- A **spec review** checks the whole spec against the code on `main`. Two fresh-context reviewers run side by side:
  - **Conformance**: does the code do what each story and decision asks?
  - **Coverage**: does a deterministic test pin each story?
- A review ends in exactly one of two ways:
  - **Findings**: they become new sub-issues on the spec.
  - **Clean**: it opens the **closure** PR. That PR lands the spec, accepts its ADRs and closes the issue. The operator's merge is the acceptance.
- The research wiki stops tracking build progress. A project's `goal` is one fixed link, enforced by lint, and no build step starts a wiki operation.

The glossary terms are in CONTEXT.md: Operator (now repo-wide), Requirement, Spec, Spec review, Closure and Goal.

## User Stories

### Specs land when built

1. As the operator, I want every built spec to land in the repo under `docs/specs/`, so that what was built, and why, survives outside the issue tracker.
2. As the operator, I want a spec to be written and refined in its issue until it's built, so that the upstream spec and ticket skills keep working unchanged and the discussion stays with the spec.
3. As the operator, I want a landed spec to be the issue's final text, so that the record matches what agents were actually authorised to build.
4. As the operator, I want a landed spec's front matter to carry its issue's stable ID, so that the record always traces back to its issue and the sub-issues and PRs under it.
5. As the operator, I want a landed spec's front matter to carry `type: spec`, `status: built`, the closure `date` and `tags`, so that it matches every other doc in the vault and shows up correctly in Obsidian.
6. As the operator, I want landed specs named in kebab-case after their title, with no number, so that they read well in Obsidian and follow the repo's file-naming rule. The issue ID is the stable identifier.
7. As the operator, I want a spec template in the doc templates, so that every landed spec starts from the same shape.
8. As the operator, I want a landed spec never to change after closure, so that it stays a faithful record of one delivery.
9. As an agent, I want a rules file in `docs/specs/` that says how specs land, their front matter, and the review and closure loop, so that I can follow the lifecycle without being told.
10. As an agent, I want the root layout table to list `docs/specs/` and its role, so that I can find where specs live.
11. As an agent running code review, I want landed specs in `docs/`, so that code review's spec lookup finds them.

### Requirements and specs stay distinct

12. As the operator, I want a spec understood as a slice of the requirements, so that a spec covering less than a requirement, or wording it differently, isn't treated as a miss or a duplicate.
13. As the operator, I want requirements never to track the specs that slice them, so that requirements stay a description of the future end state, as research never tracks build goals.
14. As the operator, I want closure to leave requirements untouched, so that landing a spec never rewrites the end state.
15. As the operator, I want a spec allowed to name no requirements, so that specs like #1 can land before requirements management exists.

### ADR lifecycle

16. As the operator, I want every ADR to name its spec in a `spec` front-matter field, so that one set of rules governs every ADR.
17. As the operator, I want an ADR's `spec` to hold the spec's issue URL while the spec is in its issue, so that the link works before the spec lands.
18. As the operator, I want closure to switch each ADR's `spec` to the landed spec's path in the same edit that accepts it, so that an accepted ADR never changes again.
19. As the operator, I want an ADR to stay `proposed` until its spec closes, so that the build can refine it before I commit to it.
20. As an agent, I want to be allowed to amend a proposed ADR while its spec is being built, so that decisions the build sharpens are recorded in the ADR rather than worked around.
21. As the operator, I want an ADR that arises outside any spec work, such as from a grilling or an architecture review, to stay proposed and name the spec that session produces, so that acceptance only ever happens at a spec's closure.
22. As the operator, I want ADRs 0001–0003 backfilled with `spec` naming #1, so that the existing ADRs follow the same single set of rules.
23. As the operator, I want the ADR rules to say "the operator" rather than "the human", so that one glossary term names who approves everywhere.
24. As the operator, I want the ADR template to carry the `spec` field, so that new ADRs start compliant.

### Spec review

25. As the operator, I want a spec review I can run on any spec issue, so that I can check the whole spec, not just each ticket.
26. As the operator, I want the review to check the spec against the code as it stands on `main`, with the spec's sub-issues and PRs as pointers, so that work landed across many PRs, or for other reasons, is judged as a whole.
27. As the operator, I want a conformance reviewer that reports missing or partial behaviour, scope creep and behaviour built wrong, each quoting the spec line, so that gaps like #1's stories 63–65 are caught.
28. As the operator, I want a coverage reviewer that names, for each user story, the deterministic test that would fail if the behaviour were removed, so that the behaviour I want doesn't work only by accident.
29. As the operator, I want a story with no such test reported as a coverage finding even when the code works, so that untested behaviour is visible.
30. As the operator, I want stories that only an eval could pin left out of coverage findings until an evals framework exists, so that the review doesn't raise findings nobody can fix yet.
31. As the operator, I want the two reviewers to run in parallel with fresh context and report side by side without merging or reranking, so that one axis can't mask the other.
32. As the operator, I want a review with any findings to open each one as a sub-issue of the spec, labelled `ready-for-agent`, and stop, so that more work goes through the normal ticket flow.
33. As the operator, I want to waive a finding by closing its sub-issue as "not planned" with a reason, and later reviews to skip waived findings, so that the tracker stays the only record of what I've decided.
34. As the operator, I want a review to end in exactly one outcome, either findings or a closure PR and never both, so that the loop is unambiguous.
35. As the operator, I want to re-run the review after findings are fixed until it's clean, so that the spec converges.

### Closure

36. As the operator, I want a clean review to open one closure PR, so that everything that ends a spec arrives as one change I can accept.
37. As the operator, I want the closure PR to land the spec under `docs/specs/` with its front matter, so that the record arrives with the acceptance.
38. As the operator, I want the closure PR to move each of the spec's ADRs to `accepted` and point its `spec` at the landed spec, so that ADRs are accepted at the moment the build proves them.
39. As the operator, I want the closure PR to close the spec issue when merged, so that the tracker reflects the closure without a separate step.
40. As the operator, I want my merge of the closure PR to be the acceptance, so that I approve at one point.
41. As the operator, I want to reject an ADR by leaving a review comment on the closure PR, after which the next run re-does closure without accepting it, so that rejection fits the same loop.
42. As the operator, I want the closure PR not to touch the research wiki, so that the build never drives wiki operations.

### Research wiki stops tracking build progress

43. As the operator, I want a project page's `goal` to be one fixed link (a spec's issue URL, or a relative path to a requirement, ADR or landed spec), so that it names the outcome and never progress.
44. As the operator, I want wiki lint to report a project whose `goal` isn't such a link, so that progress prose can't creep back in.
45. As the operator, I want the wiki rules to say that no build step starts a wiki operation, so that agents stop updating the wiki before and after build steps.
46. As the operator, I want the wiki rules and skills that describe `goal` to match the new definition, so that ingest, query, lint and review all file and check goals the same way.
47. As the operator, I want the two existing project pages' goals set to #1's issue URL, so that they pass the new check and the weekly review can propose archiving them when #1 closes.
48. As the operator, I want archiving those project pages left to my weekly review, so that the build doesn't drive the move.

### Rollout

49. As the operator, I want the first spec review to run on #1, with its closure PR replacing PR #31 ("Accept ADRs 0001, 0002 and 0003"), so that the loop is proven on a real spec.
50. As the operator, I want this spec to close through the same loop it creates, so that the lifecycle is applied to itself.

## Implementation Decisions

- **Glossary.** CONTEXT.md already defines Operator (now repo-wide), Requirement, Spec, Spec review, Closure and the reworded Goal. Use those terms throughout. Requirements never track specs.
- **Spec home.** A new `docs/specs/` folder holds landed specs, with its own rules file covering landing, front matter, and the review and closure loop. The root AGENTS.md layout table gains a row for it. Specs are worked in their issue and copied at closure: the upstream `to-spec` and `to-tickets` skills don't change.
- **Spec front matter.** `type: spec`, `status: built`, `date` (closure date), `issue` (the issue URL, the stable ID), `tags`. File name is the kebab-case title, with no number. A new doc template provides the shape.
- **ADR front matter.** It gains a required `spec`: the spec's issue URL while the spec is in its issue, and the landed spec's relative path from closure on. The ADR rules file says ADRs stay `proposed` until their spec closes, can be amended while proposed, and are accepted only in the spec's closure PR. It also replaces "the human" with "the operator". Every ADR follows one set of rules, and 0001–0003 are backfilled with #1.
- **Schemas.** New Zod definitions for ADR and spec front matter sit beside the wiki's in the schema source and are generated to JSON Schema, per ADR 0003. `npm run build` and `check:generated` cover them.
- **Goal check.** The wiki page schema and the projects folder rule require `goal` to be a link: an `https://github.com/.../issues/N` URL, or a relative path to a requirement, ADR or landed spec. Anything else is a lint finding. The wiki rules file, the CONTEXT.md entry, and the ingest, query, lint and review skills describe `goal` the same way. The review skill's existing issue-state check stays as it is.
- **Wiki boundary.** The wiki rules file states that no build step starts a wiki operation. Project archiving stays with the operator's weekly review.
- **Spec review skill.** A repo skill in `.claude/skills/spec-review/`. It's repo tooling, not part of the shipped plugin, until the product's direction is chosen. It:
  - fetches the spec issue with its sub-issues and their PRs;
  - runs conformance and coverage reviewers as parallel fresh-context subagents over the code on `main`. Conformance reuses the brief of code-review's Spec axis (missing or partial behaviour, scope creep, behaviour built wrong), but over the code rather than a diff. Coverage needs deterministic tests only for now, and leaves stories that only an eval could pin out of its findings;
  - skips findings already waived as "not planned";
  - then takes exactly one outcome: open each finding as a `ready-for-agent` sub-issue, or open the closure PR.
- **Closure PR.** It lands the spec file from the issue's final text, flips each ADR whose `spec` names the issue to `accepted` and sets its `spec` to the landed path, and carries `Closes #N`. It doesn't touch requirements or the research wiki. ADRs the operator rejected in review comments are left out on the next run.
- **No new ADR.** These rules are cheap to reverse, so they live in the nearest AGENTS.md files, not in an ADR.
- **Local wiki content.** The two project pages get their `goal` set to #1's issue URL. They're local-only, so this is done in the checkout, not committed.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or a committed doc's validity against its schema. They never assert on internals.
- **Wiki lint seam (existing).** Drive `runWiki` with `lint` against a temporary wiki from the test-wiki helper:
  - a project page with a prose `goal` gives a finding;
  - an issue URL, or a relative path to a requirement, ADR or landed spec, gives none.

  Prior art: the existing wiki structure and lint tests.
- **Docs front-matter seam (new, one test file).** Read committed docs and templates in place and validate them against the new schemas:
  - every ADR in the decisions folder carries a valid `spec`;
  - every landed spec carries `type: spec`, `status: built` and `issue`;
  - the spec template and the updated ADR template validate once their placeholders are filled.

  Prior art: the wiki templates test, which fills templates in place and lints them.
- **Spec review skill.** Not covered by deterministic tests: its reviewers and outcomes are LLM behaviour, to be covered by evals once that framework exists. Under this spec's own coverage rule, that isn't a finding.
- **Generated schemas.** The existing `check:generated` covers them.

## Out of Scope

- Requirements management itself: writing or structuring requirements, and any `scope` field separating product from repo requirements. Whether wiki and lifecycle management become part of the product is undecided.
- A link from a spec to the requirements it slices. It waits for requirements management.
- An evals framework, and eval-based coverage in spec review.
- Changing the upstream `to-spec`, `to-tickets`, `implement` or `code-review` skills.
- Making ticket bodies list the stories they cover. Whole-spec review covers that gap.
- Archiving the two project pages. That's the operator's call in the weekly review.
- Missing triage labels on GitHub (`needs-triage`, `needs-info`, `ready-for-human`), and the other open repo areas from the post-#1 inventory (product templates, guides, evals, plugin skills).

## Further Notes

- Comes from the post-#1 research report and a grilling session on its five observations.
- Rollout order:
  1. Build this spec's tickets.
  2. Run the first spec review on #1. Its closure PR replaces PR #31, which should then be closed.
  3. Run spec review on this spec, so it closes through its own loop.
- This spec's own ADRs, if any arise, follow the new rules: they stay proposed and name this issue until it closes.

