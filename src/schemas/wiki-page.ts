import * as z from "zod";
import { githubIssueUrl, isoDate, tags } from "./common.ts";

export const pageKinds = [
  "source-summary",
  "concept",
  "entity",
  "comparison",
  "overview",
  "synthesis",
  "answer",
] as const;

export const pageStatuses = [
  "draft",
  "current",
  "disputed",
  "superseded",
] as const;

const objectivePath = z
  .string()
  .regex(
    /^\.\.\/\.\.\/(?:requirements|architecture\/decisions|specs)\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/,
  );

export const wikiPage = z
  .strictObject({
    type: z.literal("wiki"),
    kind: z.enum(pageKinds),
    status: z.enum(pageStatuses),
    date: isoDate.meta({ description: "When the page was first written" }),
    updated: isoDate.meta({ description: "When the page last changed" }),
    sources: z
      .array(z.url())
      .meta({ description: "Primary-source URLs behind the page's findings" }),
    raw: z.array(z.string().min(1)).meta({
      description:
        "Relative paths to the sources the page was compiled from. At least one, unless the page is an answer.",
    }),
    objective: z
      .union([githubIssueUrl, objectivePath], {
        error:
          "Must be one fixed link: a spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec",
      })
      .optional()
      .meta({
        description:
          "The build outcome a project page serves, as one fixed link: a spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec. It never tracks progress.",
      }),
    "promoted-to": z
      .array(z.string().min(1))
      .optional()
      .meta({ description: "Committed docs this page's findings became" }),
    archived: isoDate
      .optional()
      .meta({ description: "When the page moved to the archive" }),
    tags,
  })
  .superRefine((page, ctx) => {
    if (page.kind !== "answer" && page.raw.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["raw"],
        message: "Must list at least one source unless the page is an answer",
      });
    }
  })
  .meta({
    title: "Research wiki page",
    description: "Front matter of a page in the research wiki.",
    if: { properties: { kind: { const: "answer" } } },
    else: { properties: { raw: { minItems: 1 } } },
  });

export type WikiPage = z.infer<typeof wikiPage>;
