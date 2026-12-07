# Architecture

## ADRs

An ADR is a Chesterton's fence sign: it tells a future reader, human or agent, why a decision they would otherwise "fix" is deliberate. A decision earns an ADR only when it passes all three tests:

1. **Hard to reverse**: changing it later costs real work, such as rewriting every link, migrating data, or undoing history. A setting you can flip back is not hard to reverse.
2. **Surprising**: a reasonable reader would assume the opposite, or the obvious default, and be tempted to change it.
3. **Real trade-off**: there were genuine alternatives, rejected for reasons worth keeping.

A decision that fails a test is recorded as one line in the `AGENTS.md` nearest the files it governs, or left to the environment when a config file already shows it.

### Validating ADRs

To validate ADRs, give each one a pass or fail on every test with a one-line reason. Any fail makes the ADR a candidate for removal, and the operator decides: a proposed ADR is deleted or rejected, and an accepted one can only be superseded. Validation is done when every ADR has three verdicts and every fail has a proposed home for its content.

### Writing ADRs

- Start from [the ADR template](../templates/docs/adr.md) and keep only the sections with something non-obvious to say. One paragraph covering context, decision and reason is a complete ADR.
- List a rejected option only with its reason for rejection.
- Name the file `decisions/NNNN-kebab-title.md`, taking the next unused four-digit number.
- Once accepted or rejected, an ADR's number and text are permanent: never rename, delete or edit it, except to change a link's target when the linked file moves. When a new ADR replaces an accepted one, change only the old one's `status` line, to `superseded by ADR-NNNN`. CI enforces this with `npm run history -- check --base origin/main`.

### ADRs and specs

Every ADR belongs to a spec (see [the spec rules](../specs/AGENTS.md)), and terms follow the glossary in [CONTEXT.md](../../CONTEXT.md).

- Every ADR names its spec in its `spec` front-matter field: the spec issue's URL while the spec is in its issue, and the landed spec's relative path from closure on.
- An ADR that arises outside spec work, such as from a grilling or an architecture review, names the spec that session produces.
- A new ADR starts as `status: proposed` and stays proposed until its spec closes. While it is proposed, any agent building the spec may amend it to record what the build sharpens.
- An ADR is accepted only in its spec's closure PR, which sets `status: accepted` and points `spec` at the landed spec in the same edit, and changes no other line of it. The operator's merge is the acceptance.
- An ADR can be rejected only while it is proposed, and only the operator moves it to `rejected`; an ADR rejected in review of the closure PR is left out of the next closure run. An accepted ADR is dropped only by superseding it.

## Diagrams

Draw diagrams as Mermaid code blocks inside Markdown files in `diagrams/`, so they render in Obsidian and on GitHub and stay diffable.
