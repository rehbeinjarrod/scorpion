export type MayChange =
  | "anything"
  | "link targets"
  | {
      readonly lines?: readonly string[];
      readonly linkTargets?: true;
      readonly growingList?: string;
      readonly growingSupersedes?: true;
      readonly deletableSentence?: string;
    };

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

export type RecordState = "draft" | "approved" | "superseded" | "retired";

const recordStatusOnly = { lines: ["status"] };
const recordLinkTargets = "link targets";

function recordMoves(
  approvedMayChange: MayChange,
): readonly Move<RecordState>[] {
  return [
    { from: "new", to: "draft", mayChange: "anything" },
    { from: "draft", to: "draft", mayChange: "anything" },
    { from: "draft", to: "deleted", mayChange: "anything" },
    { from: "draft", to: "retired", mayChange: "anything" },
    { from: "draft", to: "approved", mayChange: recordStatusOnly },
    { from: "approved", to: "approved", mayChange: approvedMayChange },
    {
      from: "approved",
      to: "superseded",
      mayChange: { lines: ["status", "superseded-by"] },
    },
    { from: "approved", to: "retired", mayChange: recordStatusOnly },
    { from: "superseded", to: "superseded", mayChange: recordLinkTargets },
    { from: "retired", to: "retired", mayChange: recordLinkTargets },
  ];
}

export const allowedRequirementMoves = recordMoves({
  lines: ["priority", "category", "quality", "depends-on"],
  linkTargets: true,
});

export const allowedBusinessRuleMoves = recordMoves(recordLinkTargets);

export type LandedSpecState = "landed";

const landedSpecEdits = {
  growingList: "requirements",
  growingSupersedes: true,
  deletableSentence: "It names no requirements.",
  linkTargets: true,
} as const;

export const allowedLandedSpecMoves: readonly Move<LandedSpecState>[] = [
  { from: "new", to: "landed", mayChange: "anything" },
  { from: "landed", to: "landed", mayChange: landedSpecEdits },
];
