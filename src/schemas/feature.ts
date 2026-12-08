import * as z from "zod";
import { doc } from "./doc.ts";
import { namedTest } from "./named-test.ts";

/** Front matter of a feature's file in `docs/guides/reference/features/`. */
export const feature = doc
  .extend({
    type: z.literal("feature"),
    "entry-points": z.array(z.string().min(1)).min(1).meta({
      description:
        "The commands, hooks and skills whose main feature this is: `npm run <script>`, with `-- <subcommand>` when it has them, or `npm test`; `<settings file> <event> <command>` for a Claude Code hook; the path of a git hook or a SKILL.md",
    }),
    tests: z
      .array(namedTest)
      .min(1)
      .meta({ description: "The tests that pin the feature" }),
  })
  .meta({
    title: "Feature",
    description:
      "Front matter of a feature's file: something a user can get done, with its entry points and the tests that pin it.",
  });

export type Feature = z.infer<typeof feature>;
