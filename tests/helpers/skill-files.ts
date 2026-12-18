import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const skillsRoot = fileURLToPath(
  new URL("../../.claude/skills/", import.meta.url),
);

export function skillFiles(name: string): { path: string; text: string }[] {
  return readdirSync(join(skillsRoot, name), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return { path, text: readFileSync(path, "utf8") };
    });
}
