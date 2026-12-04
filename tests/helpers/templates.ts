import { readFile } from "node:fs/promises";

const templates = new URL("../../docs/templates/docs/", import.meta.url);

/**
 * Reads a doc template and fills its placeholders: Obsidian's `{{date}}` and
 * `{{title}}`, and any others given, such as `{ spec: "https://…" }`.
 */
export async function fillTemplate(
  name: string,
  extra: Record<string, string> = {},
): Promise<string> {
  let text = await readFile(new URL(name, templates), "utf8");
  const values = { date: "2026-12-04", title: "Filled template", ...extra };
  for (const [key, value] of Object.entries(values)) {
    text = text.replaceAll(`{{${key}}}`, value);
  }
  return text;
}
