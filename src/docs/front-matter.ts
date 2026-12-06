import { readFile } from "node:fs/promises";
import { basename, posix, resolve } from "node:path";
import type * as z from "zod";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { kindOf } from "../markdown/links.ts";
import { adr } from "../schemas/adr.ts";
import { doc } from "../schemas/doc.ts";
import { landedSpec } from "../schemas/spec.ts";
import { type RepoFiles, researchFolder } from "./files.ts";

export type FrontMatterFinding = {
  rule: "front-matter";
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** Everything wrong with the file's front matter. */
  message: string;
};

/** Folders whose files don't open with a doc's front matter. */
const leftOut = ["docs/templates/", researchFolder];

const decisionsFolder = "docs/architecture/decisions/";
const specsFolder = "docs/specs/";

/**
 * Checks the front matter of every Markdown file git tracks under `docs/`,
 * leaving out `AGENTS.md` rules files, templates and the research wiki. ADRs
 * and landed specs have schemas of their own; every other doc meets the
 * common one. An ADR's `spec`, when a path, must reach a landed spec. An
 * invalid file is one finding, however much is wrong with it.
 */
export async function checkDocFrontMatter(
  root: string,
  files: RepoFiles,
): Promise<FrontMatterFinding[]> {
  const docs = files.tracked.filter(
    (path) =>
      path.startsWith("docs/") &&
      path.endsWith(".md") &&
      basename(path) !== "AGENTS.md" &&
      !leftOut.some((folder) => path.startsWith(folder)),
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
    return missingSpec(root, file, result.data.spec, files);
  }
  const schema = file.startsWith(specsFolder) ? landedSpec : doc;
  const result = schema.safeParse(data);
  return result.success ? undefined : describeIssues(result.error);
}

/**
 * Says so when an ADR's `spec` is a path that reaches no file, or only one git
 * ignores, which clones don't have. An issue URL isn't fetched.
 */
async function missingSpec(
  root: string,
  file: string,
  spec: string,
  { present }: RepoFiles,
): Promise<string | undefined> {
  if (!spec.endsWith(".md")) return;
  const target = posix.join(posix.dirname(file), spec);
  if (present.has(target) && (await kindOf(resolve(root, target))) === "file")
    return;
  return `spec: No landed spec at ${target}`;
}

/** Words every issue as `property: message`, on one line. */
function describeIssues(error: z.ZodError): string {
  return error.issues
    .map(({ path, message }) =>
      path.length > 0 ? `${path.join(".")}: ${message}` : message,
    )
    .join("; ");
}
