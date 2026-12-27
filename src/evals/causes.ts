import {
  type CaseEnvironment,
  type HashedCase,
  listed,
} from "./environment.ts";
import type { FilesToLay } from "./repo-files.ts";
import { ledgerPath, type Pins, type Sources } from "./sources.ts";

export type BuiltCases = {
  cases: ReadonlyMap<string, HashedCase>;
  sources: Sources;
};

export function byFolder(
  built: readonly HashedCase[],
): Map<string, HashedCase> {
  return new Map(built.map((each) => [each.evalCase.folder, each]));
}

export const newCase = "new case";

const pinFiles: Record<keyof Pins, string> = {
  model: ledgerPath,
  judgeModel: ledgerPath,
  cliVersion: "package.json",
};

export async function causesOf(
  folder: string,
  before: BuiltCases,
  now: BuiltCases,
): Promise<string[]> {
  const was = before.cases.get(folder)?.environment;
  const is = now.cases.get(folder)?.environment;
  if (was === undefined || is === undefined) return [newCase];
  const causes = new Set(changedPinFiles(was.pins, is.pins));
  for (const origin of changedOrigins(was, is))
    if (await moved(origin, before.sources, now.sources)) causes.add(origin);
  return [...causes].sort();
}

function changedPinFiles(was: Pins, is: Pins): string[] {
  const pins: (keyof Pins)[] = ["model", "judgeModel", "cliVersion"];
  return pins.filter((pin) => was[pin] !== is[pin]).map((pin) => pinFiles[pin]);
}

function changedOrigins(was: CaseEnvironment, is: CaseEnvironment): string[] {
  return [
    ...originsOfChanges(was.workspace, is.workspace),
    ...originsOfChanges(was.plugin, is.plugin),
  ];
}

function originsOfChanges(was: FilesToLay, is: FilesToLay): string[] {
  const origins = new Set<string>();
  for (const path of new Set([...was.keys(), ...is.keys()])) {
    const sides = [was.get(path), is.get(path)];
    const [old, current] = sides;
    if (old?.sha === current?.sha && old?.executable === current?.executable)
      continue;
    for (const side of sides)
      if (side?.origin !== undefined) origins.add(side.origin);
  }
  return [...origins];
}

// An edited case or skill can bring in an input, a skill or a CLI that
// didn't itself change.
async function moved(
  origin: string,
  before: Sources,
  now: Sources,
): Promise<boolean> {
  return (await contentOf(origin, before)) !== (await contentOf(origin, now));
}

async function contentOf(
  origin: string,
  { files, bundledClis }: Sources,
): Promise<string> {
  const laid = await files.toLay([{ path: origin, to: origin }]);
  const bundles = bundledClis.filter(({ entry }) => entry === origin);
  return JSON.stringify([
    listed(laid),
    bundles.map((cli) => listed(cli.files)),
  ]);
}
