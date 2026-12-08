import { readFile } from "node:fs/promises";
import { basename, posix, resolve } from "node:path";
import type * as z from "zod";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { adr } from "../schemas/adr.ts";
import { doc } from "../schemas/doc.ts";
import { feature } from "../schemas/feature.ts";
import { landedSpec } from "../schemas/spec.ts";
import type { RepoFiles } from "./files.ts";

export type FrontMatterFinding = {
  rule: "front-matter";
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** Everything wrong with the file's front matter. */
  message: string;
};

/** Templates don't open with a doc's front matter. */
const templatesFolder = "docs/templates/";

const decisionsFolder = "docs/architecture/decisions/";
const specsFolder = "docs/specs/";
const featuresFolder = "docs/guides/reference/features/";

/**
 * Checks the front matter of every committed doc under `docs/`, leaving out
 * `AGENTS.md` rules files and templates. ADRs,
 * landed specs and feature files have schemas of their own; every other doc
 * meets the common one. An ADR's `spec`, when a path, must reach a landed spec git
 * tracks. An invalid file is one finding, however much is wrong with it.
 */
export async function checkDocFrontMatter(
  root: string,
  files: RepoFiles,
): Promise<FrontMatterFinding[]> {
  const docs = files.docs.filter(
    (path) =>
      path.startsWith("docs/") &&
      basename(path) !== "AGENTS.md" &&
      !path.startsWith(templatesFolder),
  );
  const findings: FrontMatterFinding[] = [];
  for (const file of docs) {
    const message = await problemWith(root, file, files);
    if (message !== undefined)
      findings.push({ rule: "front-matter", file, message });
  }
  return findings;
}

/** What is wrong with a doc's front matter, or `undefined` when nothing is. */
async function problemWith(
  root: string,
  file: string,
  files: RepoFiles,
): Promise<string | undefined> {
  const frontMatter = readFrontMatter(
    await readFile(resolve(root, file), "utf8"),
  );
  if (!frontMatter.ok) return frontMatter.message;
  const { data } = frontMatter;
  if (file.startsWith(decisionsFolder)) {
    const result = adr.safeParse(data);
    if (!result.success) return describeIssues(result.error);
    return missingSpec(file, result.data.spec, files);
  }
  const result = schemaFor(file).safeParse(data);
  return result.success ? undefined : describeIssues(result.error);
}

/** The schema of a doc that isn't an ADR. */
function schemaFor(file: string): z.ZodType {
  if (file.startsWith(specsFolder)) return landedSpec;
  if (file.startsWith(featuresFolder)) return feature;
  return doc;
}

/**
 * Says so when an ADR's `spec` is a path that reaches no file git tracks, as
 * clones have no other. An issue URL isn't fetched.
 */
function missingSpec(
  file: string,
  spec: string,
  { targets }: RepoFiles,
): string | undefined {
  if (!spec.endsWith(".md")) return;
  const target = posix.join(posix.dirname(file), spec);
  if (targets.has(target)) return;
  return `spec: No landed spec at ${target} that git tracks`;
}

/** Words every issue as `property: message`, on one line. */
function describeIssues(error: z.ZodError): string {
  return error.issues
    .map(({ path, message }) =>
      path.length > 0 ? `${path.join(".")}: ${message}` : message,
    )
    .join("; ");
}
