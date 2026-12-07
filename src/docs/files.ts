import { listGitPaths } from "../git/run.ts";

/** The research wiki, local only but for its rules file. */
const researchFolder = "docs/research/";

/** The research wiki's rules file, which git tracks. */
const researchRulesFile = "docs/research/AGENTS.md";

/** A repo's files as git sees them, as paths from the root. */
export type RepoFiles = {
  /** The files git tracks, sorted, less any deleted but not yet staged. */
  tracked: string[];
  /**
   * Those, and every folder holding one, the root (`""`) among them: what a
   * doc may point at.
   */
  targets: ReadonlySet<string>;
  /**
   * The committed docs: every tracked Markdown file, leaving out research-wiki
   * content but keeping its rules file.
   */
  docs: string[];
};

/** Lists the files under `root`. `env` is the environment git runs in. */
export async function listFiles(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<RepoFiles> {
  const deleted = new Set(
    await listGitPaths(root, env, "ls-files", "-z", "--deleted"),
  );
  const tracked = (await listGitPaths(root, env, "ls-files", "-z", "--cached"))
    .filter((path) => !deleted.has(path))
    .sort();
  const targets = new Set(tracked);
  // Every folder holding such a file, the repo root ("") among them.
  for (const path of tracked) {
    for (
      let at = path.lastIndexOf("/");
      at !== -1;
      at = path.lastIndexOf("/", at - 1)
    ) {
      targets.add(path.slice(0, at));
    }
  }
  targets.add("");
  const docs = tracked.filter(
    (path) =>
      /\.md$/i.test(path) &&
      (!path.startsWith(researchFolder) || path === researchRulesFile),
  );
  return { tracked, targets, docs };
}
