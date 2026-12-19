export { displayPath } from "../markdown/links.ts";

export type PathFromWikiRoot = string;

export type CommittedDocPathFromWikiRoot = string;

export type LinkRule =
  | "relative-link"
  | "anchor"
  | "obsidian-anchor"
  | "index-line";

export type Finding =
  | {
      rule: "front-matter";
      file: PathFromWikiRoot;
      property?: string;
      message: string;
    }
  | {
      rule: LinkRule;
      file: PathFromWikiRoot;
      line: number;
      link: string;
      message: string;
    }
  | {
      rule: "committed-link";
      file: CommittedDocPathFromWikiRoot;
      line: number;
      link: string;
      message: string;
    }
  | {
      rule: "committed-copy";
      file: CommittedDocPathFromWikiRoot;
      clipping: PathFromWikiRoot;
      run: string;
      message: string;
    }
  | {
      rule: "folder-rule";
      file: PathFromWikiRoot;
      property: string;
      message: string;
    }
  | {
      rule:
        | "orphan"
        | "index-missing"
        | "uncaptured-source"
        | "uningested-source";
      file: PathFromWikiRoot;
      message: string;
    }
  | {
      rule: "log-heading";
      file: PathFromWikiRoot;
      line: number;
      message: string;
    }
  | {
      rule: "grounding";
      file: PathFromWikiRoot;
      property: "raw";
      sources: [missing: PathFromWikiRoot];
      message: string;
    }
  | {
      rule: "grounding";
      file: PathFromWikiRoot;
      line: number;
      text: string;
      sources: PathFromWikiRoot[];
      message: string;
    };
