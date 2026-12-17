# Architecture

## ADRs

Call the `write-adr` skill before you judge whether a decision earns an ADR, and before you write or supersede one. It holds the three tests an ADR must pass and how one is written.

### Validating ADRs

To validate ADRs, give each one a pass or fail on every one of the `write-adr` skill's three tests, with a one-line reason. Any fail makes the ADR a candidate for removal, and the operator decides: a proposed ADR is deleted or rejected, and an accepted one can only be superseded. Validation is done when every ADR has three verdicts and every fail has a proposed home for its content.

### ADRs and specs

An ADR's status follows its spec (see [the spec rules](../specs/AGENTS.md)), and terms follow the glossary in [CONTEXT.md](../../CONTEXT.md).

- A new ADR stays `proposed` until its spec closes. While it is proposed, any agent building the spec may amend it to record what the build sharpens.
- An ADR is accepted only in its spec's closure PR, which sets `status: accepted` and points `spec` at the landed spec in the same edit, and changes no other line of it. The operator's merge is the acceptance.
- An ADR can be rejected only while it is proposed, and only the operator moves it to `rejected`; an ADR rejected in review of the closure PR is left out of the next closure run. An accepted ADR is dropped only by superseding it.

## Diagrams

Draw diagrams as Mermaid code blocks inside Markdown files in `diagrams/`, so they render in Obsidian and on GitHub and stay diffable.
