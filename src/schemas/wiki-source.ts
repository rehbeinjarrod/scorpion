import * as z from "zod";
import { isoDate, tags } from "./common.ts";

const sourceProperties = {
  captured: isoDate.meta({ description: "When the source was captured" }),
  author: z.string().min(1).optional(),
  published: isoDate
    .optional()
    .meta({ description: "When the source was published, where known" }),
  tags,
};

const report = z
  .strictObject({
    type: z.literal("report"),
    agent: z
      .string()
      .min(1)
      .meta({ description: "The research agent that wrote the report" }),
    ...sourceProperties,
  })
  .meta({
    title: "Report",
    description: "A source written by a research agent.",
  });

const clipping = z
  .strictObject({
    type: z.literal("clipping"),
    url: z.url().meta({ description: "Where the clipping was captured from" }),
    ...sourceProperties,
  })
  .meta({ title: "Clipping", description: "A source captured from the web." });

/** Front matter of a source in the research wiki's `raw/` folder. */
export const wikiSource = z
  .discriminatedUnion("type", [report, clipping])
  .meta({
    title: "Research wiki source",
    description:
      "Front matter of a source in the research wiki, given at capture and never changed.",
  });

export type WikiSource = z.infer<typeof wikiSource>;
