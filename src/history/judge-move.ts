import { changesOnly, describeLimit } from "./edits.ts";
import type { Move } from "./moves.ts";

/** A kind of Markdown file whose changes are held to a table of moves. */
export type Lifecycle<State extends string> = {
  /** What to call such a file in a message, e.g. "An ADR". */
  noun: string;
  /** Whether the file at this path from the repo root is one. */
  covers: (path: string) => boolean;
  /** The state a file's text records, or undefined when it records none. */
  stateOf: (text: string) => State | undefined;
  moves: readonly Move<State>[];
};

/**
 * What is wrong with a covered file going from `before` to `after`, each its
 * text or undefined when it isn't there; or undefined when nothing is.
 */
export function problemWithMove<State extends string>(
  { noun, stateOf, moves }: Lifecycle<State>,
  before: string | undefined,
  after: string | undefined,
): string | undefined {
  const from = before === undefined ? "new" : stateOf(before);
  const to = after === undefined ? "deleted" : stateOf(after);
  if (from === undefined || to === undefined) {
    const when = from === undefined ? "at the merge base" : "on this branch";
    return `${noun} needs a valid status, and this one has none ${when}`;
  }
  const move = moves.find((m) => m.from === from && m.to === to);
  if (!move) return `${noun} can't go from ${from} to ${to}`;
  const { mayChange } = move;
  if (before === undefined || after === undefined || mayChange === "anything")
    return;
  if (changesOnly(mayChange, before, after)) return;
  const going = from === to ? `that is ${from}` : `going from ${from} to ${to}`;
  return `${noun} ${going} may change ${describeLimit(mayChange)}`;
}
