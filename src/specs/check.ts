import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { type StoryLedger, storyLedger } from "../schemas/ledger.ts";
import { type LandedSpec, readLandedSpec } from "./landed.ts";
import { testTitles } from "./test-titles.ts";

export type Finding = {
  rule:
    | "ledger-schema"
    | "test-file"
    | "test-title"
    | "ledger-name"
    | "ledger-missing"
    | "spec-name"
    | "story-missing"
    | "story-unknown"
    | "story-part"
    | "closure-path";
  /**
   * The ledger at fault, for `ledger-missing` and `spec-name` the landed
   * spec, or for `closure-path` the changed file, from the working folder,
   * with forward slashes.
   */
  file: string;
  /** Dotted path to the property at fault, when there is one. */
  property?: string;
  message: string;
};

/** A ledger's file name ends with this. */
const ledgerSuffix = ".ledger.json";

/** A landed spec's file name ends with this. */
const specSuffix = ".md";

/**
 * Checks every story ledger in `specsDir`. Named test files are read from
 * `cwd`, the repo root their paths start from; nothing is run. A ledger whose
 * `issue` a landed spec in `specsDir` carries is also checked against that
 * spec; any other is in flight, and meets only the every-ledger rules. A
 * landed spec with no ledger beside it, or not named after its title, is a
 * finding too.
 */
export async function checkSpecs(
  specsDir: string,
  cwd: string,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const names = (await readdir(specsDir)).sort();
  const specs = await readLandedSpecs(specsDir, names);
  /** The landed specs, by the issue each carries; the first one wins. */
  const landed = new Map<string, LandedSpec>();
  for (const spec of specs) {
    if (!landed.has(spec.issue)) landed.set(spec.issue, spec);
    if (spec.name === spec.expectedName) continue;
    findings.push({
      rule: "spec-name",
      file: displayPath(cwd, join(specsDir, spec.name)),
      message:
        spec.expectedName === undefined
          ? `The landed spec ${spec.name} has no # title to be named after`
          : `A landed spec is named in kebab-case after its title, so ${spec.name} must be named ${spec.expectedName}`,
    });
  }
  /** Issues some well-formed ledger carries. */
  const ledgered = new Set<string>();
  /** Ledgers that break the schema, so carry no issue we can read. */
  const malformed = new Set<string>();
  for (const name of names.filter((n) => n.endsWith(ledgerSuffix))) {
    const path = join(specsDir, name);
    const file = displayPath(cwd, path);
    const { findings: found, ledger } = await checkLedger(path, file, cwd);
    findings.push(...found);
    if (ledger) ledgered.add(ledger.issue);
    else malformed.add(name);
    const spec = ledger && landed.get(ledger.issue);
    if (spec) findings.push(...checkLanded(name, file, ledger, spec));
  }
  for (const spec of landed.values()) {
    const expected = ledgerName(spec);
    // A ledger under the expected name that breaks the schema is already a
    // finding; don't also call it missing.
    if (ledgered.has(spec.issue) || malformed.has(expected)) continue;
    findings.push({
      rule: "ledger-missing",
      file: displayPath(cwd, join(specsDir, spec.name)),
      message: `The landed spec ${spec.name} has no ledger; add ${expected} beside it`,
    });
  }
  return findings;
}

/** The landed specs in the folder, by file name. */
async function readLandedSpecs(
  specsDir: string,
  names: string[],
): Promise<LandedSpec[]> {
  const landed: LandedSpec[] = [];
  for (const name of names.filter((n) => n.endsWith(specSuffix))) {
    const text = await readFile(join(specsDir, name), "utf8");
    const spec = readLandedSpec(name, text);
    if (spec) landed.push(spec);
  }
  return landed;
}

/** The rules a ledger meets once its spec has landed. */
function checkLanded(
  name: string,
  file: string,
  ledger: StoryLedger,
  spec: LandedSpec,
): Finding[] {
  const findings: Finding[] = [];
  const expected = ledgerName(spec);
  if (name !== expected) {
    findings.push({
      rule: "ledger-name",
      file,
      message: `The landed spec ${spec.name} carries this ledger's issue, so the ledger must be named ${expected}`,
    });
  }
  /** Each story's rows, with their indexes, in ledger order. */
  const rowsByStory = new Map<number, { index: number; part?: string }[]>();
  for (const [index, row] of ledger.rows.entries()) {
    if (!spec.stories.has(row.story)) {
      findings.push({
        rule: "story-unknown",
        file,
        property: `rows.${index}.story`,
        message: `Row ${index} names story ${row.story}, which ${spec.name} doesn't have`,
      });
    }
    const rows = rowsByStory.get(row.story) ?? [];
    rows.push(row.part === undefined ? { index } : { index, part: row.part });
    rowsByStory.set(row.story, rows);
  }
  for (const [story, rows] of rowsByStory) {
    if (rows.length < 2) continue;
    const seen = new Set<string>();
    for (const { index, part } of rows) {
      if (part === undefined) {
        findings.push({
          rule: "story-part",
          file,
          property: `rows.${index}.part`,
          message: `Story ${story} is split over ${rows.length} rows, but row ${index} has no part label`,
        });
      } else if (seen.has(part)) {
        findings.push({
          rule: "story-part",
          file,
          property: `rows.${index}.part`,
          message: `Story ${story} has more than one row labelled part "${part}"`,
        });
      }
      if (part !== undefined) seen.add(part);
    }
  }
  for (const story of [...spec.stories].sort((a, b) => a - b)) {
    if (!rowsByStory.has(story)) {
      findings.push({
        rule: "story-missing",
        file,
        message: `Story ${story} of ${spec.name} has no row`,
      });
    }
  }
  return findings;
}

/**
 * The rules every ledger meets, landed or in flight, and the ledger itself
 * when it matches the schema.
 */
async function checkLedger(
  path: string,
  file: string,
  cwd: string,
): Promise<{ findings: Finding[]; ledger?: StoryLedger }> {
  let data: unknown;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      findings: [
        { rule: "ledger-schema", file, message: `Not JSON: ${reason}` },
      ],
    };
  }
  const parsed = storyLedger.safeParse(data);
  if (!parsed.success) {
    const findings = parsed.error.issues.map((issue) => {
      const finding: Finding = {
        rule: "ledger-schema",
        file,
        message: issue.message,
      };
      if (issue.path.length > 0) finding.property = issue.path.join(".");
      return finding;
    });
    return { findings };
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
  return { findings, ledger: parsed.data };
}

/** The file name a landed spec's ledger must have. */
function ledgerName(spec: LandedSpec): string {
  return `${spec.name.slice(0, -specSuffix.length)}${ledgerSuffix}`;
}

async function readTitles(path: string): Promise<Set<string> | null> {
  try {
    return testTitles(await readFile(path, "utf8"));
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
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
