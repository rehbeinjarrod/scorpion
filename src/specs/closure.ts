import { posix } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { branchChanges, fileAt } from "../git/changes.ts";
import type { RepoPath } from "../git/repo-path.ts";
import {
  type LedgerRow,
  ledgerSuffix,
  type StoryLedger,
  storyLedger,
} from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";
import { storyLabel } from "./ledger.ts";

export const closureFolders = ["docs/specs/", "docs/architecture/decisions/"];

type Change = {
  path: RepoPath;
  before: string | undefined;
  after: string | undefined;
};

type Closure = {
  since: string;
  added: Set<string>;
};

type Allowance = {
  covers: (change: Change, closure: Closure) => boolean;
  judge: (change: Change, closure: Closure) => Finding[];
};

const otherLedgers: Allowance = {
  covers: ({ path }, { added }) =>
    isLedger(path) && !added.has(specBeside(path)),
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
    added: addedPaths(changes),
  };
  return [
    ...missingSpec(closure),
    ...changes.flatMap((change) => judge(change, closure)),
  ];
}

function missingSpec({ since, added }: Closure): Finding[] {
  if ([...added].some(isSpec)) return [];
  return [
    {
      rule: "closure-no-spec",
      file: specsFolder,
      message: `A closure lands its spec as a new file, ${specsFolder}<slug>.md; this branch adds none ${since}.`,
    },
  ];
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
  if (
    path.startsWith(specsFolder) &&
    !isLedger(path) &&
    change.before !== undefined
  ) {
    return [
      {
        rule: "closure-landed-spec",
        file: path,
        message: `A closure may not change a landed spec, or any other file already in ${specsFolder} but a ledger; this branch changes ${path} ${since}.`,
      },
    ];
  }
  return [];
}

const specsFolder = "docs/specs/";

function isSpec(path: string): boolean {
  return `${posix.dirname(path)}/` === specsFolder && path.endsWith(".md");
}

function isLedger(path: RepoPath): boolean {
  return path.startsWith(specsFolder) && path.endsWith(ledgerSuffix);
}

function addedPaths(changes: Change[]): Set<string> {
  return new Set(
    changes
      .filter(({ before }) => before === undefined)
      .map(({ path }) => path),
  );
}

function specBeside(ledger: RepoPath): string {
  return `${ledger.slice(0, -ledgerSuffix.length)}.md`;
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
  const old = ledgerIn(before);
  const now = ledgerIn(after);
  if (old === undefined || now === undefined)
    return ledgerFinding(
      `changes ${file}, which isn't a ledger on both sides,`,
    );
  if (old.issue !== now.issue)
    return ledgerFinding(`changes the issue of ${file}`);
  if (old.rows.length !== now.rows.length)
    return ledgerFinding(`adds or removes rows in ${file}`);
  return old.rows.flatMap((row, index) => {
    const next = now.rows[index];
    if (
      next !== undefined &&
      (isDeepStrictEqual(row, next) || isMarkedSuperseded(row, next))
    )
      return [];
    return [
      {
        rule: "closure-ledger-row",
        file,
        property: `rows.${index}`,
        message: `A closure may change another spec's ledger only by marking a row superseded, giving it supersededBy with no tests and null mutation and evalCase; this branch changes story ${storyLabel(row)}'s row otherwise ${since}.`,
      },
    ];
  });
}

function ledgerIn(text: string): StoryLedger | undefined {
  try {
    return storyLedger.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

function isMarkedSuperseded(before: LedgerRow, after: LedgerRow): boolean {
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
