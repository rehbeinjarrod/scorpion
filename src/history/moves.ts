export type MayChange =
  | "anything"
  | "link targets"
  | { readonly lines: readonly string[] };

type NotYetThere = "new";
type NoLongerThere = "deleted";

export type Move<State extends string> = {
  from: State | NotYetThere;
  to: State | NoLongerThere;
  mayChange: MayChange;
};

export const adrStates = [
  "proposed",
  "accepted",
  "rejected",
  "superseded",
] as const;

export type AdrState = (typeof adrStates)[number];

export const allowedAdrMoves: readonly Move<AdrState>[] = [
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

export type LandedSpecState = "landed";

export const allowedLandedSpecMoves: readonly Move<LandedSpecState>[] = [
  { from: "new", to: "landed", mayChange: "anything" },
  { from: "landed", to: "landed", mayChange: "link targets" },
];
