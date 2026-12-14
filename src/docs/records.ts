import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { displayPath, resolveLink } from "../markdown/links.ts";
import { readOutline } from "../markdown/parse.ts";
import { businessRule } from "../schemas/business-rule.ts";
import { requirement } from "../schemas/requirement.ts";
import { landedSpec } from "../schemas/spec.ts";
import type { RepoFiles } from "./files.ts";

export type RecordLinkFinding =
  | {
      rule:
        | "record-link"
        | "depends-on-cycle"
        | "constraint-source"
        | "spec-link";
      file: string;
      message: string;
    }
  | {
      rule: "spec-link";
      file: string;
      line: number;
      link: string;
      message: string;
    };

type Kind = "a requirement" | "a business rule" | "an ADR" | "a spec";

const requirementsFolder = "docs/requirements";
const rulesFolder = "docs/requirements/business-rules";
const decisionsFolder = "docs/architecture/decisions";
const specsFolder = "docs/specs/";

const specNamed = "a requirement or business rule never names one";

const issueUrl =
  /^(https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+)(?:[/?#]|$)/;

function recordKindOf(path: string): Kind | undefined {
  if (posix.basename(path) === "AGENTS.md") return;
  if (path.startsWith(specsFolder)) return "a spec";
  const folder = posix.dirname(path);
  if (folder === requirementsFolder) return "a requirement";
  if (folder === rulesFolder) return "a business rule";
  if (folder === decisionsFolder) return "an ADR";
}

type Field = { name: string; links: readonly string[]; kinds: Kind[] };

type TracedRecord = {
  file: string;
  kind: "a requirement" | "a business rule";
  fields: Field[];
  constraint: boolean;
};

export async function checkRecordLinks(
  root: string,
  files: RepoFiles,
): Promise<RecordLinkFinding[]> {
  const texts = new Map<string, string>();
  for (const file of files.committedDocs)
    texts.set(file, await readFile(resolve(root, file), "utf8"));
  const specIssues = specIssuesNamed(texts);
  const findings: RecordLinkFinding[] = [];
  const dependencies = new Map<string, string[]>();
  for (const [file, text] of texts) {
    const kind = recordKindOf(file);
    if (kind === "a spec") {
      const requirements = requirementsOf(text);
      if (requirements !== undefined)
        new LinkChecker(root, file, files, undefined, findings).checkField({
          name: "requirements",
          links: requirements,
          kinds: ["a requirement"],
        });
      continue;
    }
    if (kind !== "a requirement" && kind !== "a business rule") continue;
    const at = new LinkChecker(root, file, files, specIssues, findings);
    const record = readRecord(file, kind, text);
    if (record !== undefined) {
      for (const field of record.fields) at.checkField(field);
      if (record.constraint && !at.namesSource(record.fields))
        findings.push({
          rule: "constraint-source",
          file,
          message:
            "category: A constraint names its source, a business rule in rules or an ADR in derives-from",
        });
      const dependsOn = record.fields.find(({ name }) => name === "depends-on");
      if (dependsOn !== undefined)
        dependencies.set(
          file,
          dependsOn.links.flatMap((link) => at.targetOf(link) ?? []),
        );
    }
    at.checkBody(text);
  }
  return [...findings, ...cycles(dependencies)];
}

function specIssuesNamed(
  texts: ReadonlyMap<string, string>,
): ReadonlySet<string | undefined> {
  const issues = new Set<string | undefined>();
  for (const [file, text] of texts) {
    const frontMatter = readFrontMatter(text);
    if (!frontMatter.ok) continue;
    if (!isMapping(frontMatter.data)) continue;
    const kind = recordKindOf(file);
    const named =
      kind === "a spec"
        ? frontMatter.data.issue
        : kind === "an ADR"
          ? frontMatter.data.spec
          : undefined;
    const issue = typeof named === "string" ? issueOf(named) : undefined;
    if (issue !== undefined) issues.add(issue);
  }
  return issues;
}

function issueOf(url: string): string | undefined {
  return issueUrl.exec(url)?.[1];
}

function requirementsOf(text: string): readonly string[] | undefined {
  const frontMatter = readFrontMatter(text);
  if (!frontMatter.ok) return;
  const result = landedSpec.safeParse(frontMatter.data);
  if (result.success) return result.data.requirements;
}

function readRecord(
  file: string,
  kind: TracedRecord["kind"],
  text: string,
): TracedRecord | undefined {
  const frontMatter = readFrontMatter(text);
  if (!frontMatter.ok) return;
  if (kind === "a business rule") {
    const result = businessRule.safeParse(frontMatter.data);
    if (!result.success) return;
    const { source, "superseded-by": supersededBy } = result.data;
    return {
      file,
      kind,
      constraint: false,
      fields: [
        { name: "source", links: [source], kinds: [] },
        supersession(supersededBy, kind),
      ],
    };
  }
  const result = requirement.safeParse(frontMatter.data);
  if (!result.success) return;
  const data = result.data;
  return {
    file,
    kind,
    constraint: data.category === "constraint",
    fields: [
      {
        name: "derives-from",
        links: data["derives-from"] ?? [],
        kinds: ["a requirement", "an ADR"],
      },
      {
        name: "depends-on",
        links: data["depends-on"] ?? [],
        kinds: ["a requirement"],
      },
      { name: "rules", links: data.rules ?? [], kinds: ["a business rule"] },
      supersession(data["superseded-by"], kind),
    ],
  };
}

function supersession(link: string | undefined, kind: Kind): Field {
  return {
    name: "superseded-by",
    links: link === undefined ? [] : [link],
    kinds: [kind],
  };
}

class LinkChecker {
  readonly #root: string;
  readonly #file: string;
  readonly #files: RepoFiles;
  readonly #specIssues: ReadonlySet<string | undefined> | undefined;
  readonly #findings: RecordLinkFinding[];

  constructor(
    root: string,
    file: string,
    files: RepoFiles,
    specIssues: ReadonlySet<string | undefined> | undefined,
    findings: RecordLinkFinding[],
  ) {
    this.#root = root;
    this.#file = file;
    this.#files = files;
    this.#specIssues = specIssues;
    this.#findings = findings;
  }

  checkField({ name, links, kinds }: Field) {
    const report = (message: string) =>
      this.#findings.push({
        rule: "record-link",
        file: this.#file,
        message: `${name}: ${message}`,
      });
    for (const link of links) {
      const resolved = resolveLink(resolve(this.#root, this.#file), link);
      if (resolved.kind === "malformed") {
        report("The link is not valid percent-encoding");
        continue;
      }
      const spec = this.#specNamedBy(link);
      if (spec !== undefined) {
        this.#findings.push({
          rule: "spec-link",
          file: this.#file,
          message: `${name}: ${spec}`,
        });
        continue;
      }
      if (resolved.kind === "external") continue;
      const target = displayPath(this.#root, resolved.target);
      if (!this.#files.trackedFilesAndFolders.has(target)) {
        report(`No file at ${target} that git tracks`);
        continue;
      }
      if (kinds.length === 0) continue;
      if (name === "superseded-by" && target === this.#file) {
        report(
          "Names the record itself; must name the record that replaced it",
        );
        continue;
      }
      const kind = recordKindOf(target);
      if (kind !== undefined && kinds.includes(kind)) continue;
      report(
        `${target} is ${kind ?? "no record"}; must be ${kinds.join(" or ")}`,
      );
    }
  }

  namesSource(fields: readonly Field[]): boolean {
    const names = (field: string, kind: Kind) =>
      fields.some(
        ({ name, links }) =>
          name === field &&
          links.some((link) => {
            const target = this.targetOf(link);
            return (
              target !== undefined &&
              this.#files.trackedFilesAndFolders.has(target) &&
              recordKindOf(target) === kind
            );
          }),
      );
    return names("rules", "a business rule") || names("derives-from", "an ADR");
  }

  targetOf(link: string): string | undefined {
    const resolved = resolveLink(resolve(this.#root, this.#file), link);
    if (resolved.kind === "relative")
      return displayPath(this.#root, resolved.target);
  }

  checkBody(text: string) {
    for (const { url, line } of readOutline(text).links) {
      const spec = this.#specNamedBy(url);
      if (spec !== undefined)
        this.#findings.push({
          rule: "spec-link",
          file: this.#file,
          line,
          link: url,
          message: spec,
        });
    }
  }

  #specNamedBy(link: string): string | undefined {
    if (this.#specIssues === undefined) return;
    const target = this.targetOf(link);
    if (target === undefined)
      return this.#specIssues.has(issueOf(link))
        ? `${link} is a spec's issue; ${specNamed}`
        : undefined;
    if (recordKindOf(target) === "a spec")
      return `${target} is a spec; ${specNamed}`;
  }
}

function cycles(
  dependencies: ReadonlyMap<string, string[]>,
): RecordLinkFinding[] {
  const findings: RecordLinkFinding[] = [];
  const reported = new Set<string>();
  for (const start of dependencies.keys()) {
    if (reported.has(start)) continue;
    const path = cycleThrough(start, dependencies);
    if (path === undefined) continue;
    for (const file of path) reported.add(file);
    findings.push({
      rule: "depends-on-cycle",
      file: start,
      message: `depends-on: Forms a cycle, ${[...path, start].join(" → ")}, so the requirements can't be ordered`,
    });
  }
  return findings;
}

function cycleThrough(
  start: string,
  dependencies: ReadonlyMap<string, string[]>,
): string[] | undefined {
  const visited = new Set<string>();
  const walk = (path: string[], last: string): string[] | undefined => {
    for (const next of dependencies.get(last) ?? []) {
      if (next === start) return path;
      if (visited.has(next)) continue;
      visited.add(next);
      const found = walk([...path, next], next);
      if (found !== undefined) return found;
    }
  };
  return walk([start], start);
}
