import { basename, dirname, posix } from "node:path";
import { bundle } from "./bundle.ts";
import { type Finding, reasonOf } from "./files.ts";
import { type FilesToLay, type FileToLay, fileToLay } from "./repo-files.ts";

type CliSource = { script: string; entry: string; loadedByPath: string[] };

export const hooksCli = "wiki";

const cliSources: CliSource[] = [
  { script: hooksCli, entry: "scripts/wiki.ts", loadedByPath: [] },
  {
    script: "specs",
    entry: "scripts/specs.ts",
    loadedByPath: ["src/specs/test-reporter.ts"],
  },
];

export type Cli = { script: string; entry: string; files: FilesToLay };

async function bundleCli(root: string, source: CliSource): Promise<Cli> {
  const { script, entry, loadedByPath } = source;
  const files: FilesToLay = new Map();
  for (const path of [entry, ...loadedByPath]) {
    const { text } = await bundle(root, path, "silent");
    files.set(posix.join(dirname(entry), basename(path)), {
      ...fileToLay(text),
      origin: { path: entry, as: "cli" },
    });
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

export function namesScript(text: string, script: string): boolean {
  return new RegExp(`\\bnpm\\s+run\\s+${script}(?![\\w:-])`).test(text);
}

export function packageJsonFor(clis: readonly Cli[]): FileToLay {
  const scripts = Object.fromEntries(
    clis.map(({ script, entry }) => [script, `node ${entry}`]),
  );
  const packageJson = { type: "module", scripts };
  return fileToLay(`${JSON.stringify(packageJson, null, 2)}\n`);
}
