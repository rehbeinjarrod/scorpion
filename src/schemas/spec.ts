import * as z from "zod";
import { githubIssueUrl, isoDate, tags } from "./common.ts";
import { recordLink } from "./record.ts";

export const landedSpec = z
  .strictObject({
    type: z.literal("spec"),
    status: z.literal("built"),
    date: isoDate.meta({ description: "The spec's closure date" }),
    issue: githubIssueUrl.meta({ description: "The spec issue's URL" }),
    requirements: z.array(recordLink).min(1).meta({
      description:
        "The requirements the spec delivers all or part of, at least one",
    }),
    tags,
  })
  .meta({
    title: "Landed spec",
    description:
      "Front matter of a landed spec: the fixed record of a built spec, landed at its closure.",
  });

export type LandedSpec = z.infer<typeof landedSpec>;
