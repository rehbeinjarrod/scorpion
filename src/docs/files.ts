import { listGitPaths } from "../git/run.ts";

const researchFolder = "docs/research/";

const researchRulesFile = "docs/research/AGENTS.md";

const evalCaseOverlay = /^evals\/cases\/[^/]+\/[^/]+\/workspace\//;

export type RepoFiles = {
  trackedFilesAndFolders: ReadonlySet<string>;
  committedDocs: string[];
};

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
  return {
    trackedFilesAndFolders: new Set([
      ...tracked,
      ...tracked.flatMap(foldersFromRootTo),
    ]),
    committedDocs: tracked.filter(
      (path) => isMarkdown(path) && !isResearchWikiContent(path),
    ),
  };
}

function foldersFromRootTo(path: string): string[] {
  const parts = path.split("/");
  return parts.map((_, depth) => parts.slice(0, depth).join("/"));
}

function isMarkdown(path: string): boolean {
  return /\.md$/i.test(path);
}

function isResearchWikiContent(repoPath: string): boolean {
  const path = repoPath.replace(evalCaseOverlay, "");
  return path.startsWith(researchFolder) && path !== researchRulesFile;
}
