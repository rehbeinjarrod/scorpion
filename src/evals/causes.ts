import { stubSkill } from "./cores.ts";
import {
  type CaseEnvironment,
  type HashedCase,
  listed,
} from "./environment.ts";
import { isUnder } from "./inputs.ts";
import type { FilesToLay, LaidFile, Origin } from "./repo-files.ts";
import { ledgerPath, type Pins, type Sources } from "./sources.ts";

export type BuiltCases = { cases: readonly HashedCase[]; sources: Sources };

export const newCase = "new case";

const pinFiles: Record<keyof Pins, string> = {
  model: ledgerPath,
  judgeModel: ledgerPath,
  cliVersion: "package.json",
};

export async function causesOf(
  { evalCase: { folder }, environment: now }: HashedCase,
  before: CaseEnvironment,
  sourcesBefore: Sources,
  sourcesNow: Sources,
): Promise<string[]> {
  const causes = new Set(changedPinFiles(before.pins, now.pins));
  const origins = [
    ...changedOrigins(before.workspace, now.workspace),
    ...changedOrigins(before.plugin, now.plugin),
  ];
  const unique = new Map(origins.map((each) => [JSON.stringify(each), each]));
  for (const origin of unique.values()) {
    const contentBefore = await contentOf(origin, sourcesBefore);
    if (contentBefore !== (await contentOf(origin, sourcesNow)))
      causes.add(isUnder(origin.path, folder) ? folder : origin.path);
  }
  return [...causes].sort();
}

function changedPinFiles(before: Pins, now: Pins): string[] {
  const pins: (keyof Pins)[] = ["model", "judgeModel", "cliVersion"];
  return pins
    .filter((pin) => before[pin] !== now[pin])
    .map((pin) => pinFiles[pin]);
}

function changedOrigins(before: FilesToLay, now: FilesToLay): Origin[] {
  return [...new Set([...before.keys(), ...now.keys()])].flatMap((path) => {
    const sides = [before.get(path), now.get(path)];
    return [
      ...originsIfDiffer(sides, contentKey, (file) => file.origin),
      ...originsIfDiffer(
        sides,
        ({ positionOrigin }) => JSON.stringify(positionOrigin),
        (file) => file.positionOrigin,
      ),
    ];
  });
}

function originsIfDiffer(
  sides: readonly (LaidFile | undefined)[],
  keyOf: (file: LaidFile) => string | undefined,
  originOf: (file: LaidFile) => Origin | undefined,
): Origin[] {
  const [before, now] = sides.map((file) => file && keyOf(file));
  if (before === now) return [];
  return sides.flatMap((file) => (file && originOf(file)) ?? []);
}

function contentKey({ sha, executable }: LaidFile): string {
  return JSON.stringify([sha, executable]);
}

async function contentOf(
  { as, path }: Origin,
  { files, bundledClis, pluginHooks }: Sources,
): Promise<string> {
  switch (as) {
    case "files":
      return JSON.stringify(listed(await files.toLay([{ path, to: path }])));
    case "stub": {
      const real = await files.read(`${path}/SKILL.md`);
      return real === undefined ? "" : stubSkill(real.content.toString());
    }
    case "hooks":
      return JSON.stringify(pluginHooks);
    case "cli":
      return JSON.stringify(
        bundledClis
          .filter(({ entry }) => entry === path)
          .map((cli) => listed(cli.files)),
      );
  }
}
