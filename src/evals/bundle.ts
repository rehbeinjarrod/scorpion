import { build, type LogLevel } from "esbuild";

export type Bundle = { text: string; inputs: string[] };

export async function bundle(
  root: string,
  entry: string,
  logLevel: LogLevel,
): Promise<Bundle> {
  const { metafile, outputFiles } = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    write: false,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22.18",
    minify: true,
    metafile: true,
    logLevel,
    // `yaml` ships CommonJS, whose `require` calls an ESM bundle can't
    // serve without this.
    banner: {
      js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
    },
  });
  const [file] = outputFiles;
  if (outputFiles.length !== 1 || file === undefined)
    throw new Error(`${entry} built to ${outputFiles.length} files, not one`);
  return { text: file.text, inputs: Object.keys(metafile.inputs) };
}
