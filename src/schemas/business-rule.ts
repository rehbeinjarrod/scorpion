import * as z from "zod";
import { isoDate, tags } from "./common.ts";
import {
  checkSupersededBy,
  originator,
  recordId,
  recordStatus,
  relativeLink,
  supersededBy,
  supersededByRule,
} from "./record.ts";

export const businessRule = z
  .strictObject({
    type: z.literal("business-rule"),
    id: recordId("BR").meta({
      description: "BR- and the four-digit number the file name starts with",
    }),
    originator: originator.meta({
      description: "The person or role who holds the rule",
    }),
    status: recordStatus,
    "superseded-by": supersededBy,
    source: z.union([z.url({ protocol: /^https?$/ }), relativeLink]).meta({
      description:
        "Where the rule was stated or decided: an issue, an ADR or an external URL",
    }),
    date: isoDate.meta({ description: "When the rule was written" }),
    tags,
  })
  .superRefine(checkSupersededBy)
  .meta({
    title: "Business rule",
    description:
      "Front matter of a business rule: a policy the business holds, that requirements point up to.",
    allOf: [supersededByRule],
  });

export type BusinessRule = z.infer<typeof businessRule>;
