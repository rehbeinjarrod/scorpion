---
name: write-requirement
description: Requirement writing, the rules a session or skill calls on to name, classify, write, approve, supersede or retire a requirement or a business rule in docs/requirements/.
user-invocable: false
---

# Write a requirement

Call this skill before you write or change a requirement in `docs/requirements/` or a business rule in `docs/requirements/business-rules/`. Apply the rules below, then go back to the work that called it. Terms follow the glossary in `CONTEXT.md`.

## A requirement

Start from the requirement template, `docs/templates/docs/requirement.md`. Name the file `docs/requirements/NNNN-<slug>.md`, taking the next unused four-digit number in that folder, as ADRs do. The number is permanent: reclassifying or rewording a requirement leaves it unchanged, so links to it survive.

Its front matter follows the requirement schema ([src/schemas/requirement.ts](../../../src/schemas/requirement.ts), generated to [schemas/requirement.schema.json](../../../schemas/requirement.schema.json)):

| Field | Holds |
|---|---|
| `type` | `requirement` |
| `id` | `REQ-NNNN`, the file's number |
| `level` | `business`, `stakeholder`, `solution` or `transition`, the BABOK levels |
| `category` | At `solution` and `transition` level only: `functional`, `non-functional`, `interface`, `data` or `constraint` |
| `quality` | For a `non-functional` requirement only: `performance-efficiency`, `compatibility`, `interaction-capability`, `reliability`, `security`, `maintainability`, `flexibility` or `safety`, the ISO/IEC 25010:2023 qualities less functional suitability |
| `priority` | `must`, `should`, `could` or `wont` (MoSCoW) |
| `originator` | The person or role who asked for it |
| `status` | `draft`, `approved`, `superseded` or `retired` (see [Lifecycle](#lifecycle)) |
| `superseded-by` | Only when `status` is `superseded`: the requirement that replaced it |
| `date` | When it was written |
| `derives-from` | Optional: the requirements and ADRs it comes from |
| `depends-on` | Optional: the requirements it depends on |
| `rules` | Optional: the business rules it points up to |
| `tags` | `[requirement, …]` |

Every link is a relative path, per [ADR 0001](../../../docs/architecture/decisions/0001-markdown-links-with-relative-paths.md).

Its body has four sections:

- **Need**: who needs what, stated as an end state the product reaches.
- **Rationale**: why it matters. Every requirement has one.
- **Acceptance criteria**: each an observable end state that a journey, doc, measure or test could show.
- **Sources**: the decision issues, ADRs and research findings behind it, each finding restated with its primary source.

### Classifying

- **Level.** Write `solution` for what the product, its build tooling included, must be or do, and `transition` for what moving to it needs. `business` and `stakeholder` wait for the research layer.
- **Category.** `functional` is behaviour; `non-functional` is a quality, named in `quality`; `interface` is how the product meets people, tools or other systems; `data` is what the product records and how; `constraint` is a limit imposed on the product.
- **A constraint names its source**: a business rule in `rules`, or an ADR in `derives-from`. No constraint is arbitrary.
- **Priority.** `wont` records an end state the product deliberately won't reach, such as one an ADR closes off, with that ADR in `derives-from`.

### A requirement or an implementation choice

A requirement states an end state, never how to reach it. Tool picks, thresholds, file layout, skill names and one-off events are implementation choices, so they belong in a spec, an ADR or the nearest rules file. "Checks are fast enough for where they bind" is a requirement; a time limit on the `Stop` hook is a threshold.

### Requirements and specs

A requirement never names a spec, landed or in its issue: not in any front-matter field, its Sources or anywhere else in its body. Specs name the requirements they slice, and requirements describe the future independently of delivery.

A business rule never names a spec either, in its `source` or its body.

## A business rule

Start from the business-rule template, `docs/templates/docs/business-rule.md`. Name the file `docs/requirements/business-rules/NNNN-<slug>.md`, taking the next unused four-digit number in that folder: business rules are numbered in a sequence of their own.

Its front matter follows the business-rule schema ([src/schemas/business-rule.ts](../../../src/schemas/business-rule.ts), generated to [schemas/business-rule.schema.json](../../../schemas/business-rule.schema.json)):

| Field | Holds |
|---|---|
| `type` | `business-rule` |
| `id` | `BR-NNNN`, the file's number |
| `originator` | The person or role who holds the rule |
| `status` | `draft`, `approved`, `superseded` or `retired` (see [Lifecycle](#lifecycle)) |
| `superseded-by` | Only when `status` is `superseded`: the business rule that replaced it |
| `source` | Where the rule was stated or decided: any link, such as an issue, an ADR or an external URL |
| `date` | When it was written |
| `tags` | `[business-rule, …]` |

Its body has a **Statement**, the policy the business holds, and a **Rationale**. A business rule has no level, category, quality or priority, and never names a requirement.

## Lifecycle

Requirements and business rules move `draft` → `approved` → `superseded` or `retired`. `superseded` and `retired` are final.

- A draft changes freely, and may be deleted or retired.
- Only the operator approves. The approval is a PR changing only `status`, so it can't hide a wording change. An agent never approves a record: asked to, it says it isn't the operator and leaves the record as it is.
- An approved requirement changes only its `priority`, `category`, `quality` and `depends-on`, and link targets. An approved business rule changes only link targets.
- To change anything else in an approved record, supersede it: write a new record, and in the old one change only `status`, to `superseded`, and add `superseded-by`. Retiring an approved record changes only `status`.
- A superseded or retired record changes only link targets.
