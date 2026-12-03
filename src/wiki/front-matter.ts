import { parse } from "yaml";

export type FrontMatter =
  | { ok: true; data: unknown }
  | { ok: false; message: string };

const block = /^---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/**
 * Reads the YAML front matter at the top of a Markdown file. Uses YAML's core
 * schema, so a date such as `2026-12-04` stays a string.
 */
export function readFrontMatter(text: string): FrontMatter {
  const match = block.exec(text.replace(/^﻿/, ""));
  if (!match) {
    return {
      ok: false,
      message: "No front matter block at the top of the file",
    };
  }
  try {
    const data = parse(match[1] ?? "", { schema: "core" }) ?? {};
    return { ok: true, data };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `Front matter is not valid YAML: ${reason}` };
  }
}
