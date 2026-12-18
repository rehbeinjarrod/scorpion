import type { RepoPath } from "../git/repo-path.ts";
import {
  changesOnly,
  mayChangePhrase,
  type SupersededOnBase,
} from "./edits.ts";
import type { Move } from "./moves.ts";

export type TextIfPresent = string | undefined;

export type Lifecycle<State extends string> = {
  subject: string;
  covers: (path: RepoPath) => boolean;
  stateOf: (text: string) => State | undefined;
  moves: readonly Move<State>[];
};

export function problemWithMove<State extends string>(
  { subject, stateOf, moves }: Lifecycle<State>,
  before: TextIfPresent,
  after: TextIfPresent,
  supersededOnBase?: SupersededOnBase,
): string | undefined {
  const from = before === undefined ? "new" : stateOf(before);
  const to = after === undefined ? "deleted" : stateOf(after);
  if (from === undefined || to === undefined) {
    const when = from === undefined ? "at the merge base" : "on this branch";
    return `${subject} needs a valid status, and this one has none ${when}`;
  }
  const move = moves.find((m) => m.from === from && m.to === to);
  if (!move) return `${subject} can't go from ${from} to ${to}`;
  const { mayChange } = move;
  if (before === undefined || after === undefined || mayChange === "anything")
    return;
  if (changesOnly(mayChange, before, after, supersededOnBase)) return;
  const going = from === to ? `that is ${from}` : `going from ${from} to ${to}`;
  return `${subject} ${going} ${mayChangePhrase(mayChange)}`;
}
