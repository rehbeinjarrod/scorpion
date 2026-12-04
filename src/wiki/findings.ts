import { relative, sep } from "node:path";

export type Finding = {
  rule:
    | "front-matter"
    | "relative-link"
    | "anchor"
    | "obsidian-anchor"
    | "committed-link";
  /**
   * Path from the wiki root, with forward slashes. A committed doc outside the
   * wiki starts with `../`.
   */
  file: string;
  /** Dotted path to the property at fault, when there is one. */
  property?: string;
  /** The line a link is on, counted from 1. */
  line?: number;
  /** The link's URL as written. */
  link?: string;
  message: string;
};

/** A path from the wiki root, with forward slashes. */
export function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}
