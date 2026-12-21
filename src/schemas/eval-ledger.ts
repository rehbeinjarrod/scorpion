import * as z from "zod";
import { isoDate } from "./common.ts";

export const verdict = z.enum(["pass", "fail"]);

export type Verdict = z.infer<typeof verdict>;

const caseResult = z
  .strictObject({
    hash: z
      .string()
      .regex(/^[0-9a-f]{64}$/, { message: "Must be a SHA-256 hex digest" })
      .meta({ description: "The case's input hash when it ran" }),
    model: z.string().min(1).meta({ description: "The model it ran on" }),
    judgeModel: z
      .string()
      .min(1)
      .meta({ description: "The model that judged its llm graders" }),
    cliVersion: z
      .string()
      .min(1)
      .meta({ description: "The claude CLI version that ran it" }),
    runs: z.int().positive().meta({ description: "How many runs it made" }),
    passes: z.int().nonnegative().meta({
      description:
        "How many of those runs were passing runs, in which every scored grader passed",
    }),
    verdict: verdict.meta({
      description:
        "Its pass or fail: from its passing runs, at 3 of 3 or at 4 or more of 5, or for a pass-k case from its story agreement, at 0.9 or more",
    }),
    agreement: z.number().min(0).max(1).optional().meta({
      description:
        "Only on a pass-k case: its story agreement, the share of its stories classed the same way in all its runs",
    }),
    score: z
      .number()
      .min(0)
      .max(1)
      .meta({ description: "Its score across those runs, from 0 to 1" }),
    costUsd: z.number().nonnegative().meta({
      description:
        "A list-price estimate of the runs and their judge calls, not a bill",
    }),
    date: isoDate.meta({ description: "The day it ran" }),
    ranOn: z
      .union([
        z.literal("local"),
        z
          .string()
          .regex(
            /^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/actions\/runs\/\d+$/,
          ),
      ])
      .meta({
        description: "Where it ran: the Actions run URL, or local",
      }),
  })
  .meta({ description: "A case's last recorded result" });

export const evalLedger = z
  .strictObject({
    model: z
      .string()
      .min(1)
      .meta({ description: "The pinned model eval runs use" }),
    judgeModel: z
      .string()
      .min(1)
      .meta({ description: "The pinned model that judges llm graders" }),
    cases: z
      .record(
        z.string().regex(/^evals\/cases\/[^/\\]+\/[^/\\]+$/, {
          message: "Must be an eval case folder, evals/cases/<skill>/<case>",
        }),
        caseResult.nullable(),
      )
      .meta({
        description:
          "Every eval case's folder, with its last recorded result, or null before it first runs",
      }),
  })
  .meta({
    title: "Eval ledger",
    description:
      "evals/ledger.json: the pinned models, and each eval case's last recorded result with the hash of the inputs it ran on.",
  });

export type EvalLedger = z.infer<typeof evalLedger>;
