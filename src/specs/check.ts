import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { storyLedger } from "../schemas/ledger.ts";
import { testTitles } from "./test-titles.ts";

export type Finding = {
  rule: "ledger-schema" | "test-file" | "test-title";
  /** The ledger at fault, from the working folder, with forward slashes. */
  file: string;
  /** Dotted path to the property at fault, when there is one. */
  property?: string;
  message: string;
};

/** A ledger's file name ends with this. */
const ledgerSuffix = ".ledger.json";

/**
 * Checks every story ledger in `specsDir`. Named test files are read from
 * `cwd`, the repo root their paths start from; nothing is run.
 */
export async function checkSpecs(
  specsDir: string,
  cwd: string,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const names = (await readdir(specsDir)).filter((n) =>
    n.endsWith(ledgerSuffix),
  );
  for (const name of names.sort()) {
    const path = join(specsDir, name);
    findings.push(...(await checkLedger(path, cwd)));
  }
  return findings;
}

/** The rules every ledger meets, landed or in flight. */
async function checkLedger(path: string, cwd: string): Promise<Finding[]> {
  const file = displayPath(cwd, path);
  let data: unknown;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return [{ rule: "ledger-schema", file, message: `Not JSON: ${reason}` }];
  }
  const parsed = storyLedger.safeParse(data);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => {
      const finding: Finding = {
        rule: "ledger-schema",
        file,
        message: issue.message,
      };
      if (issue.path.length > 0) finding.property = issue.path.join(".");
      return finding;
    });
  }
  const findings: Finding[] = [];
  /** Each test file's titles, or null when it's missing; read once each. */
  const titlesByFile = new Map<string, Set<string> | null>();
  for (const [r, row] of parsed.data.rows.entries()) {
    for (const [t, named] of row.tests.entries()) {
      const property = `rows.${r}.tests.${t}`;
      if (!titlesByFile.has(named.file)) {
        titlesByFile.set(
          named.file,
          await readTitles(resolve(cwd, named.file)),
        );
      }
      const titles = titlesByFile.get(named.file);
      if (titles === null || titles === undefined) {
        findings.push({
          rule: "test-file",
          file,
          property: `${property}.file`,
          message: `Story ${storyLabel(row)} names a test in ${named.file}, which doesn't exist`,
        });
      } else if (!titles.has(named.name)) {
        findings.push({
          rule: "test-title",
          file,
          property: `${property}.name`,
          message: `Story ${storyLabel(row)} names the test "${named.name}", but ${named.file} has no test( or it( with that title`,
        });
      }
    }
  }
  return findings;
}

async function readTitles(path: string): Promise<Set<string> | null> {
  try {
    return testTitles(await readFile(path, "utf8"));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EISDIR") return null;
    throw error;
  }
}

function storyLabel(row: { story: number; part?: string | undefined }): string {
  return `${row.story}${row.part ?? ""}`;
}

/** A path from the working folder, with forward slashes. */
function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}
