import * as z from "zod";
import type { Verdict } from "../schemas/eval-ledger.ts";
import type { LedgerRow } from "../schemas/ledger.ts";
import { reasonOf } from "./files.ts";

export const passKTag = "pass-k";

export const passKRuns = 5;

export const agreementPassMark = 0.9;

export const entriesFile = "entries.json";

const entry = z.strictObject({
  story: z.int().positive(),
  part: z.string().min(1).nullable(),
  class: z.enum(["done", "test", "enforcer", "eval-only"]),
  clause: z.int().min(0).max(4),
});

const entries = z.array(entry).min(1);

type Entry = z.infer<typeof entry>;

export type Classing = { part: string | null; class: string };

function key({ part, class: cls }: Classing): string {
  return `${part ?? ""}:${cls}`;
}

function sorted(classings: Iterable<Classing>): Classing[] {
  const distinct = new Map(
    [...classings].map(({ part, class: cls }) => [
      key({ part, class: cls }),
      { part, class: cls },
    ]),
  );
  return [...distinct.values()].sort((a, b) => key(a).localeCompare(key(b)));
}

function sameSet(a: Classing[], b: Classing[]): boolean {
  return a.map(key).join("\n") === b.map(key).join("\n");
}

export type Scored =
  | {
      ok: true;
      agreement: number;
      consensus: Map<number, Classing[] | null>;
    }
  | { ok: false; reason: string };

function readEntries(
  text: string | undefined,
  run: number,
): Entry[] | { reason: string } {
  if (text === undefined)
    return { reason: `run ${run} left no ${entriesFile}` };
  try {
    return entries.parse(JSON.parse(text));
  } catch (error) {
    return {
      reason: `run ${run}'s ${entriesFile} is malformed: ${reasonOf(error)}`,
    };
  }
}

export function scoreRuns(kept: readonly (string | undefined)[]): Scored {
  const runs: Entry[][] = [];
  for (const [i, text] of kept.entries()) {
    const read = readEntries(text, i + 1);
    if (!Array.isArray(read)) return { ok: false, reason: read.reason };
    runs.push(read);
  }
  const stories = [
    ...new Set(runs.flatMap((run) => run.map((e) => e.story))),
  ].sort((a, b) => a - b);
  const consensus = new Map<number, Classing[] | null>();
  for (const story of stories) {
    const sets = runs.map((run) =>
      sorted(run.filter((e) => e.story === story)),
    );
    const [first = []] = sets;
    const agrees = sets.every((set) => set.length > 0 && sameSet(set, first));
    consensus.set(story, agrees ? first : null);
  }
  const agreed = [...consensus.values()].filter((c) => c !== null).length;
  return { ok: true, agreement: agreed / stories.length, consensus };
}

export function agreementVerdict(agreement: number): Verdict {
  return agreement >= agreementPassMark ? "pass" : "fail";
}

export type LedgerMismatch = {
  story: number;
  consensus: Classing[] | null;
  ledger: Classing[];
};

export function ledgerAgreement(
  consensus: ReadonlyMap<number, Classing[] | null>,
  rows: readonly LedgerRow[],
): { agreement: number; mismatches: LedgerMismatch[] } {
  const ledger = new Map<number, Classing[]>();
  for (const row of rows) {
    if (row.supersededBy !== undefined) continue;
    const classing = { part: row.part ?? null, class: row.class };
    ledger.set(row.story, sorted([...(ledger.get(row.story) ?? []), classing]));
  }
  const stories = [...new Set([...consensus.keys(), ...ledger.keys()])].sort(
    (a, b) => a - b,
  );
  const mismatches = stories.flatMap((story) => {
    const agreed = consensus.get(story) ?? null;
    const recorded = ledger.get(story) ?? [];
    return agreed !== null && sameSet(agreed, recorded)
      ? []
      : [{ story, consensus: agreed, ledger: recorded }];
  });
  return {
    agreement: (stories.length - mismatches.length) / stories.length,
    mismatches,
  };
}

const landedSpec = /^docs\/specs\/[^/]+\.md$/;

export function landedSpecsOf(inputs: readonly string[]): string[] {
  return inputs.filter((input) => landedSpec.test(input));
}
