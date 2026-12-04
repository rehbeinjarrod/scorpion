// The plugin's bundles: each entry point built by esbuild into one ESM file
// under `plugin/dist/`, with no runtime dependencies, so the plugin installs
// with no install step. `build` writes them and `check:generated` compares
// them with the committed files, so both use this one definition.
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The folder the bundles own, relative to the repo root. */
export const bundleDir = "plugin/dist/";

/** Each bundle's committed path, relative to the repo root, and its entry. */
const entries: Record<string, string> = {
  [`${bundleDir}wiki.mjs`]: "scripts/wiki.ts",
};

/** Builds every bundle in memory: committed path → file content. */
export async function buildBundles(): Promise<Map<string, string>> {
  const bundles = new Map<string, string>();
  for (const [outfile, entry] of Object.entries(entries)) {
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
    bundles.set(outfile, file.text);
  }
  return bundles;
}
