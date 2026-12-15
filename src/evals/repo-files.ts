import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { listGitPaths } from "../git/run.ts";
import { isMissing } from "./files.ts";

export function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export class RepoFiles {
  readonly #root: string;
  readonly #paths: string[];
  constructor(root: string, paths: string[]) {
    this.#root = root;
    this.#paths = [...new Set(paths)].sort();
  }

  static async list(root: string, env: NodeJS.ProcessEnv): Promise<RepoFiles> {
    const paths = await listGitPaths(
      root,
      env,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    );
    return new RepoFiles(root, paths);
  }

  #under(path: string): string[] {
    return this.#paths.filter(
      (file) => file === path || file.startsWith(`${path}/`),
    );
  }

  holds(path: string): boolean {
    return this.#under(path).length > 0;
  }

  async digest(path: string): Promise<string[]> {
    const lines: string[] = [];
    for (const file of this.#under(path)) {
      let content: Buffer;
      try {
        content = await readFile(join(this.#root, file));
      } catch (error) {
        // git still lists a tracked file deleted from the checkout.
        if (isMissing(error)) continue;
        throw error;
      }
      lines.push(`${file} ${sha256(content)}`);
    }
    return lines;
  }

  async copy(path: string, to: string): Promise<void> {
    for (const file of this.#under(path)) {
      const target = join(to, file.slice(path.length));
      await mkdir(dirname(target), { recursive: true });
      try {
        await copyFile(join(this.#root, file), target);
      } catch (error) {
        if (isMissing(error)) continue;
        throw error;
      }
    }
  }
}
