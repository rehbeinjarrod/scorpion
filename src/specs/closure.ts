import { posix } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { branchChanges, fileAt } from "../git/changes.ts";
import { type RepoPath, repoPath } from "../git/repo-path.ts";
import { ledgerSuffix } from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";
import { ledgerBeside } from "./ledger.ts";

export const closureFolders = ["docs/specs/", "docs/architecture/decisions/"];

type Change = {
  path: RepoPath;
  before: string | undefined;
  after: string | undefined;
};

type Closure = {
  since: string;
  ownLedgers: Set<RepoPath>;
};

type Allowance = {
  covers: (change: Change, closure: Closure) => boolean;
  judge: (change: Change, closure: Closure) => Finding[];
};

const otherLedgers: Allowance = {
  covers: (change, { ownLedgers }) =>
    isLedger(change.path) && !ownLedgers.has(change.path),
  judge: judgeOtherLedger,
};

const allowances: Allowance[] = [otherLedgers];

export async function checkClosure(
  repoRoot: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const { mergeBase, paths } = await branchChanges(repoRoot, base, gitEnv);
  const changes = await Promise.all(
    paths.map(
      async (path): Promise<Change> => ({
        path,
        before: await fileAt(repoRoot, mergeBase, path, gitEnv),
        after: await fileAt(repoRoot, "HEAD", path, gitEnv),
      }),
    ),
  );
  const closure: Closure = {
    since: `since its merge base with ${base}`,
    ownLedgers: ownLedgersOf(changes),
  };
  return changes.flatMap((change) => judge(change, closure));
}

function judge(change: Change, closure: Closure): Finding[] {
  const allowance = allowances.find((each) => each.covers(change, closure));
  if (allowance !== undefined) return allowance.judge(change, closure);
  const { path } = change;
  const { since } = closure;
  if (!closureFolders.some((folder) => path.startsWith(folder))) {
    return [
      {
        rule: "closure-path",
        file: path,
        message: `A closure may change only ${closureFolders.join(" and ")}; this branch changes ${path} ${since}.`,
      },
    ];
  }
  if (isSpec(path) && change.before !== undefined) {
    return [
      {
        rule: "closure-landed-spec",
        file: path,
        message: `A closure may not change a landed spec; this branch changes ${path} ${since}.`,
      },
    ];
  }
  return [];
}

const specsFolder = "docs/specs/";

function isSpec(path: RepoPath): boolean {
  return (
    path.startsWith(specsFolder) &&
    path.endsWith(".md") &&
    posix.basename(path) !== "AGENTS.md"
  );
}

function isLedger(path: RepoPath): boolean {
  return path.startsWith(specsFolder) && path.endsWith(ledgerSuffix);
}

function ownLedgersOf(changes: Change[]): Set<RepoPath> {
  return new Set(
    changes
      .filter(({ path, before }) => before === undefined && isSpec(path))
      .map(({ path }) => repoPath(ledgerBeside(path))),
  );
}

function judgeOtherLedger(change: Change, { since }: Closure): Finding[] {
  const { path: file, before, after } = change;
  const ledgerFinding = (what: string): Finding[] => [
    {
      rule: "closure-ledger",
      file,
      message: `A closure may change another spec's ledger only by marking rows superseded; this branch ${what} ${since}.`,
    },
  ];
  if (before === undefined)
    return ledgerFinding(`adds ${file}, a ledger beside no spec it lands,`);
  if (after === undefined) return ledgerFinding(`deletes ${file}`);
  const old = rowsOf(before);
  const now = rowsOf(after);
  if (old === undefined || now === undefined)
    return ledgerFinding(
      `changes ${file}, which isn't JSON with rows on both sides,`,
    );
  if (
    !isDeepStrictEqual({ ...old.ledger, rows: [] }, { ...now.ledger, rows: [] })
  )
    return ledgerFinding(`changes more than its rows in ${file}`);
  if (old.rows.length !== now.rows.length)
    return ledgerFinding(`adds or removes rows in ${file}`);
  return old.rows.flatMap((row, index) => {
    const next = now.rows[index];
    if (isDeepStrictEqual(row, next) || isMarkedSuperseded(row, next))
      return [];
    return [
      {
        rule: "closure-ledger-row",
        file,
        property: `rows.${index}`,
        message: `A closure may change another spec's ledger only by marking a row superseded, giving it supersededBy with no tests and null mutation and evalCase; this branch changes story ${storyOf(row)}'s row otherwise ${since}.`,
      },
    ];
  });
}

type Row = Record<string, unknown>;

function rowsOf(text: string): { ledger: Row; rows: unknown[] } | undefined {
  let ledger: unknown;
  try {
    ledger = JSON.parse(text);
  } catch {
    return;
  }
  if (!isRecord(ledger) || !Array.isArray(ledger.rows)) return;
  return { ledger, rows: ledger.rows };
}

function isMarkedSuperseded(before: unknown, after: unknown): boolean {
  if (!isRecord(before) || !isRecord(after) || "supersededBy" in before)
    return false;
  const { supersededBy, ...rest } = after;
  return (
    supersededBy !== undefined &&
    isDeepStrictEqual(rest, {
      ...before,
      tests: [],
      mutation: null,
      evalCase: null,
    })
  );
}

function storyOf(row: unknown): string {
  if (!isRecord(row)) return "an unreadable";
  return `${row.story}${typeof row.part === "string" ? row.part : ""}`;
}

function isRecord(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
