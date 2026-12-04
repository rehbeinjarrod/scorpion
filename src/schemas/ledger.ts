import * as z from "zod";
import { githubIssueUrl } from "./github.ts";

/** A deterministic test, named by its file and its innermost title. */
const namedTest = z.strictObject({
  file: z
    .string()
    .regex(/^(?!\/)(?![A-Za-z]:)(?!.*(?:^|[/\\])\.\.(?:[/\\]|$)).+$/, {
      message: "Must be a path from the repo root, inside the repo",
    })
    .meta({ description: "The test file's path from the repo root" }),
  name: z.string().min(1).meta({
    description:
      "The innermost test title: the string literal passed to `test(` or `it(`",
  }),
});

/** The columns every row carries, whatever its class. */
const rowColumns = {
  story: z
    .int()
    .positive()
    .meta({ description: "The story's number in the spec" }),
  part: z.string().min(1).optional().meta({
    description: 'Only on a split story: its part label, "a", "b", …',
  }),
  deletion: z.string().min(1).meta({
    description:
      "What removing the behaviour breaks; for a done row, the evidence (a PR, issue or commit)",
  }),
  mutation: z.null().meta({ description: "Filled by a later slice" }),
  evalCase: z.null().meta({ description: "Filled by a later slice" }),
};

const noTests = z
  .array(namedTest)
  .max(0, { message: "A done or eval-only row names no tests" });

const someTests = z.array(namedTest).meta({
  description: "The tests that pin the story; empty is a coverage gap",
});

/**
 * One row per story, or per part of a split story. Each class allows only its
 * own clauses of the decision rule, so the pairing holds in the JSON Schema too.
 */
const ledgerRow = z.discriminatedUnion("class", [
  z.strictObject({
    ...rowColumns,
    class: z.literal("done"),
    clause: z.literal(0),
    tests: noTests,
  }),
  z.strictObject({
    ...rowColumns,
    class: z.literal("test"),
    clause: z.union([z.literal(1), z.literal(2)]),
    tests: someTests,
  }),
  z.strictObject({
    ...rowColumns,
    class: z.literal("enforcer"),
    clause: z.literal(3),
    tests: someTests,
  }),
  z.strictObject({
    ...rowColumns,
    class: z.literal("eval-only"),
    clause: z.literal(4),
    tests: noTests,
  }),
]);

/** A spec's story ledger, `docs/specs/<spec-slug>.ledger.json`. */
export const storyLedger = z
  .strictObject({
    issue: githubIssueUrl.meta({ description: "The spec issue's URL" }),
    rows: z.array(ledgerRow),
  })
  .meta({
    title: "Story ledger",
    description:
      "A spec's record of how each of its stories is pinned, one row per story, or per part of a split story.",
  });

export type StoryLedger = z.infer<typeof storyLedger>;
