import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";
import { describe, test } from "node:test";
import fc from "fast-check";
import { runWiki } from "../src/wiki/cli.ts";
import type { Finding } from "../src/wiki/findings.ts";
import { type ParaFolder, paraFolders } from "../src/wiki/structure.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

/** A fixed seed, so a failure repeats, and few runs, so `npm test` is quick. */
const repeatable = { seed: 220, numRuns: 20 };

const date = "2026-12-04";
const sourceFile = `raw/${date}-source.md`;

/** A page with valid front matter for any PARA folder but the archive. */
function page(body: string, extra = ""): string {
  return markdown(
    `
type: wiki
kind: concept
status: current
date: ${date}
updated: ${date}
sources:
  - https://example.com/source
raw: [../${sourceFile}]
tags: []
goal: https://github.com/rehbeinjarrod/scorpion/issues/212
${extra}
`,
    body,
  );
}

/** A source whose body is `body`. */
function source(body: string): string {
  return markdown(
    `
type: report
captured: ${date}
agent: research
tags: []
`,
    body,
  );
}

/** Lower-case words that mean nothing to Markdown or to the wiki. */
const word = fc.constantFrom("notes", "sort", "into", "folders", "readers");

/** Written with straight quotes and single spaces, which `restyle` varies. */
const claim = fc.oneof(
  fc.integer({ min: 0, max: 99 }).map(String),
  fc.constantFrom("1,500", "62.5", "2017"),
  fc
    .record({
      day: fc.integer({ min: 10, max: 28 }),
      month: fc.constantFrom(
        { name: "June", number: "06" },
        { name: "Dec", number: "12" },
      ),
      year: fc.integer({ min: 2017, max: 2026 }),
    })
    .chain(({ day, month, year }) =>
      fc.constantFrom(
        `${year}-${month.number}-${day}`,
        `${day}/${month.number}/${year}`,
        `${day} ${month.name} ${year}`,
        `${month.name} ${day}, ${year}`,
        `${month.name} ${year}`,
      ),
    ),
  fc
    .tuple(word, fc.integer({ min: 0, max: 99 }), word)
    .map(
      ([first, number, last]) => `"${first} ${number} of a person's ${last}"`,
    ),
);

/** Ways to write one space inside a paragraph, hard breaks included. */
const space = fc.constantFrom(" ", "  ", "\t", " ", "\n", "\n  ", "  \n");

/** How to write each space and quotation mark of a text, used in turn. */
const style = fc.record({
  spaces: fc.array(space, { minLength: 1, maxLength: 20 }),
  curly: fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
});

type Style = { spaces: string[]; curly: boolean[] };

/** Rewrites the spaces and quotation marks of `text`, and nothing else. */
function restyle(text: string, { spaces, curly }: Style): string {
  let marks = 0;
  let gaps = 0;
  const isCurly = () => curly[marks++ % curly.length] === true;
  return text
    .replace(/"([^"]*)"/g, (quoted, inner) =>
      isCurly() ? `“${inner}”` : quoted,
    )
    .replace(/'/g, (mark) => (isCurly() ? "’" : mark))
    .replace(/ /g, (gap) => spaces[gaps++ % spaces.length] ?? gap);
}

/** What opens the page's prose: nothing, or a marker line's own date. */
const opening = fc.constantFrom(
  "",
  "Disputed 2026-12-30: ",
  "Superseded by [newer](https://example.com/newer) on 2026-12-30: ",
);

/** The grounding findings on a page with this prose, citing this source. */
async function grounding(
  pageProse: string,
  sourceProse: string,
): Promise<Finding[]> {
  const cwd = await makeTestWiki({
    [sourceFile]: source(`# Source\n\n${sourceProse}\n`),
    "areas/page.md": page(`# Page\n\n${pageProse}\n`),
  });
  const { stdout } = await runWiki({ args: ["lint"], cwd });
  const { findings }: { findings: Finding[] } = JSON.parse(stdout);
  return findings.filter((f) => f.rule === "grounding");
}

/** Every file in the test wiki, by path from its root, with its text. */
async function tree(cwd: string): Promise<Record<string, string>> {
  const root = join(cwd, "docs", "research");
  const files: Record<string, string> = {};
  for (const entry of await readdir(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(root, path).split(sep).join("/")] = await readFile(
      path,
      "utf8",
    );
  }
  return files;
}

async function lintFix(
  cwd: string,
): Promise<{ fixed: Finding[]; findings: Finding[] }> {
  const { stdout } = await runWiki({ args: ["lint", "--fix"], cwd });
  return JSON.parse(stdout);
}

/** Markdown for a title or a sentence, some of it about Markdown itself. */
const phrase = fc
  .array(
    fc.constantFrom(
      "Notes",
      "on *linking*",
      "with `[text](path.md)`",
      "and \\[brackets\\]",
      "and a \\` mark",
      "in `<details>`",
      "or `<!-- a comment`",
      "for `**` and `_`",
    ),
    { minLength: 1, maxLength: 4 },
  )
  .map((parts) => parts.join(" "));

const folder = fc.constantFrom(...paraFolders);

/** A link's target by its place in the list of pages, or a file by name. */
const linkTo = fc.oneof(
  fc.nat(),
  fc.constantFrom("index.md" as const, "gone.md" as const),
);

const fixablePage = fc.record({
  folder,
  title: phrase,
  lead: phrase,
  /** Whether the index lists the page, under its folder or a stale one. */
  listed: fc.constantFrom("right", "stale", "no"),
  links: fc.array(fc.record({ to: linkTo, right: fc.boolean() }), {
    maxLength: 3,
  }),
});

/** Ways to write a link to `url`, as a paragraph or a definition. */
const linkForm = fc.constantFrom(
  (url: string) => `See [the page](${url}).`,
  (url: string) => `See [the page](${url} "Its title") and ![it](${url}).`,
  (url: string) => `See [the page][${url.length}].\n\n[${url.length}]: ${url}`,
  (url: string) => `- **[${url}](${url}#notes)**`,
);

const fileName = fc.constantFrom("a-page.md", "a page.md", "page (2).md");

describe("wiki properties", () => {
  test("changing quote style or whitespace never changes grounding findings, and changing a digit produces one", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ claim, lead: word, grounded: fc.boolean() }), {
          minLength: 1,
          maxLength: 5,
        }),
        claim,
        opening,
        style,
        style,
        fc.nat(),
        fc.integer({ min: 1, max: 9 }),
        async (others, changing, opening, pageStyle, sourceStyle, at, add) => {
          const prose = (claims: { lead: string; claim: string }[]) =>
            claims.map(({ lead, claim }) => `${lead} ${claim} `).join("");
          const sourceProse = `${prose(others.filter((c) => c.grounded))}and ${changing} end`;
          const pageProse = (text: string) =>
            `${opening}${prose(others)}and ${text} end`;
          // A finding's line moves when a line break does.
          const withoutLines = (findings: Finding[]) =>
            findings.map(({ line, ...finding }) => finding);

          const before = await grounding(pageProse(changing), sourceProse);
          const restyled = await grounding(
            restyle(pageProse(changing), pageStyle),
            restyle(sourceProse, sourceStyle),
          );
          assert.deepEqual(withoutLines(restyled), withoutLines(before));

          const digits = [...changing.matchAll(/\d/g)];
          const digit = digits[at % digits.length];
          assert.ok(digit);
          const changed =
            changing.slice(0, digit.index) +
            ((Number(digit[0]) + add) % 10) +
            changing.slice(digit.index + 1);
          const text = changed.replaceAll('"', "");
          // Another claim in the source may happen to hold the changed one.
          fc.pre(!sourceProse.includes(text));
          const after = await grounding(
            restyle(pageProse(changed), pageStyle),
            restyle(sourceProse, sourceStyle),
          );
          assert.ok(
            after.some((finding) => finding.text === text),
            `nothing reports ${changed}, changed from ${changing}`,
          );
        },
      ),
      repeatable,
    );
  });

  test("lint --fix twice gives the same files as once, and the fixable findings are gone", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fixablePage, { minLength: 1, maxLength: 4 }),
        folder,
        fc.boolean(),
        async (others, unlistedFolder, hasIndex) => {
          // Always something to fix: an unlisted page and a link to a file
          // that is in another folder.
          const pages = [
            {
              folder: unlistedFolder,
              title: "Unlisted",
              lead: "Not in the index",
              listed: "no",
              links: [],
            },
            {
              folder: "areas" as const,
              title: "Linking",
              lead: "Links to a page in the wrong folder",
              listed: "right",
              links: [{ to: 0, right: false }],
            },
            ...others,
          ].map((p, i) => ({ ...p, name: `page-${i}.md` }));
          const wrongFolder = (right: ParaFolder) =>
            right === "areas" ? "resources" : "areas";

          const files: Record<string, string> = {};
          /** The broken links no fix may or can repair. */
          const unfixable: string[] = [];
          let fixableLinks = 0;
          for (const p of pages) {
            const file = `${p.folder}/${p.name}`;
            const links = p.links.map(({ to, right }) => {
              if (to === "gone.md") {
                unfixable.push(`${file}: gone.md`);
                return "gone.md";
              }
              const target = typeof to === "number" && pages[to % pages.length];
              const [good, bad] = target
                ? [
                    `../${target.folder}/${target.name}`,
                    `../${wrongFolder(target.folder)}/${target.name}`,
                  ]
                : ["../index.md", "index.md"];
              if (right) return good;
              if (p.folder === "archives") unfixable.push(`${file}: ${bad}`);
              else fixableLinks++;
              return bad;
            });
            files[file] = page(
              `# ${p.title}\n\n${p.lead}.\n\n${links.map((url) => `- [link](${url})\n`).join("")}`,
            );
          }
          if (hasIndex) {
            const lines = pages
              .filter((p) => p.listed !== "no")
              .map((p) => {
                const stale = p.listed === "stale";
                if (stale) fixableLinks++;
                return `- [Page](${stale ? wrongFolder(p.folder) : p.folder}/${p.name})\n`;
              });
            files["index.md"] =
              `# Research index\n\n## Areas\n\n${lines.join("")}`;
          }
          const cwd = await makeTestWiki(files);

          const first = await lintFix(cwd);
          const once = await tree(cwd);
          const second = await lintFix(cwd);

          assert.deepEqual(await tree(cwd), once);
          assert.deepEqual(second.fixed, []);

          const isLink = ({ rule }: Finding) =>
            rule === "relative-link" || rule === "index-line";
          const isUnlisted = ({ rule }: Finding) =>
            rule === "orphan" || rule === "index-missing";
          assert.equal(first.fixed.filter(isLink).length, fixableLinks);
          assert.ok(first.fixed.some(isUnlisted));
          assert.deepEqual(first.findings.filter(isUnlisted), []);
          assert.deepEqual(
            first.findings
              .filter(isLink)
              .map(({ file, link }) => `${file}: ${link}`)
              .sort(),
            unfixable.sort(),
          );
        },
      ),
      repeatable,
    );
  });

  test("moving a page there and back restores it and the links to it, and it really moves in between", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.shuffledSubarray([...paraFolders], { minLength: 2, maxLength: 2 }),
        fileName,
        fc.array(fc.record({ folder, linkIn: linkForm, linkOut: linkForm }), {
          minLength: 1,
          maxLength: 4,
        }),
        async ([home = "areas", away = "archives"], name, others) => {
          const from = `${home}/${name}`;
          const to = `${away}/${name}`;
          /** The link to `path` the wiki's rules ask for: the shortest. */
          const url = (folder: ParaFolder, path: string) =>
            encodeURI(posix.relative(folder, path));
          const archived = (folder: ParaFolder) =>
            folder === "archives" ? `archived: ${date}` : "";
          const otherPath = (folder: ParaFolder, i: number) =>
            `${folder}/other-${i}.md`;

          const files: Record<string, string> = {
            [sourceFile]: source("# Source\n"),
            [from]: page(
              [
                "# Notes",
                ...others.map(({ folder, linkOut }, i) =>
                  linkOut(url(home, otherPath(folder, i))),
                ),
                `See [its source](${url(home, sourceFile)}), [itself](${url(home, from)}) and [the web](https://example.com/).\n`,
              ].join("\n\n"),
              archived(home),
            ),
          };
          for (const [i, { folder, linkIn }] of others.entries()) {
            files[otherPath(folder, i)] = page(
              `# Notes\n\n${linkIn(url(folder, from))}\n`,
              archived(folder),
            );
          }
          const cwd = await makeTestWiki(files);
          /** Moves the page and returns every file but the index and log. */
          const move = async (path: string, folder: ParaFolder) => {
            const args = ["move", path, folder, "--apply", "--date", date];
            const { stderr } = await runWiki({ args, cwd });
            assert.equal(stderr, "");
            const { "index.md": _, "log.md": __, ...rest } = await tree(cwd);
            return rest;
          };

          const between = await move(from, away);
          assert.ok(!(from in between), `${from} is still there`);
          assert.ok(to in between, `${to} isn't there`);
          const { stdout } = await runWiki({ args: ["lint"], cwd });
          const { findings }: { findings: Finding[] } = JSON.parse(stdout);
          assert.deepEqual(
            findings.filter((f) => f.rule === "relative-link"),
            [],
          );

          assert.deepEqual(await move(to, home), files);
        },
      ),
      repeatable,
    );
  });
});
