import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Nodes } from "mdast";
import { parseMarkdown } from "../markdown/parse.ts";
import { displayPath, type Finding } from "./findings.ts";
import type { Page } from "./structure.ts";

type Claim = {
  kind: "number" | "date" | "quotation";
  text: string;
  line: number;
};

type SourceText = { plain: string; numbers: Set<string> };

const month =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)";

const datePattern = new RegExp(
  [
    String.raw`(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)`,
    String.raw`(?<![\d/])\d{1,2}/\d{1,2}/\d{2,4}(?![\d/])`,
    String.raw`(?<!\d)\d{1,2}\s+${month}\s+\d{4}(?!\d)`,
    String.raw`\b${month}\s+\d{1,2},\s+\d{4}(?!\d)`,
    String.raw`\b${month}\s+\d{4}(?!\d)`,
  ].join("|"),
  "gu",
);

const notPartOfAName = String.raw`(?<![\p{L}\p{N}_.,])`;
const digitGroups = String.raw`\d+(?:[.,]\d+)*`;
const numberPattern = new RegExp(notPartOfAName + digitGroups, "gu");

const noSpaceAfterOpening = String.raw`(?!\s)`;
const noSpaceBeforeClosing = String.raw`(?<!\s)`;
const quotedBetween = (open: string, close: string) =>
  `${open}${noSpaceAfterOpening}[^${close}]+${noSpaceBeforeClosing}${close}`;
const quotationPattern = new RegExp(
  `${quotedBetween('"', '"')}|${quotedBetween("“", "”")}`,
  "g",
);

const dateTheIngestMarkedOn =
  /^(?:Disputed\s+|Superseded\s+by\s[^\n]*?\son\s+)(\d{4}-\d{2}-\d{2}):/dgmu;

const absoluteUrl = /^[a-z][a-z\d+.-]*:/i;

export async function checkGrounding(
  root: string,
  pages: readonly Page[],
): Promise<Finding[]> {
  const sourceTexts = new Map<string, Promise<SourceText | undefined>>();
  const readSource = (path: string) => {
    let text = sourceTexts.get(path);
    if (!text) {
      text = readSourceText(path);
      sourceTexts.set(path, text);
    }
    return text;
  };

  const findings: Finding[] = [];
  for (const page of pages) {
    const raw = page.frontMatter?.raw;
    if (page.frontMatter?.kind === "answer" || !Array.isArray(raw)) continue;
    const file = displayPath(root, page.path);
    const cited = [
      ...new Set(
        raw
          .filter((path): path is string => typeof path === "string")
          .map((path) => resolve(dirname(page.path), path)),
      ),
    ];
    const sources: string[] = [];
    const texts: SourceText[] = [];
    for (const path of cited) {
      const source = displayPath(root, path);
      const text = await readSource(path);
      if (text) {
        sources.push(source);
        texts.push(text);
      } else {
        findings.push({
          rule: "grounding",
          file,
          property: "raw",
          sources: [source],
          message: `Cites ${source}, which isn't there, so the page can't be checked against it`,
        });
      }
    }
    for (const claim of claims(await readFile(page.path, "utf8"))) {
      if (texts.some((text) => grounds(text, claim))) continue;
      findings.push({
        rule: "grounding",
        file,
        line: claim.line,
        text: claim.text,
        sources,
        message: `The ${claim.kind} "${claim.text}" appears in none of the sources the page cites`,
      });
    }
  }
  return findings;
}

async function readSourceText(path: string): Promise<SourceText | undefined> {
  let markdown: string;
  try {
    markdown = await readFile(path, "utf8");
  } catch {
    return undefined;
  }
  const plain = normalise(plainText(parseMarkdown(markdown)));
  return { plain, numbers: new Set(plain.match(numberPattern)) };
}

function grounds(source: SourceText, claim: Claim): boolean {
  switch (claim.kind) {
    case "number":
      return source.numbers.has(claim.text);
    case "date":
      return containsDate(source.plain, claim.text);
    case "quotation":
      return source.plain.includes(claim.text);
  }
}

function containsDate(text: string, date: string): boolean {
  const isDigit = (char: string | undefined) =>
    char !== undefined && char >= "0" && char <= "9";
  for (
    let at = text.indexOf(date);
    at !== -1;
    at = text.indexOf(date, at + 1)
  ) {
    if (!isDigit(text[at - 1]) && !isDigit(text[at + date.length])) {
      return true;
    }
  }
  return false;
}

function normalise(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ");
}

function plainText(tree: Nodes): string {
  if (tree.type === "break") return "\n";
  if (tree.type === "code") return `${tree.value}\n`;
  if ("value" in tree && tree.type !== "yaml" && tree.type !== "html") {
    return tree.value;
  }
  if (!("children" in tree)) return "";
  const text = tree.children.map(plainText).join("");
  return isPhrasingContainer(tree) ? `${text}\n` : text;
}

function isPhrasingContainer(node: Nodes): boolean {
  return (
    node.type === "paragraph" ||
    node.type === "heading" ||
    node.type === "tableCell"
  );
}

type Run = { text: string; line: number; linked: boolean; skipped: boolean };

function claims(markdown: string): Claim[] {
  const tree = parseMarkdown(markdown);
  const definitions = new Map<string, string>();
  const define = (node: Nodes): void => {
    if (node.type === "definition") {
      if (!definitions.has(node.identifier))
        definitions.set(node.identifier, node.url);
    } else if ("children" in node) {
      for (const child of node.children) define(child);
    }
  };
  define(tree);

  const found: Claim[] = [];
  const visit = (node: Nodes): void => {
    if (isPhrasingContainer(node)) {
      const runs: Run[] = [];
      collectRuns(node, definitions, { linked: false, skipped: false }, runs);
      found.push(...blockClaims(runs));
    } else if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(tree);
  return found;
}

function collectRuns(
  node: Nodes,
  definitions: ReadonlyMap<string, string>,
  inside: Pick<Run, "linked" | "skipped">,
  runs: Run[],
): void {
  const line = node.position?.start.line ?? 0;
  if (node.type === "text") {
    runs.push({ text: node.value, line, ...inside });
  } else if (node.type === "inlineCode") {
    runs.push({ text: node.value, line, ...inside, skipped: true });
  } else if (node.type === "break") {
    runs.push({ text: "\n", line, ...inside });
  } else if ("children" in node) {
    const url =
      node.type === "link"
        ? node.url
        : node.type === "linkReference"
          ? (definitions.get(node.identifier) ?? "")
          : undefined;
    const local = url !== undefined && !absoluteUrl.test(url);
    const within = {
      linked: inside.linked || url !== undefined,
      skipped: inside.skipped || local,
    };
    for (const child of node.children)
      collectRuns(child, definitions, within, runs);
  }
}

function blockClaims(runs: Run[]): Claim[] {
  const text = runs.map((run) => run.text).join("");
  const lineAt = lineLocator(runs);
  const claimable = new ClaimableText(runs);
  for (const match of withLinkBreaksFlattened(runs).matchAll(
    dateTheIngestMarkedOn,
  )) {
    const date = match.indices?.[1];
    if (date) claimable.ruleOut(date[0], date[1]);
  }

  const found: { at: number; claim: Claim }[] = [];
  for (const match of claimable.text.matchAll(quotationPattern)) {
    const quoted = normalise(
      text.slice(match.index + 1, match.index + match[0].length - 1),
    );
    found.push({
      at: match.index,
      claim: { kind: "quotation", text: quoted, line: lineAt(match.index) },
    });
    claimable.ruleOut(match.index, match.index + match[0].length);
  }
  for (const match of claimable
    .withDatesBrokenAtRuledOut(text)
    .matchAll(datePattern)) {
    const date = normalise(match[0]);
    found.push({
      at: match.index,
      claim: { kind: "date", text: date, line: lineAt(match.index) },
    });
    claimable.ruleOut(match.index, match.index + match[0].length);
  }
  for (const match of claimable.text.matchAll(numberPattern)) {
    found.push({
      at: match.index,
      claim: { kind: "number", text: match[0], line: lineAt(match.index) },
    });
  }
  return found.sort((a, b) => a.at - b.at).map(({ claim }) => claim);
}

class ClaimableText {
  text: string;

  constructor(runs: readonly Run[]) {
    this.text = runs
      .map((run) => (run.skipped ? " ".repeat(run.text.length) : run.text))
      .join("");
  }

  ruleOut(start: number, end: number): void {
    this.text =
      this.text.slice(0, start) +
      " ".repeat(end - start) +
      this.text.slice(end);
  }

  withDatesBrokenAtRuledOut(original: string): string {
    return this.text.replace(/\s/g, (gap, at) =>
      original[at] === gap ? gap : "\0",
    );
  }
}

function lineLocator(runs: readonly Run[]): (offset: number) => number {
  return (offset) => {
    let start = 0;
    for (const run of runs) {
      if (offset < start + run.text.length) {
        const before = run.text.slice(0, offset - start);
        return run.line + (before.match(/\n/g)?.length ?? 0);
      }
      start += run.text.length;
    }
    return runs.at(-1)?.line ?? 0;
  };
}

function withLinkBreaksFlattened(runs: readonly Run[]): string {
  return runs
    .map((run) => (run.linked ? run.text.replace(/\n/g, " ") : run.text))
    .join("");
}
