import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { displayPath } from "../markdown/links.ts";
import { rowNamesClaim, sameStory } from "../markdown/supersedes.ts";
import { ledgerSuffix, type StoryLedger } from "../schemas/ledger.ts";
import { type LandedSpec, readLandedSpec } from "./landed.ts";
import {
  ledgerNames,
  readIfFile,
  readLedger,
  staleMutation,
  storyLabel,
} from "./ledger.ts";
import { readTestFile, type TestFile } from "./test-file.ts";

export type Finding =
  | LedgerFinding
  | LandedSpecFinding
  | SupersedesFinding
  | ClosureFinding;

type LedgerFinding = {
  rule:
    | "ledger-schema"
    | "test-file"
    | "test-syntax"
    | "test-title"
    | "ledger-name"
    | "story-missing"
    | "story-unknown"
    | "story-part"
    | "successor-ledger"
    | "successor-story"
    | "successor-unlisted"
    | "mutation-file"
    | "mutation-text"
    | "mutation-uncaught"
    | "test-catches-nothing"
    | "test-fails"
    | "test-not-run";
  file: string;
  property?: string;
  message: string;
};

type LandedSpecFinding = WholeFileFinding<"ledger-missing" | "spec-name">;

type SupersedesFinding = WholeFileFinding<
  | "supersedes-line"
  | "supersedes-ledger"
  | "supersedes-story"
  | "supersedes-by"
  | "supersedes-unmatched"
>;

type ClosureFinding =
  | WholeFileFinding<
      | "closure-no-spec"
      | "closure-path"
      | "closure-landed-spec"
      | "closure-ledger"
    >
  | {
      rule: "closure-ledger-row";
      file: string;
      property: string;
      message: string;
    };

type WholeFileFinding<Rule> = {
  rule: Rule;
  file: string;
  property?: never;
  message: string;
};

const specSuffix = ".md";

type ReadLedger = { file: string; ledger: StoryLedger };

export async function checkSpecs(
  specsDir: string,
  cwd: string,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const names = (await readdir(specsDir)).sort();
  const specs = await readLandedSpecs(specsDir, names);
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
          : `A landed spec is named in kebab-case after its title, with no number, as its issue is its stable identifier: rename ${spec.name} to ${spec.expectedName}`,
    });
  }
  const malformed = new Set<string>();
  const ledgers = new Map<string, ReadLedger>();
  const testFiles = new Map<string, TestFile | null>();
  for (const name of await ledgerNames(specsDir)) {
    const path = join(specsDir, name);
    const file = displayPath(cwd, path);
    const { findings: found, ledger } = await checkLedger(
      path,
      file,
      cwd,
      testFiles,
    );
    findings.push(...found);
    if (ledger) ledgers.set(name, { file, ledger });
    else malformed.add(name);
    const spec = ledger && landed.get(ledger.issue);
    if (spec) findings.push(...checkLanded(name, file, ledger, spec));
  }
  for (const { file, ledger } of ledgers.values()) {
    findings.push(...checkSuccessors(file, ledger, landed, ledgers));
  }
  for (const spec of landed.values()) {
    const file = displayPath(cwd, join(specsDir, spec.name));
    findings.push(...checkSupersedes(file, spec, landed, ledgers));
  }
  const ledgered = new Set([...ledgers.values()].map((l) => l.ledger.issue));
  for (const spec of landed.values()) {
    const expected = ledgerName(spec);
    if (ledgered.has(spec.issue) || malformed.has(expected)) continue;
    findings.push({
      rule: "ledger-missing",
      file: displayPath(cwd, join(specsDir, spec.name)),
      message: `The landed spec ${spec.name} has no ledger; add ${expected} beside it`,
    });
  }
  return findings;
}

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
  const rowsByStory = new Map<
    number,
    { index: number; part: string | undefined }[]
  >();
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
    rows.push({ index, part: row.part });
    rowsByStory.set(row.story, rows);
  }
  for (const [story, rows] of rowsByStory) {
    if (rows.length < 2) continue;
    const seen = new Set<string | undefined>();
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
      seen.add(part);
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

function checkSuccessors(
  file: string,
  ledger: StoryLedger,
  landed: Map<string, LandedSpec>,
  ledgers: Map<string, ReadLedger>,
): Finding[] {
  const findings: Finding[] = [];
  for (const [index, row] of ledger.rows.entries()) {
    const successor = row.supersededBy;
    if (!successor) continue;
    const property = `rows.${index}.supersededBy`;
    const spec = landed.get(successor.issue);
    const rows = spec && ledgers.get(ledgerName(spec))?.ledger.rows;
    if (!spec || !rows) {
      findings.push({
        rule: "successor-ledger",
        file,
        property: `${property}.issue`,
        message: spec
          ? `Story ${storyLabel(row)} is superseded by ${spec.name}, which has no landed ledger`
          : `Story ${storyLabel(row)} is superseded by ${successor.issue}, which no landed spec carries`,
      });
      continue;
    }
    const parts = rows
      .filter((r) => r.story === successor.story)
      .map((r) => r.part);
    const named = `story ${storyLabel(successor)} of ${spec.name}`;
    if (parts.length === 0) {
      findings.push({
        rule: "successor-story",
        file,
        property: `${property}.story`,
        message: `Story ${storyLabel(row)} is superseded by ${named}, whose ledger has no row for it`,
      });
    } else if (!parts.includes(successor.part)) {
      findings.push({
        rule: "successor-story",
        file,
        property: `${property}.part`,
        message: `Story ${storyLabel(row)} is superseded by ${named}, ${successor.part === undefined ? "which is split: name the part that took over" : "whose ledger has no row for it"}`,
      });
    } else if (
      !spec.supersedes.some(
        ({ claim }) =>
          claim?.issue === ledger.issue &&
          rowNamesClaim(row, claim, successor.issue),
      )
    ) {
      findings.push({
        rule: "successor-unlisted",
        file,
        property,
        message: `Story ${storyLabel(row)} is superseded by ${named}, whose Supersedes section doesn't list it`,
      });
    }
  }
  return findings;
}

const supersedesForm =
  "`- [<spec title>](<issue URL>) story <n>[, part <x>]: by story <m>[, part <y>]`";

function checkSupersedes(
  file: string,
  spec: LandedSpec,
  landed: Map<string, LandedSpec>,
  ledgers: Map<string, ReadLedger>,
): Finding[] {
  const findings: Finding[] = [];
  const ownRows = ledgers.get(ledgerName(spec))?.ledger.rows;
  for (const { source, claim } of spec.supersedes) {
    const quoted = `"${source}"`;
    if (!claim) {
      findings.push({
        rule: "supersedes-line",
        file,
        message: `The Supersedes line ${quoted} must read ${supersedesForm}`,
      });
      continue;
    }
    const { superseded, by } = claim;
    if (!(ownRows ?? []).some((r) => sameStory(r, by))) {
      findings.push({
        rule: "supersedes-by",
        file,
        message: `The Supersedes line ${quoted} names story ${storyLabel(by)} as the successor, which isn't one of ${spec.name}'s own`,
      });
    }
    const old = landed.get(claim.issue);
    const oldLedger = old && ledgers.get(ledgerName(old));
    if (!old || !oldLedger) {
      findings.push({
        rule: "supersedes-ledger",
        file,
        message: `The Supersedes line ${quoted} names ${old ? old.name : claim.issue}, which has no landed ledger`,
      });
      continue;
    }
    const named = `story ${storyLabel(superseded)} of ${old.name}`;
    const row = oldLedger.ledger.rows.find((r) => sameStory(r, superseded));
    if (!row) {
      findings.push({
        rule: "supersedes-story",
        file,
        message: `The Supersedes line ${quoted} names ${named}, whose ledger has no row for it`,
      });
      continue;
    }
    if (!rowNamesClaim(row, claim, spec.issue)) {
      findings.push({
        rule: "supersedes-unmatched",
        file,
        message: `The Supersedes line ${quoted} names ${named}, whose row's supersededBy doesn't name story ${storyLabel(by)} of ${spec.name}`,
      });
    }
  }
  return findings;
}

const finishBuildHint =
  ". If your diff broke this row, call the `finish-build` skill before you edit it";

function pointToFinishBuild(finding: Finding): Finding {
  return { ...finding, message: `${finding.message}${finishBuildHint}` };
}

async function checkLedger(
  path: string,
  file: string,
  cwd: string,
  testFiles: Map<string, TestFile | null>,
): Promise<{ findings: Finding[]; ledger?: StoryLedger }> {
  const { ledger, findings } = await readLedger(path, file);
  if (!ledger) return { findings };
  for (const [r, row] of ledger.rows.entries()) {
    for (const [t, named] of row.tests.entries()) {
      const property = `rows.${r}.tests.${t}`;
      let testFile = testFiles.get(named.file);
      if (testFile === undefined) {
        const source = await readIfFile(resolve(cwd, named.file));
        testFile = source === null ? null : readTestFile(source);
        testFiles.set(named.file, testFile);
      }
      if (testFile === null) {
        findings.push({
          rule: "test-file",
          file,
          property: `${property}.file`,
          message: `Story ${storyLabel(row)} names a test in ${named.file}, which doesn't exist${finishBuildHint}`,
        });
      } else if (!testFile.ok) {
        findings.push({
          rule: "test-syntax",
          file,
          property: `${property}.file`,
          message: `Story ${storyLabel(row)} names a test in ${named.file}, which can't be parsed: ${testFile.message}`,
        });
      } else if (!testFile.tests.some(({ title }) => title === named.name)) {
        findings.push({
          rule: "test-title",
          file,
          property: `${property}.name`,
          message: `Story ${storyLabel(row)} names the test "${named.name}", but ${named.file} has no test( or it( with that title${finishBuildHint}`,
        });
      }
    }
    for (const [m, mutation] of (row.mutation ?? []).entries()) {
      const source = await readIfFile(resolve(cwd, mutation.file));
      const stale = staleMutation(mutation, source, {
        file,
        property: `rows.${r}.mutation.${m}`,
        story: storyLabel(row),
      });
      const isGone = !source?.includes(mutation.text);
      if (stale) findings.push(isGone ? pointToFinishBuild(stale) : stale);
    }
  }
  return { findings, ledger };
}

function ledgerName(spec: LandedSpec): string {
  return `${spec.name.slice(0, -specSuffix.length)}${ledgerSuffix}`;
}
