import * as z from "zod";

// Kept out of `common.ts`, which the wiki bundle imports: esbuild can't drop
// an unused Zod call, so the bundle would carry it.

/** The URL of a GitHub issue, e.g. `https://github.com/owner/repo/issues/32`. */
export const githubIssueUrl = z
  .string()
  .regex(/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+$/, {
    message: "Must be a GitHub issue URL",
  });
