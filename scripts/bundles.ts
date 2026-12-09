import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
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
    const result = await build({
      absWorkingDir: root,
      entryPoints: [entry],
      outfile,
      write: false,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22.18",
      minify: true,
      metafile: true,
      logLevel: "warning",
      // `yaml` ships CommonJS, whose `require` calls an ESM bundle can't
      // serve without this.
      banner: {
        js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
      },
    });
    const [file] = result.outputFiles;
    if (result.outputFiles.length !== 1 || file === undefined)
      throw new Error(
        `${entry} built to ${result.outputFiles.length} files, not one`,
      );
    files.set(outfile, file.text);
    for (const input of Object.keys(result.metafile.inputs)) {
      const dir = packageDirOfInput.exec(input)?.[1];
      if (dir !== undefined) packageDirs.add(root + dir);
    }
  }
  const dirs = [...packageDirs].sort();
  files.set(noticesPath, await thirdPartyNotices(dirs));
  files.set(pluginLicencePath, await readFile(`${root}LICENSE`, "utf8"));
  return { files, packageDirs: dirs };
}
