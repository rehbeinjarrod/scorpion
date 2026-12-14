import * as z from "zod";
import { isoDate, tags } from "./common.ts";
import {
  checkSupersededBy,
  exactlyWhen,
  onlyWhen,
  originator,
  recordId,
  recordLink,
  recordStatus,
  supersededBy,
  supersededByRule,
} from "./record.ts";

const categorisedLevels = ["solution", "transition"];

export const requirement = z
  .strictObject({
    type: z.literal("requirement"),
    id: recordId("REQ").meta({
      description: "REQ- and the four-digit number the file name starts with",
    }),
    level: z
      .enum(["business", "stakeholder", "solution", "transition"])
      .meta({ description: "The BABOK requirement level" }),
    category: z
      .enum(["functional", "non-functional", "interface", "data", "constraint"])
      .optional()
      .meta({
        description:
          "Required at solution and transition level, and absent at the others",
      }),
    quality: z
      .enum([
        "performance-efficiency",
        "compatibility",
        "interaction-capability",
        "reliability",
        "security",
        "maintainability",
        "flexibility",
        "safety",
      ])
      .optional()
      .meta({
        description:
          "The ISO/IEC 25010:2023 quality a non-functional requirement serves, absent otherwise",
      }),
    priority: z
      .enum(["must", "should", "could", "wont"])
      .meta({ description: "The MoSCoW priority" }),
    originator: originator.meta({
      description: "The person or role who asked for it",
    }),
    status: recordStatus,
    "superseded-by": supersededBy,
    date: isoDate.meta({ description: "When the requirement was written" }),
    "derives-from": z
      .array(recordLink)
      .optional()
      .meta({ description: "The requirements and ADRs it comes from" }),
    "depends-on": z
      .array(recordLink)
      .optional()
      .meta({ description: "The requirements it depends on" }),
    rules: z
      .array(recordLink)
      .optional()
      .meta({ description: "The business rules it points up to" }),
    tags,
  })
  .superRefine((record, ctx) => {
    exactlyWhen(
      ctx,
      "category",
      record.category,
      categorisedLevels.includes(record.level),
      {
        required: "Required at solution and transition level",
        forbidden: "Only a solution or transition requirement has one",
      },
    );
    exactlyWhen(
      ctx,
      "quality",
      record.quality,
      record.category === "non-functional",
      {
        required: "Required when category is non-functional",
        forbidden: "Only a non-functional requirement has one",
      },
    );
    checkSupersededBy(record, ctx);
  })
  .meta({
    title: "Requirement",
    description:
      "Front matter of a requirement: something the product needs or demands, classified so that specs can slice it.",
    allOf: [
      onlyWhen({ level: { enum: categorisedLevels } }, "category"),
      onlyWhen({ category: { const: "non-functional" } }, "quality"),
      supersededByRule,
    ],
  });

export type Requirement = z.infer<typeof requirement>;
