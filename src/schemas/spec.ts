import * as z from "zod";
import { isoDate, tags } from "./common.ts";
import { githubIssueUrl } from "./github.ts";

/** Front matter of a landed spec in `docs/specs/`. */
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
