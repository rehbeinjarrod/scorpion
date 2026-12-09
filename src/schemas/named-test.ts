import * as z from "zod";

const notAbsolute = String.raw`(?!\/)`;
const noDriveLetter = String.raw`(?![A-Za-z]:)`;
const noParentSegment = String.raw`(?!.*(?:^|[/\\])\.\.(?:[/\\]|$))`;

export const repoPath = z
  .string()
  .regex(new RegExp(`^${notAbsolute}${noDriveLetter}${noParentSegment}.+$`), {
    message: "Must be a path from the repo root, inside the repo",
  });

export const namedTest = z.strictObject({
  file: repoPath.meta({
    description: "The test file's path from the repo root",
  }),
  name: z.string().min(1).meta({
    description:
      "The innermost test title: the string literal passed to `test(` or `it(`",
  }),
});
