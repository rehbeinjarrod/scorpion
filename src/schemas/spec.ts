import * as z from "zod";
import { githubIssueUrl, isoDate, tags } from "./common.ts";

export const landedSpec = z
  .strictObject({
    type: z.literal("spec"),
    status: z.literal("built"),
    date: isoDate.meta({ description: "The spec's closure date" }),
    issue: githubIssueUrl.meta({ description: "The spec issue's URL" }),
    tags,
  })
  .meta({
    title: "Landed spec",
    description:
      "Front matter of a landed spec: the fixed record of a built spec, landed at its closure.",
  });

export type LandedSpec = z.infer<typeof landedSpec>;
