import { basename, dirname, posix } from "node:path";
import { bundle } from "./bundle.ts";
import { type Finding, reasonOf } from "./files.ts";
import { type FilesToLay, fileToLay } from "./repo-files.ts";

type CliSource = { script: string; entry: string; besideEntry: string[] };

const cliSources: CliSource[] = [
  { script: "wiki", entry: "scripts/wiki.ts", besideEntry: [] },
  {
    script: "specs",
    entry: "scripts/specs.ts",
    // `specs pinned` hands Node this file's path, which no bundler follows.
    besideEntry: ["src/specs/test-reporter.ts"],
  },
];

export type Cli = { script: string; entry: string; files: FilesToLay };

async function bundleCli(root: string, source: CliSource): Promise<Cli> {
  const { script, entry, besideEntry } = source;
  const files: FilesToLay = new Map();
  for (const path of [entry, ...besideEntry]) {
    const { text } = await bundle(root, path, "silent");
    files.set(posix.join(dirname(entry), basename(path)), fileToLay(text));
  }
  return { script, entry, files };
}

export async function bundleClis(
  root: string,
): Promise<{ clis: Cli[]; findings: Finding[] }> {
  const clis: Cli[] = [];
  const findings: Finding[] = [];
  for (const source of cliSources)
    try {
      clis.push(await bundleCli(root, source));
    } catch (error) {
      findings.push({
        path: source.entry,
        message: `can't be bundled: ${reasonOf(error)}`,
      });
    }
  return { clis, findings };
}

export function filesOfClis(clis: readonly Cli[]): FilesToLay {
  const scripts = Object.fromEntries(
    clis.map(({ script, entry }) => [script, `node ${entry}`]),
  );
  const packageJson = { type: "module", scripts };
  return new Map([
    ["package.json", fileToLay(`${JSON.stringify(packageJson, null, 2)}\n`)],
    ...clis.flatMap(({ files }) => [...files]),
  ]);
}
