import * as z from "zod";
import { githubIssueUrl } from "./common.ts";
import { namedTest, repoPath } from "./named-test.ts";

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

const storyColumns = {
  story: z
    .int()
    .positive()
    .meta({ description: "The story's number in the spec" }),
  part: z.string().min(1).optional().meta({
    description: 'Only on a split story: its part label, "a", "b", …',
  }),
};

const successorIssue = githubIssueUrl.meta({
  description: "The issue URL of the spec that superseded the story",
});

const successor = z.strictObject({ issue: successorIssue, ...storyColumns });

type Successor = z.infer<typeof successor>;

const rowColumns = {
  ...storyColumns,
  deletion: z.string().min(1).meta({
    description:
      "What removing the behaviour breaks; for a done row, the evidence (a PR, issue or commit)",
  }),
  supersededBy: successor.optional().meta({
    description:
      "Only on a superseded story: the story that took over, in the spec that superseded it",
  }),
};

const noEvalCase = z
  .null({
    message: "Only an eval-only row is covered by eval cases",
  })
  .meta({
    description: "Null: only an eval-only row is covered by eval cases",
  });

const evalCaseFolder = repoPath.regex(/^evals\/cases\/[^/\\]+\/[^/\\]+$/, {
  message: "Must be an eval case folder, evals/cases/<skill>/<case>",
});

const someEvalCases = z.array(evalCaseFolder).min(1).nullable().meta({
  description:
    "The eval case folders tagged with this row's spec and story; null when no case covers it",
});

const noMutation = z
  .null({ message: "A row that names no tests has no mutations" })
  .meta({
    description: "Null: a row that names no tests has no mutations",
  });

const someMutations = z.array(ledgerMutation).min(1).nullable().meta({
  description:
    "Runnable versions of the deletion, which the row's tests must catch; null only when the row names no tests",
});

const noTests = z
  .array(namedTest)
  .max(0, { message: "A done or eval-only row names no tests" });

const someTests = z.array(namedTest).meta({
  description: "The tests that pin the story; empty is a coverage gap",
});

type TestsAndMutations = {
  tests: unknown[];
  mutation: unknown[] | null;
  supersededBy?: Successor | undefined;
};

function mutationsExactlyWhenTestsNamed(
  ctx: z.core.ParsePayload<TestsAndMutations>,
): void {
  const { tests, mutation, supersededBy } = ctx.value;
  if (supersededBy !== undefined) return;
  const namesTests = tests.length > 0;
  if (namesTests === (mutation !== null)) return;
  ctx.issues.push({
    code: "custom",
    path: ["mutation"],
    input: mutation,
    message: namesTests
      ? "A row that names tests has at least one mutation"
      : "A row that names no tests has no mutations",
  });
}

/** The same rule in JSON Schema, which a check doesn't reach. */
const mutationRuleJson = {
  if: { properties: { tests: { minItems: 1 } } },
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema's keyword
  then: { properties: { mutation: { type: "array" } } },
  else: { properties: { mutation: { type: "null" } } },
};

type RowContents = TestsAndMutations & { evalCase: unknown[] | null };

function supersededRowNamesNothing(
  ctx: z.core.ParsePayload<RowContents>,
): void {
  const { tests, mutation, evalCase, supersededBy } = ctx.value;
  if (supersededBy === undefined) return;
  const breaks: [keyof RowContents, boolean, string][] = [
    ["tests", tests.length > 0, "A superseded row names no tests"],
    ["mutation", mutation !== null, "A superseded row has no mutations"],
    ["evalCase", evalCase !== null, "A superseded row has no eval case"],
  ];
  for (const [field, broken, message] of breaks) {
    if (broken)
      ctx.issues.push({
        code: "custom",
        path: [field],
        input: ctx.value[field],
        message,
      });
  }
}

const supersededRuleJson = {
  if: { required: ["supersededBy"] },
  // biome-ignore lint/suspicious/noThenProperty: JSON Schema's keyword
  then: {
    properties: {
      tests: { maxItems: 0 },
      mutation: { type: "null" },
      evalCase: { type: "null" },
    },
  },
};

const rowByClass = z.discriminatedUnion("class", [
  z.strictObject({
    ...rowColumns,
    class: z.literal("done"),
    clause: z.literal(0),
    tests: noTests,
    mutation: noMutation,
    evalCase: noEvalCase,
  }),
  z
    .strictObject({
      ...rowColumns,
      class: z.literal("test"),
      clause: z.union([z.literal(1), z.literal(2)]),
      tests: someTests,
      mutation: someMutations,
      evalCase: noEvalCase,
    })
    .check(mutationsExactlyWhenTestsNamed)
    .meta(mutationRuleJson),
  z
    .strictObject({
      ...rowColumns,
      class: z.literal("enforcer"),
      clause: z.literal(3),
      tests: someTests,
      mutation: someMutations,
      evalCase: noEvalCase,
    })
    .check(mutationsExactlyWhenTestsNamed)
    .meta(mutationRuleJson),
  z.strictObject({
    ...rowColumns,
    class: z.literal("eval-only"),
    clause: z.literal(4),
    tests: noTests,
    mutation: noMutation,
    evalCase: someEvalCases,
  }),
]);

const ledgerRow = rowByClass
  .check(supersededRowNamesNothing)
  .meta(supersededRuleJson);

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

export const ledgerSuffix = ".ledger.json";

export type StoryLedger = z.infer<typeof storyLedger>;
export type LedgerRow = StoryLedger["rows"][number];
export type LedgerMutation = z.infer<typeof ledgerMutation>;
