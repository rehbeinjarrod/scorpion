import * as z from "zod";
import { githubIssueUrl } from "./github.ts";

/** A path that stays inside the repo. */
const repoPath = z
  .string()
  .regex(/^(?!\/)(?![A-Za-z]:)(?!.*(?:^|[/\\])\.\.(?:[/\\]|$)).+$/, {
    message: "Must be a path from the repo root, inside the repo",
  });

/** A deterministic test, named by its file and its innermost title. */
const namedTest = z.strictObject({
  file: repoPath.meta({
    description: "The test file's path from the repo root",
  }),
  name: z.string().min(1).meta({
    description:
      "The innermost test title: the string literal passed to `test(` or `it(`",
  }),
});

/** One runnable version of a row's `deletion`. */
const ledgerMutation = z
  .strictObject({
    file: repoPath.meta({
      description: "The path from the repo root of the file to change",
    }),
    text: z.string().min(1).meta({
      description:
        "The exact text to change, which appears exactly once in the file",
    }),
    replacement: z.string().meta({
      description: "What replaces the text, and differs from it; may be empty",
    }),
  })
  .refine((mutation) => mutation.text !== mutation.replacement, {
    path: ["replacement"],
    message: "Must differ from the text it replaces",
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
  evalCase: z.null().meta({ description: "Filled by a later slice" }),
};

const noMutation = z
  .null({ message: "A row that names no tests has no mutations" })
  .meta({
    description: "Null: a row that names no tests has no mutations",
  });

const someMutations = z.array(ledgerMutation).min(1).nullable().meta({
  description:
    "Runnable versions of the deletion, which the row's tests must catch; null until they are written, and when the row names no tests",
});

const noTests = z
  .array(namedTest)
  .max(0, { message: "A done or eval-only row names no tests" });

const someTests = z.array(namedTest).meta({
  description: "The tests that pin the story; empty is a coverage gap",
});

/** Only a row that names tests may have mutations. */
function mutationsHaveTests(row: {
  tests: unknown[];
  mutation: unknown[] | null;
}): boolean {
  return row.mutation === null || row.tests.length > 0;
}

const mutationsNeedTests = {
  path: ["mutation"],
  message: "A row that names no tests has no mutations",
};

/** The same rule in JSON Schema, which a refinement doesn't reach. */
const mutationsNeedTestsJson = {
  if: { properties: { mutation: { type: "array" } } },
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema's keyword
  then: { properties: { tests: { minItems: 1 } } },
};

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
    mutation: noMutation,
  }),
  z
    .strictObject({
      ...rowColumns,
      class: z.literal("test"),
      clause: z.union([z.literal(1), z.literal(2)]),
      tests: someTests,
      mutation: someMutations,
    })
    .refine(mutationsHaveTests, mutationsNeedTests)
    .meta(mutationsNeedTestsJson),
  z
    .strictObject({
      ...rowColumns,
      class: z.literal("enforcer"),
      clause: z.literal(3),
      tests: someTests,
      mutation: someMutations,
    })
    .refine(mutationsHaveTests, mutationsNeedTests)
    .meta(mutationsNeedTestsJson),
  z.strictObject({
    ...rowColumns,
    class: z.literal("eval-only"),
    clause: z.literal(4),
    tests: noTests,
    mutation: noMutation,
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
export type LedgerRow = StoryLedger["rows"][number];
export type LedgerMutation = z.infer<typeof ledgerMutation>;
