import { posix } from "node:path";
import type { RepoPath } from "../git/repo-path.ts";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { adr } from "../schemas/adr.ts";
import type { Lifecycle } from "./judge-move.ts";
import {
  type AdrState,
  adrStates,
  allowedAdrMoves,
  allowedLandedSpecMoves,
  type LandedSpecState,
} from "./moves.ts";

export const adrLifecycle: Lifecycle<AdrState> = {
  subject: "An ADR",
  covers: (path) => isNonRulesDocIn("docs/architecture/decisions/", path),
  stateOf: (text) => {
    const front = readFrontMatter(text);
    if (!front.ok || !isMapping(front.data)) return undefined;
    const status = adr.shape.status.safeParse(front.data.status);
    return status.success ? adrStateOf(status.data) : undefined;
  },
  moves: allowedAdrMoves,
};

export const landedSpecLifecycle: Lifecycle<LandedSpecState> = {
  subject: "A landed spec",
  covers: (path) => isNonRulesDocIn("docs/specs/", path),
  stateOf: () => "landed",
  moves: allowedLandedSpecMoves,
};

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
