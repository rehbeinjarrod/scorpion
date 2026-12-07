import { posix } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { adr } from "../schemas/adr.ts";
import type { Lifecycle } from "./judge-move.ts";
import {
  type AdrState,
  adrMoves,
  adrStates,
  type LandedSpecState,
  landedSpecMoves,
} from "./moves.ts";

/** An ADR's lifecycle, read from its `status`. */
export const adrLifecycle: Lifecycle<AdrState> = {
  noun: "An ADR",
  covers: (path) => isDocIn("docs/architecture/decisions/", path),
  stateOf: (text) => {
    const front = readFrontMatter(text);
    if (!front.ok || !isMapping(front.data)) return undefined;
    const status = adr.shape.status.safeParse(front.data.status);
    if (!status.success) return undefined;
    // `superseded by ADR-NNNN` is the one status of several words.
    const [word] = status.data.split(" ");
    return adrStates.find((state) => state === word);
  },
  moves: adrMoves,
};

/** A landed spec's lifecycle: being in the folder is what makes it landed. */
export const landedSpecLifecycle: Lifecycle<LandedSpecState> = {
  noun: "A landed spec",
  covers: (path) => isDocIn("docs/specs/", path),
  stateOf: () => "landed",
  moves: landedSpecMoves,
};

/** Whether `path` is a Markdown file in `folder`, other than its rules file. */
function isDocIn(folder: string, path: string): boolean {
  return (
    path.startsWith(folder) &&
    /\.md$/i.test(path) &&
    posix.basename(path) !== "AGENTS.md"
  );
}
