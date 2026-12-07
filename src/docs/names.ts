import { posix } from "node:path";
import type { RepoFiles } from "./files.ts";

export type DocNameFinding = {
  rule: "doc-name";
  /** Path from the repo root, with forward slashes. */
  file: string;
  message: string;
};

/** Names that tools look for, in exactly this case. */
const fixedNames = [
  "AGENTS.md",
  "CLAUDE.md",
  "CONTEXT.md",
  "README.md",
  "SKILL.md",
];

const kebabCase = /^[a-z\d]+(?:-[a-z\d]+)*\.md$/;

/**
 * Checks the file name of every committed doc, but not its folders' names: it
 * must be kebab-case, or one of the fixed names in exactly its case.
 */
export function checkDocNames({ docs }: RepoFiles): DocNameFinding[] {
  const findings: DocNameFinding[] = [];
  for (const file of docs) {
    const message = problemWith(posix.basename(file));
    if (message !== undefined)
      findings.push({ rule: "doc-name", file, message });
  }
  return findings;
}

/** What is wrong with a doc's file name, or `undefined` when nothing is. */
function problemWith(name: string): string | undefined {
  const fixed = fixedNames.find(
    (fixedName) => fixedName.toLowerCase() === name.toLowerCase(),
  );
  if (fixed !== undefined) {
    return name === fixed
      ? undefined
      : `${name} must be named ${fixed}, in exactly that case`;
  }
  return kebabCase.test(name)
    ? undefined
    : `${name} isn't named in kebab-case, such as my-doc.md`;
}
