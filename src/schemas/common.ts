import * as z from "zod";

export const isoDate = z.iso.date();

export const tags = z.array(z.string().min(1));

export const githubIssueUrl = z
  .string()
  .regex(/^https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+$/, {
    message: "Must be a GitHub issue URL",
  });
