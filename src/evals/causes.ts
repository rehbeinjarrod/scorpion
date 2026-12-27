import { stubSkill } from "./cores.ts";
import {
  type CaseEnvironment,
  type HashedCase,
  listed,
} from "./environment.ts";
import { isUnder } from "./inputs.ts";
import type { FilesToLay, Origin } from "./repo-files.ts";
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
  const origins = new Map<string, Origin>();
  addChangedOrigins(origins, before.workspace, now.workspace);
  addChangedOrigins(origins, before.plugin, now.plugin);
  for (const origin of origins.values()) {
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

function addChangedOrigins(
  origins: Map<string, Origin>,
  before: FilesToLay,
  now: FilesToLay,
): void {
  const add = (origin: Origin | undefined) => {
    if (origin !== undefined) origins.set(JSON.stringify(origin), origin);
  };
  for (const path of new Set([...before.keys(), ...now.keys()])) {
    const old = before.get(path);
    const current = now.get(path);
    if (old?.sha !== current?.sha || old?.executable !== current?.executable) {
      add(old?.origin);
      add(current?.origin);
    }
    if (old?.positionOrigin?.path !== current?.positionOrigin?.path) {
      add(old?.positionOrigin);
      add(current?.positionOrigin);
    }
  }
}

async function contentOf(
  { as, path }: Origin,
  { files, bundledClis, pluginHooks }: Sources,
): Promise<string | undefined> {
  switch (as) {
    case "files":
      return JSON.stringify(listed(await files.toLay([{ path, to: path }])));
    case "stub": {
      const real = await files.read(`${path}/SKILL.md`);
      return real && stubSkill(real.content.toString());
    }
    case "hooks":
      return JSON.stringify(pluginHooks);
    case "cli": {
      const cli = bundledClis.find(({ entry }) => entry === path);
      return cli && JSON.stringify(listed(cli.files));
    }
  }
}
