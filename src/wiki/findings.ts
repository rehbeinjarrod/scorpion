export { displayPath } from "../markdown/links.ts";

export type Finding = {
  rule:
    | "front-matter"
    | "relative-link"
    | "anchor"
    | "obsidian-anchor"
    | "committed-link"
    | "folder-rule"
    | "orphan"
    | "index-missing"
    | "index-line"
    | "uncaptured-source"
    | "uningested-source"
    | "log-heading"
    | "grounding";
  file: string;
  property?: string;
  line?: number;
  link?: string;
  text?: string;
  sources?: string[];
  message: string;
};
