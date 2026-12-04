import * as z from "zod";

// Kept out of `common.ts`: esbuild can't drop an unused Zod call, so a bundle
// that imports `common.ts` would carry it whether it checks issue URLs or not.

/** The URL of a GitHub issue, e.g. `https://github.com/owner/repo/issues/32`. */
export const githubIssueUrl = z
  .string()
  .regex(/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+$/, {
    message: "Must be a GitHub issue URL",
  });
