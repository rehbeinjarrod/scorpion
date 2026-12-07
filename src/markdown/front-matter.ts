import { parse } from "yaml";

export type FrontMatter =
  | { ok: true; data: unknown; body: string }
  | { ok: false; message: string };

/** Whether front matter's data is a mapping, rather than a list or a scalar. */
export function isMapping(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}

const block = /^---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/**
 * Reads the YAML front matter at the top of a Markdown file, and the body
 * after it. Uses YAML's core
 * schema, so a date such as `2026-12-04` stays a string.
 */
export function readFrontMatter(text: string): FrontMatter {
  const unmarked = text.replace(/^﻿/, "");
  const match = block.exec(unmarked);
  if (!match) {
    return {
      ok: false,
      message: "No front matter block at the top of the file",
    };
  }
  try {
    const data = parse(match[1] ?? "", { schema: "core" }) ?? {};
    return { ok: true, data, body: unmarked.slice(match[0].length) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `Front matter is not valid YAML: ${reason}` };
  }
}
