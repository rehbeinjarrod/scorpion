import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { bundle } from "../src/evals/bundle.ts";
import { thirdPartyNotices } from "./notices.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

export const bundleDir = "plugin/dist/";
export const noticesPath = `${bundleDir}third-party-notices.txt`;
const pluginLicencePath = "plugin/LICENSE";

const entryByBundlePath: Record<string, string> = {
  [`${bundleDir}wiki.mjs`]: "scripts/wiki.ts",
};

const packageDirOfInput = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//;

export type PluginBuild = {
  files: Map<string, string>;
  packageDirs: string[];
};

export async function buildPlugin(): Promise<PluginBuild> {
  const files = new Map<string, string>();
  const packageDirs = new Set<string>();
  for (const [outfile, entry] of Object.entries(entryByBundlePath)) {
    const { text, inputs } = await bundle(root, entry, "warning");
    files.set(outfile, text);
    for (const input of inputs) {
      const dir = packageDirOfInput.exec(input)?.[1];
      if (dir !== undefined) packageDirs.add(root + dir);
    }
  }
  const dirs = [...packageDirs].sort();
  files.set(noticesPath, await thirdPartyNotices(dirs));
  files.set(pluginLicencePath, await readFile(`${root}LICENSE`, "utf8"));
  return { files, packageDirs: dirs };
}
