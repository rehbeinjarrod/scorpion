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
  file: string;
  message: string;
};

const templatesFolder = "docs/templates/";

const decisionsFolder = "docs/architecture/decisions/";
const specsFolder = "docs/specs/";
const featuresFolder = "docs/guides/reference/features/";

export async function checkDocFrontMatter(
  root: string,
  files: RepoFiles,
): Promise<FrontMatterFinding[]> {
  const docs = files.committedDocs.filter(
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
  const result = nonAdrSchemaFor(file).safeParse(data);
  return result.success ? undefined : describeIssues(result.error);
}

function nonAdrSchemaFor(file: string): z.ZodType {
  if (file.startsWith(specsFolder)) return landedSpec;
  if (file.startsWith(featuresFolder)) return feature;
  return doc;
}

function missingSpec(
  file: string,
  spec: string,
  { trackedFilesAndFolders }: RepoFiles,
): string | undefined {
  const isIssueUrl = !spec.endsWith(".md");
  if (isIssueUrl) return;
  const target = posix.join(posix.dirname(file), spec);
  if (trackedFilesAndFolders.has(target)) return;
  return `spec: No landed spec at ${target} that git tracks`;
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map(({ path, message }) =>
      path.length > 0 ? `${path.join(".")}: ${message}` : message,
    )
    .join("; ");
}
