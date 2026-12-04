import * as z from "zod";
import { isoDate, tags } from "./common.ts";
import { githubIssueUrl } from "./github.ts";

/** A relative path from an ADR to a landed spec, e.g. `../../specs/spec-lifecycle.md`. */
const landedSpecPath = z
  .string()
  .regex(/^\.\.\/\.\.\/specs\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/, {
    message: "Must be a relative path to a landed spec",
  });

/** Front matter of an architecture decision record in `docs/architecture/decisions/`. */
export const adr = z
  .strictObject({
    type: z.literal("adr"),
    status: z.union([
      z.enum(["proposed", "accepted", "rejected"]),
      z.string().regex(/^superseded by ADR-\d{4}$/, {
        message: "Must be `superseded by ADR-NNNN`",
      }),
    ]),
    date: isoDate.meta({ description: "When the ADR was written" }),
    "decision-makers": z.array(z.string().min(1)),
    spec: z.union([githubIssueUrl, landedSpecPath]).meta({
      description:
        "The spec the ADR belongs to: its issue URL while the spec is in its issue, the landed spec's relative path from closure on",
    }),
    tags,
  })
  .meta({
    title: "Architecture decision record",
    description: "Front matter of an ADR.",
  });

export type Adr = z.infer<typeof adr>;
