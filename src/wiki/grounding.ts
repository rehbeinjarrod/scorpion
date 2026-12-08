import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Nodes } from "mdast";
import { parseMarkdown } from "../markdown/parse.ts";
import { displayPath, type Finding } from "./findings.ts";
import type { Page } from "./structure.ts";

/** A claim on a page that must appear word for word in a cited source. */
type Claim = {
  kind: "number" | "date" | "quotation";
  text: string;
  line: number;
};

/**
 * A cited source's body as plain text, without front matter, Markdown syntax
 * or URLs, and the numbers in it.
 */
type SourceText = { plain: string; numbers: Set<string> };

const month =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)";

/**
 * ISO dates, slash dates and dates written out with a month name, which any
 * whitespace may separate, so a date can wrap onto the next line.
 */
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

/**
 * A number: digits, with `.` or `,` between groups. One straight after a
 * letter, as in `H1`, is part of a name and isn't a number.
 */
const numberPattern = /(?<![\p{L}\p{N}_.,])\d+(?:[.,]\d+)*/gu;

/**
 * Text in straight or curly double quotation marks. Quoted text neither
 * starts nor ends with a space, so inch marks, as in `a 12" screen`, aren't
 * read as quotation marks.
 */
const quotationPattern = /"(?!\s)[^"]+(?<!\s)"|“(?!\s)[^”]+(?<!\s)”/g;

/**
 * The date that opens each contradiction marker line, as the wiki's rules
 * write them: `Disputed YYYY-MM-DD:` or `Superseded by [source](…) on
 * YYYY-MM-DD:`, though any whitespace may separate the words, so the opening
 * can wrap. It records when the ingest marked the finding, so no source holds
 * it.
 */
const markerDatePattern =
  /^[^\S\n]*(?:Disputed\s+|Superseded\s+by\s+[^\n]*?\s+on\s+)(\d{4}-\d{2}-\d{2}):/dgmu;

/** A URL with a scheme, such as `https:`, rather than a local path. */
const absoluteUrl = /^[a-z][a-z\d+.-]*:/i;

/**
 * Checks that every number, date and quotation on each page appears word for
 * word in one of the sources its `raw` lists. Answer pages cite no sources and
 * are exempt. Code and the text of links to local files are skipped, since
 * they name things rather than claim them, and so is the date that opens a
 * Disputed or Superseded line.
 */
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

/** Whether `claim` appears word for word in `source`. */
function grounds(source: SourceText, claim: Claim): boolean {
  switch (claim.kind) {
    case "number":
      return source.numbers.has(claim.text);
    case "date":
      return containsWhole(source.plain, claim.text);
    case "quotation":
      return source.plain.includes(claim.text);
  }
}

/** Whether `needle` is in `haystack` with no digit straight before or after. */
function containsWhole(haystack: string, needle: string): boolean {
  for (
    let at = haystack.indexOf(needle);
    at !== -1;
    at = haystack.indexOf(needle, at + 1)
  ) {
    const before = haystack[at - 1] ?? "";
    const after = haystack[at + needle.length] ?? "";
    if (!/\d/.test(before) && !/\d/.test(after)) return true;
  }
  return false;
}

/**
 * Typography isn't wording: curly quotes and apostrophes compare equal to
 * straight ones, and every run of whitespace to a single space.
 */
function normalise(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ");
}

/** The text of a Markdown tree without its syntax, a space between blocks. */
function plainText(tree: Nodes): string {
  if (tree.type === "break") return "\n";
  if ("value" in tree && tree.type !== "yaml" && tree.type !== "html") {
    return tree.value;
  }
  if (!("children" in tree)) return "";
  const text = tree.children.map(plainText).join("");
  return isPhrasingContainer(tree) || tree.type === "root" ? `${text}\n` : text;
}

/** The blocks that hold prose: paragraphs, headings and table cells. */
function isPhrasingContainer(node: Nodes): boolean {
  return (
    node.type === "paragraph" ||
    node.type === "heading" ||
    node.type === "tableCell"
  );
}

/**
 * A run of a block's text, whether it is in a link, and whether claims in it
 * are skipped.
 */
type Run = { text: string; line: number; linked: boolean; skipped: boolean };

/** The numbers, dates and quotations in a page's prose, in document order. */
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

/**
 * Flattens a block's inline content into runs of text. Inline code and the
 * text of links to local files are kept, so a quotation can span them, but
 * claims inside them are skipped. Images and HTML are left out.
 */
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

/** The claims in one block of prose. */
function blockClaims(runs: Run[]): Claim[] {
  const text = runs.map((run) => run.text).join("");
  // The same text with skipped runs blanked out, so offsets stay aligned.
  let masked = runs
    .map((run) => (run.skipped ? " ".repeat(run.text.length) : run.text))
    .join("");
  const lineAt = (offset: number): number => {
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
  const blank = (start: number, end: number) => {
    masked =
      masked.slice(0, start) + " ".repeat(end - start) + masked.slice(end);
  };

  // A marker's link may wrap, so its line breaks don't end the marker's line.
  const openings = runs
    .map((run) => (run.linked ? run.text.replace(/\n/g, " ") : run.text))
    .join("");
  for (const match of openings.matchAll(markerDatePattern)) {
    const markerDateSpan = match.indices?.[1];
    if (markerDateSpan) blank(markerDateSpan[0], markerDateSpan[1]);
  }

  const found: { at: number; claim: Claim }[] = [];
  for (const match of masked.matchAll(quotationPattern)) {
    const quoted = normalise(
      text.slice(match.index + 1, match.index + match[0].length - 1),
    );
    found.push({
      at: match.index,
      claim: { kind: "quotation", text: quoted, line: lineAt(match.index) },
    });
    blank(match.index, match.index + match[0].length);
  }
  // Blanked-out text, such as code, parts a date rather than spacing it.
  const parted = masked.replace(/\s/g, (gap, at) =>
    text[at] === gap ? gap : "\0",
  );
  for (const match of parted.matchAll(datePattern)) {
    found.push({
      at: match.index,
      claim: {
        kind: "date",
        text: normalise(match[0]),
        line: lineAt(match.index),
      },
    });
    blank(match.index, match.index + match[0].length);
  }
  for (const match of masked.matchAll(numberPattern)) {
    found.push({
      at: match.index,
      claim: { kind: "number", text: match[0], line: lineAt(match.index) },
    });
  }
  return found.sort((a, b) => a.at - b.at).map(({ claim }) => claim);
}
