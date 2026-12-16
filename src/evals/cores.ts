import { join } from "node:path";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { readIfPresent, subfolders } from "./files.ts";
import { skillsFolder } from "./inputs.ts";

export const stubBody = "Reply `core called` and stop.\n";

export function stubCore(skillFile: string): string {
  const read = readFrontMatter(skillFile);
  if (!read.ok) return stubBody;
  const frontMatter = skillFile.slice(0, skillFile.length - read.body.length);
  return `${frontMatter.endsWith("\n") ? frontMatter : `${frontMatter}\n`}\n${stubBody}`;
}

export async function readStubCore(
  root: string,
  core: string,
): Promise<string> {
  return stubCore(
    (await readIfPresent(join(root, skillsFolder, core, "SKILL.md"))) ?? "",
  );
}

export type RepoSkill = { name: string; frontMatter: unknown };

const call = /\bcalls?\s+the\s+`(?:[\w-]+:)?([\w-]+)`\s+skill\b/gi;

export async function readSkills(
  root: string,
): Promise<{ skills: RepoSkill[]; callers: Map<string, string[]> }> {
  const names = await subfolders(join(root, skillsFolder));
  const skills: RepoSkill[] = [];
  const callers = new Map<string, string[]>();
  for (const name of names) {
    const text = await readIfPresent(
      join(root, skillsFolder, name, "SKILL.md"),
    );
    if (text === undefined) continue;
    const read = readFrontMatter(text);
    skills.push({ name, frontMatter: read.ok ? read.data : null });
    const body = read.ok ? read.body : text;
    for (const [, core = ""] of body.matchAll(call)) {
      const known = callers.get(core) ?? [];
      if (core !== name && names.includes(core) && !known.includes(name))
        callers.set(core, [...known, name]);
    }
  }
  return { skills, callers };
}
