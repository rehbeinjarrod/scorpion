import { posix } from "node:path";
import type { RepoPath } from "../git/repo-path.ts";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { adr } from "../schemas/adr.ts";
import { recordStatus } from "../schemas/record.ts";
import type { Lifecycle } from "./judge-move.ts";
import {
  type AdrState,
  adrStates,
  allowedAdrMoves,
  allowedBusinessRuleMoves,
  allowedLandedSpecMoves,
  allowedRequirementMoves,
  type LandedSpecState,
  type RecordState,
} from "./moves.ts";

export const adrLifecycle: Lifecycle<AdrState> = {
  subject: "An ADR",
  covers: (path) => isNonRulesDocIn("docs/architecture/decisions/", path),
  stateOf: (text) => {
    const status = statusIn(text, adr.shape.status);
    return status === undefined ? undefined : adrStateOf(status);
  },
  moves: allowedAdrMoves,
};

export const landedSpecLifecycle: Lifecycle<LandedSpecState> = {
  subject: "A landed spec",
  covers: (path) => isNonRulesDocIn("docs/specs/", path),
  stateOf: () => "landed",
  moves: allowedLandedSpecMoves,
};

const businessRulesFolder = "docs/requirements/business-rules";

export const requirementLifecycle: Lifecycle<RecordState> = {
  subject: "A requirement",
  covers: (path) => isRecordIn("docs/requirements", path),
  stateOf: (text) => statusIn(text, recordStatus),
  moves: allowedRequirementMoves,
};

export const businessRuleLifecycle: Lifecycle<RecordState> = {
  subject: "A business rule",
  covers: (path) => isRecordIn(businessRulesFolder, path),
  stateOf: (text) => statusIn(text, recordStatus),
  moves: allowedBusinessRuleMoves,
};

function statusIn<Status>(
  text: string,
  schema: { safeParse: (data: unknown) => { data?: Status } },
): Status | undefined {
  const front = readFrontMatter(text);
  if (!front.ok || !isMapping(front.data)) return undefined;
  return schema.safeParse(front.data.status).data;
}

function adrStateOf(status: string): AdrState | undefined {
  const state = status.startsWith("superseded by ") ? "superseded" : status;
  return adrStates.find((known) => known === state);
}

const rulesFileName = "AGENTS.md";

function isNonRulesDocIn(folder: string, path: RepoPath): boolean {
  return (
    path.startsWith(folder) &&
    /\.md$/i.test(path) &&
    posix.basename(path) !== rulesFileName
  );
}

function isRecordIn(folder: string, path: RepoPath): boolean {
  return posix.dirname(path) === folder && isNonRulesDocIn(folder, path);
}
