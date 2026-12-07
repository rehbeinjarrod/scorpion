/**
 * What a move may change in the file: anything, only its links' targets, or
 * only the named front-matter lines.
 */
export type MayChange =
  | "anything"
  | "link targets"
  | { readonly lines: readonly string[] };

/** A move a lifecycle allows. `new` and `deleted` are a file that isn't there. */
export type Move<State extends string> = {
  from: State | "new";
  to: State | "deleted";
  mayChange: MayChange;
};

/** An ADR's statuses; `superseded` is any `superseded by ADR-NNNN`. */
export const adrStates = [
  "proposed",
  "accepted",
  "rejected",
  "superseded",
] as const;

export type AdrState = (typeof adrStates)[number];

/** Every move an ADR may make. Any other is forbidden. */
export const adrMoves: readonly Move<AdrState>[] = [
  { from: "new", to: "proposed", mayChange: "anything" },
  { from: "proposed", to: "proposed", mayChange: "anything" },
  { from: "proposed", to: "rejected", mayChange: "anything" },
  { from: "proposed", to: "deleted", mayChange: "anything" },
  {
    from: "proposed",
    to: "accepted",
    mayChange: { lines: ["status", "spec"] },
  },
  { from: "accepted", to: "superseded", mayChange: { lines: ["status"] } },
  { from: "accepted", to: "accepted", mayChange: "link targets" },
  { from: "rejected", to: "rejected", mayChange: "link targets" },
  { from: "superseded", to: "superseded", mayChange: "link targets" },
];

/** A landed spec has one state: every spec in the folder has been built. */
export type LandedSpecState = "landed";

/** Every move a landed spec may make. Any other is forbidden. */
export const landedSpecMoves: readonly Move<LandedSpecState>[] = [
  { from: "new", to: "landed", mayChange: "anything" },
  { from: "landed", to: "landed", mayChange: "link targets" },
];
