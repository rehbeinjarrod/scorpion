import {
  isMap,
  isScalar,
  isSeq,
  type ParsedNode,
  parseDocument,
  stringify,
} from "yaml";
import { readFrontMatter } from "../markdown/front-matter.ts";
import type { CaseFileName } from "./cases.ts";

export const specTagPrefix = "spec:";

export const storyTagPrefix = "story:";

function isCoverageTag(tag: unknown): boolean {
  return (
    typeof tag === "string" &&
    (tag.startsWith(specTagPrefix) || tag.startsWith(storyTagPrefix))
  );
}

function tagsLine(tags: readonly unknown[]): string {
  if (tags.length === 0) return "";
  const list = stringify(tags, {
    collectionStyle: "flow",
    flowCollectionPadding: false,
    lineWidth: 0,
  });
  return `tags: ${list}`;
}

function yamlWithoutCoverageTags(text: string): string {
  const document = parseDocument(text);
  if (!isMap<ParsedNode, ParsedNode | null>(document.contents)) return text;
  for (const { key, value } of document.contents.items) {
    if (!isScalar(key) || key.value !== "tags" || !isSeq(value)) continue;
    const tags: unknown[] = value.toJS(document);
    const kept = tagsLine(tags.filter((tag) => !isCoverageTag(tag)));
    return text.slice(0, key.range[0]) + kept + text.slice(value.range[2]);
  }
  return text;
}

function promptWithoutCoverageTags(text: string): string {
  const read = readFrontMatter(text);
  if (!read.ok) return text;
  const block = text.slice(0, text.length - read.body.length);
  const start = block.indexOf("\n") + 1;
  const end = block.trimEnd().lastIndexOf("\n") + 1;
  const kept = yamlWithoutCoverageTags(block.slice(start, end));
  if (kept.trim() === "") return read.body.replace(/^(?:\r?\n)+/, "");
  return block.slice(0, start) + kept + block.slice(end) + read.body;
}

export const withoutCoverageTags: Record<
  CaseFileName,
  (text: string) => string
> = {
  "case.yaml": yamlWithoutCoverageTags,
  "prompt.md": promptWithoutCoverageTags,
};
