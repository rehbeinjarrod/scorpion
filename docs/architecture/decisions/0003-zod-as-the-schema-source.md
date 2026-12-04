---
type: adr
status: accepted
date: 2026-12-04
decision-makers: [Jarrod Rehbein]
spec: ../../specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md
tags: [adr, schemas, typescript]
---

# Zod is the schema source; `schemas/*.json` is generated

## Context and problem statement

Front matter schemas are shared by doc lint and the product, and editors and Obsidian read them as JSON Schema files in `schemas/`. The product code is TypeScript, so it also needs types and runtime validation for the same shapes. Which one is written by hand, and which is derived? A reader seeing committed `schemas/*.json` files would naturally assume they are the source and edit them.

## Considered options

- **Zod v4 definitions in `src/schemas/`, generating the JSON files**: chosen.
- **Hand-written JSON Schema, validated with Ajv**: rejected. Types then come from Ajv's hand-written `JSONSchemaType<T>`, whose union checks are weak, or from a codegen step ([Ajv TypeScript](https://ajv.js.org/guide/typescript.html)). Ajv is also CommonJS, so it needs extra work inside an ESM bundle.
- **Hand-written JSON Schema, converted to Zod at runtime**: rejected. `z.fromJSONSchema()` "is not considered part of Zod's stable API" ([Zod JSON Schema](https://zod.dev/json-schema)).
- **Both written by hand**: rejected. Two definitions of one shape drift apart.

## Decision outcome

Chosen option: Zod as the source, because one definition gives the TypeScript types, runtime validation and the JSON Schema files. `z.toJSONSchema()` emits JSON Schema draft 2020-12 ([Zod JSON Schema](https://zod.dev/json-schema)). Zod v4 is also what the MCP TypeScript SDK v2 takes for tool schemas ([MCP TS SDK](https://github.com/modelcontextprotocol/typescript-sdk)), which the product will need later.

### Consequences

- Good, because the product, lint and editors all validate against one definition.
- Bad, because the files in `schemas/` look hand-editable but aren't. Edit `src/schemas/` and run `npm run build`; `npm run check:generated` fails when the committed files differ from a fresh build.
- Bad, because a rule Zod can't express in JSON Schema, such as a refinement, must be mirrored by hand in the schema's metadata, or the JSON files are looser than lint.
- Reversing this later means rewriting every schema as JSON and replacing the validation and types built on Zod across the product.
