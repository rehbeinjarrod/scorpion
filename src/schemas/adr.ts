import * as z from "zod";
import { isoDate, tags } from "./common.ts";
import { githubIssueUrl } from "./github.ts";

/** A relative path from an ADR to a landed spec, e.g. `../../specs/spec-lifecycle.md`. */
const landedSpecPattern = /^\.\.\/\.\.\/specs\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

const landedSpecPath = z.string().regex(landedSpecPattern, {
  message: "Must be a relative path to a landed spec",
});

const supersededPattern = /^superseded by ADR-\d{4}$/;

/**
 * Statuses an ADR reaches only through closure, which accepts it and points
 * its `spec` at the landed spec in one edit; superseding comes after that.
 */
const closedStatusPattern = /^(?:accepted|superseded by ADR-\d{4})$/;

/** Front matter of an architecture decision record in `docs/architecture/decisions/`. */
export const adr = z
  .strictObject({
    type: z.literal("adr"),
    status: z.union([
      z.enum(["proposed", "accepted", "rejected"]),
      z.string().regex(supersededPattern, {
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
  .superRefine((record, ctx) => {
    if (
      closedStatusPattern.test(record.status) &&
      !landedSpecPattern.test(record.spec)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["spec"],
        message: "Must be the landed spec's relative path once accepted",
      });
    }
  })
  .meta({
    title: "Architecture decision record",
    description: "Front matter of an ADR.",
    if: { properties: { status: { pattern: closedStatusPattern.source } } },
    // biome-ignore lint/suspicious/noThenProperty: JSON Schema's if/then keyword
    then: { properties: { spec: { pattern: landedSpecPattern.source } } },
  });

export type Adr = z.infer<typeof adr>;
