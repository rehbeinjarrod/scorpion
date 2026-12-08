import * as z from "zod";

/** A path that stays inside the repo. */
export const repoPath = z
  .string()
  .regex(/^(?!\/)(?![A-Za-z]:)(?!.*(?:^|[/\\])\.\.(?:[/\\]|$)).+$/, {
    message: "Must be a path from the repo root, inside the repo",
  });

/** A deterministic test, named by its file and its innermost title. */
export const namedTest = z.strictObject({
  file: repoPath.meta({
    description: "The test file's path from the repo root",
  }),
  name: z.string().min(1).meta({
    description:
      "The innermost test title: the string literal passed to `test(` or `it(`",
  }),
});
