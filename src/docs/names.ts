import { posix } from "node:path";
import type { RepoFiles } from "./files.ts";

export type DocNameFinding = {
  rule: "doc-name";
  file: string;
  message: string;
};

const exactCaseNames = [
  "AGENTS.md",
  "CLAUDE.md",
  "CONTEXT.md",
  "README.md",
  "SKILL.md",
];

const kebabCase = /^[a-z\d]+(?:-[a-z\d]+)*\.md$/;

export function checkDocNames({ committedDocs }: RepoFiles): DocNameFinding[] {
  const findings: DocNameFinding[] = [];
  for (const file of committedDocs) {
    const message = problemWith(posix.basename(file));
    if (message !== undefined)
      findings.push({ rule: "doc-name", file, message });
  }
  return findings;
}

function problemWith(name: string): string | undefined {
  const requiredName = exactCaseNames.find(
    (exactCaseName) => exactCaseName.toLowerCase() === name.toLowerCase(),
  );
  if (requiredName !== undefined) {
    return name === requiredName
      ? undefined
      : `${name} must be named ${requiredName}, in exactly that case`;
  }
  return kebabCase.test(name)
    ? undefined
    : `${name} isn't named in kebab-case, such as my-doc.md`;
}
