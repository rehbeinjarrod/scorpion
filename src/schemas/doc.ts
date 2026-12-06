import * as z from "zod";
import { isoDate, tags } from "./common.ts";

/**
 * Front matter every doc under `docs/` opens with, unless a schema of its own
 * covers it. Other keys are allowed.
 */
export const doc = z
  .looseObject({
    type: z.string().min(1),
    status: z.string().min(1),
    date: isoDate,
    tags: tags.min(1),
  })
  .meta({
    title: "Doc",
    description:
      "Front matter of a doc under docs/ that has no schema of its own.",
  });

export type Doc = z.infer<typeof doc>;
