import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { text } from "node:stream/consumers";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

const date = "2026-12-04";

function page(status = "current", body = "# Page\n") {
  return markdown(
    `
type: wiki
kind: concept
status: ${status}
date: ${date}
updated: ${date}
sources: []
raw: [../raw/2026-12-04-one.md]
tags: []
`,
    body,
  );
}

const source = markdown(`
type: report
captured: ${date}
agent: research
tags: []
`);

async function hook(cwd: string, mode: string, input: object) {
  const result = await runWiki({
    args: ["hook", mode],
    cwd,
    stdin: JSON.stringify({ cwd, ...input }),
  });
  return { ...result, json: JSON.parse(result.stdout) };
}

function toolInput(cwd: string, tool: string, path: string) {
  return {
    hook_event_name: "PreToolUse",
    tool_name: tool,
    tool_input: { file_path: join(cwd, path) },
  };
}

const queued = `# Research index\n\n## Sources awaiting ingest\n\n- [One](raw/2026-12-04-one.md)\n`;
const sourceLog = `# Research log\n\n## [${date}] source | One\n\n- **Source**: [One](raw/2026-12-04-one.md)\n`;

describe("wiki hook guard", () => {
  test("denies an edit to a captured source", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": source,
      "index.md": queued,
      "log.md": sourceLog,
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Edit", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.hookSpecificOutput.hookEventName, "PreToolUse");
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
    assert.match(
      result.json.hookSpecificOutput.permissionDecisionReason,
      /raw\/2026-12-04-one\.md/,
    );
  });

  test("denies a write over a source that exists, attachments included", async () => {
    const cwd = await makeTestWiki({ "raw/assets/figure.png": "png" });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/assets/figure.png"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("denies a write over an attachment while its source is uncaptured", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": "# Clipped without front matter\n",
      "raw/assets/figure.png": "png",
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/assets/figure.png"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  // An error would let the write through: only a denial stops it.
  test("denies a write over an attachment even when the wiki can't be linted", async () => {
    const cwd = await makeTestWiki({
      areas: "A file where a folder should be.\n",
      "raw/assets/figure.png": "png",
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/assets/figure.png"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("denies an edit to a captured source its log entry names by path", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": source,
      "index.md": queued,
      "log.md": `# Research log\n\n## [${date}] source | One\n\nSaved to \`raw/2026-12-04-one.md\`.\n`,
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("allows capture to fix the front matter of a logged, queued source", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": markdown("type: research\ndate: 2026-12-04"),
      "index.md": queued,
      "log.md": sourceLog,
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Edit", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.json, {});
  });

  test("allows capture to complete a source no source log entry names", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": "# Clipped without front matter\n",
      "index.md": queued,
      "log.md": `# Research log\n\n## [${date}] ingest | One\n\n- **Source**: [One](raw/2026-12-04-one.md)\n`,
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Edit", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.deepEqual(result.json, {});
  });

  test("allows completing a source with no index or log", async () => {
    const cwd = await makeTestWiki({ "raw/2026-12-04-one.md": source });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.deepEqual(result.json, {});
  });

  test("allows writing a new source", async () => {
    const cwd = await makeTestWiki({ "raw/2026-12-04-one.md": source });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Write", "docs/research/raw/2026-12-05-two.md"),
    );
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.json, {});
  });

  test("allows editing a page", async () => {
    const cwd = await makeTestWiki({ "areas/page.md": page() });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Edit", "docs/research/areas/page.md"),
    );
    assert.deepEqual(result.json, {});
  });

  test("denies an edit to a captured source while another is uncaptured", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": source,
      "raw/2026-12-05-two.md": "# Clipped without front matter\n",
      "index.md": queued,
      "log.md": sourceLog,
    });
    const result = await hook(
      cwd,
      "guard",
      toolInput(cwd, "Edit", "docs/research/raw/2026-12-04-one.md"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("resolves a relative path from the hook's cwd, or from the repo without one", async () => {
    const repo = await makeTestWiki({ "raw/assets/figure.png": "png" });
    for (const [cwd, file_path] of [
      [join(repo, "docs/research"), "raw/assets/figure.png"],
      [undefined, "docs/research/raw/assets/figure.png"],
    ]) {
      const result = await hook(repo, "guard", {
        cwd,
        tool_input: { file_path },
      });
      assert.equal(
        result.json.hookSpecificOutput?.permissionDecision,
        "deny",
        file_path,
      );
    }
  });
});

function archived(extra = "") {
  return markdown(
    `
type: wiki
kind: concept
status: current
date: ${date}
updated: ${date}
archived: ${date}
sources: []
raw: [../raw/2026-12-04-one.md]
tags: []
`,
    `# Old\n${extra}\nA finding from then.\n`,
  );
}

const seeNewer = "\nSee newer: [New](../areas/new.md)\n";

function editInput(cwd: string, path: string, from: string, to: string) {
  const input = toolInput(cwd, "Edit", path);
  return {
    ...input,
    tool_input: { ...input.tool_input, old_string: from, new_string: to },
  };
}

function writeInput(cwd: string, path: string, content: string) {
  const input = toolInput(cwd, "Write", path);
  return { ...input, tool_input: { ...input.tool_input, content } };
}

describe("wiki hook guard on archived pages", () => {
  const path = "docs/research/archives/old.md";

  test("allows an Edit that adds a See newer line beneath the title", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      editInput(cwd, path, "# Old\n", `# Old\n${seeNewer}`),
    );
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.json, {});
  });

  test("allows a Write that only adds a See newer line", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      writeInput(cwd, path, archived(seeNewer)),
    );
    assert.deepEqual(result.json, {});
  });

  test("allows taking a See newer line back out, as rejecting an ingest does", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived(seeNewer) });
    const result = await hook(cwd, "guard", editInput(cwd, path, seeNewer, ""));
    assert.deepEqual(result.json, {});
  });

  test("allows a See newer line whatever surrounds the title", async () => {
    for (const text of [
      "# Old\nA finding straight under the title.\n",
      "# Old\n\nNo front matter, but a rule.\n\n---\n\n# Later\n\nMore.\n",
      "---\n# A comment\nstatus: current\n---\n# Old\n\nA finding.\n",
      "---\nstatus: current\n# A last comment\n---\n# Old\n\nA finding.\n",
    ]) {
      const cwd = await makeTestWiki({ "archives/old.md": text });
      const result = await hook(
        cwd,
        "guard",
        editInput(cwd, path, "# Old\n", `# Old\n${seeNewer}\n`),
      );
      assert.deepEqual(result.json, {}, text);
    }
  });

  test("denies a See newer line on a page with no title or unclosed front matter", async () => {
    for (const [text, after] of [
      ["A finding.\n", `${seeNewer}\nA finding.\n`],
      ["---\n# Old\n\nA finding.\n", `---\n# Old\n${seeNewer}\nA finding.\n`],
    ] as const) {
      const cwd = await makeTestWiki({ "archives/old.md": text });
      const result = await hook(cwd, "guard", writeInput(cwd, path, after));
      assert.equal(
        result.json.hookSpecificOutput?.permissionDecision,
        "deny",
        text,
      );
    }
  });

  test("denies an Edit with replace_all that also changes a finding", async () => {
    const cwd = await makeTestWiki({
      "archives/old.md": `${archived(seeNewer)}\nSee [New](../areas/new.md).\n`,
    });
    const input = editInput(cwd, path, "areas/new.md", "areas/newer.md");
    const result = await hook(cwd, "guard", {
      ...input,
      tool_input: { ...input.tool_input, replace_all: true },
    });
    assert.equal(result.json.hookSpecificOutput?.permissionDecision, "deny");
  });

  test("denies an Edit to an archived page's findings", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      editInput(cwd, path, "A finding from then.", "A finding from now."),
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.hookSpecificOutput.hookEventName, "PreToolUse");
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
    assert.match(
      result.json.hookSpecificOutput.permissionDecisionReason,
      /archives\/old\.md/,
    );
  });

  test("denies an Edit to an archived page's front matter", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      editInput(cwd, path, "status: current", "status: superseded"),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("denies a Write that adds a See newer line and changes anything else", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      writeInput(
        cwd,
        path,
        archived(seeNewer).replace("from then", "from now"),
      ),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("denies a See newer line anywhere but beneath the title", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      editInput(
        cwd,
        path,
        "A finding from then.\n",
        `A finding from then.\n${seeNewer}`,
      ),
    );
    assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
  });

  test("denies blank lines or line endings changed outside the See newer line", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    for (const content of [
      archived().replace("from then", "from\n\nthen"),
      `${archived()}\n`,
      archived().replaceAll("\n", "\r\n"),
    ]) {
      const result = await hook(cwd, "guard", writeInput(cwd, path, content));
      assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
    }
  });

  test("denies an Edit whose result it can't work out", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    for (const input of [
      editInput(cwd, path, "Not in the page.", "Anything."),
      toolInput(cwd, "Edit", path),
    ]) {
      const result = await hook(cwd, "guard", input);
      assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
    }
  });

  test("denies a line that only looks like a See newer line", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    for (const line of [
      "See newer: it was wrong.",
      "See newer: [New](../areas/new.md), as this was wrong.",
      "This was wrong. See newer: [New](../areas/new.md)",
    ]) {
      const result = await hook(
        cwd,
        "guard",
        editInput(cwd, path, "# Old\n", `# Old\n\n${line}\n`),
      );
      assert.equal(
        result.json.hookSpecificOutput?.permissionDecision,
        "deny",
        line,
      );
    }
  });

  test("allows writing a new page into the archive", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const result = await hook(
      cwd,
      "guard",
      writeInput(cwd, "docs/research/archives/new.md", archived()),
    );
    assert.deepEqual(result.json, {});
  });
});

describe("wiki hook lint", () => {
  function postToolUse(cwd: string, path: string) {
    return {
      ...toolInput(cwd, "Write", path),
      hook_event_name: "PostToolUse",
    };
  }

  test("returns the edited page's findings to Claude", async () => {
    const cwd = await makeTestWiki({
      "areas/broken.md": page("current", "# Broken\n\n[Gone](missing.md)\n"),
      "areas/other.md": "no front matter\n",
    });
    const result = await hook(
      cwd,
      "lint",
      postToolUse(cwd, "docs/research/areas/broken.md"),
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.decision, "block");
    assert.match(result.json.reason, /missing\.md/);
    assert.doesNotMatch(result.json.reason, /other\.md/);
    assert.match(
      result.json.reason,
      /relative-link \(line 14\): No file at areas\/missing\.md/,
    );
    assert.match(result.json.reason, /orphan/);
  });

  test("lists one finding, or several, one to a line", async () => {
    const cwd = await makeTestWiki({
      "areas/one.md": page(),
      "areas/two.md": page("current", "# Two\n\n[Gone](missing.md)\n"),
      "raw/2026-12-04-one.md": source,
    });
    const orphan =
      "- orphan: Nothing links to this page and the index doesn't list it, so nothing reaches it";
    for (const [path, reason] of [
      [
        "areas/one.md",
        `Wiki lint found 1 problem in areas/one.md; fix it:\n${orphan}`,
      ],
      [
        "areas/two.md",
        `Wiki lint found 2 problems in areas/two.md; fix them:\n- relative-link (line 14): No file at areas/missing.md\n${orphan}`,
      ],
    ] as const) {
      const result = await hook(
        cwd,
        "lint",
        postToolUse(cwd, `docs/research/${path}`),
      );
      assert.deepEqual(result.json, { decision: "block", reason });
    }
  });

  test("names the property a front-matter finding is on", async () => {
    const cwd = await makeTestWiki({
      "projects/p.md": markdown(
        `
type: wiki
kind: concept
status: current
date: ${date}
updated: ${date}
sources: []
raw: [../raw/2026-12-04-one.md]
objective: still to build
tags: []
`,
        "# P\n",
      ),
    });
    const result = await hook(
      cwd,
      "lint",
      postToolUse(cwd, "docs/research/projects/p.md"),
    );
    assert.match(
      result.json.reason,
      /\n- front-matter \(objective\): Must be one fixed link: /,
    );
  });

  test("returns the findings in the index and the log", async () => {
    const cwd = await makeTestWiki({
      "index.md": "# Index\n\n[Gone](areas/gone.md)\n",
      "log.md": "# Log\n\n## Not an entry\n",
    });
    for (const [file, rule] of [
      ["index.md", /\n- index-line \(line 3\): /],
      ["log.md", /\n- log-heading \(line 3\): /],
    ] as const) {
      const result = await hook(
        cwd,
        "lint",
        postToolUse(cwd, `docs/research/${file}`),
      );
      assert.equal(result.json.decision, "block", file);
      assert.match(result.json.reason, rule);
    }
  });

  test("ignores a committed doc outside the wiki that has a finding", async () => {
    const cwd = await makeTestWiki({
      "areas/page.md": page(),
      "../guide.md": "[Page](research/areas/page.md)\n",
    });
    const lint = await runWiki({ args: ["lint", "docs/guide.md"], cwd });
    assert.equal(lint.exitCode, 1, "lint itself reports the doc");
    const result = await hook(cwd, "lint", postToolUse(cwd, "docs/guide.md"));
    assert.deepEqual(result.json, {});
  });

  test("returns nothing for a page with no findings", async () => {
    const cwd = await makeTestWiki({
      "areas/page.md": page(),
      "raw/2026-12-04-one.md": source,
      "index.md":
        "# Index\n\n## Areas\n\n- [Page](areas/page.md): A page. (concept)\n",
      "log.md": `# Log\n\n## [${date}] source | One\n\n- **Source**: [One](raw/2026-12-04-one.md)\n`,
    });
    const result = await hook(
      cwd,
      "lint",
      postToolUse(cwd, "docs/research/areas/page.md"),
    );
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.json, {});
  });

  test("ignores files outside the wiki's pages, index and log", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-05-two.md": "no front matter\n",
    });
    for (const path of [
      "docs/research/raw/2026-12-05-two.md",
      "src/thing.ts",
      "docs/research/areas/notes.txt",
    ]) {
      const result = await hook(cwd, "lint", postToolUse(cwd, path));
      assert.deepEqual(result.json, {}, path);
    }
  });
});

const skillsLine =
  "Use the wiki's skills for any work in it: wiki-capture registers a source, such as a report, a clipping, pasted text or a URL, and says how a background research agent hands its report over, so open it before starting one; wiki-ingest compiles a captured source into pages, or lists the sources awaiting ingest; wiki-query answers a question from those pages; wiki-lint checks the wiki's health; wiki-review runs the weekly review; wiki-promote restates a finding in the committed docs.";

describe("wiki hook summary", () => {
  test("reports sources awaiting ingest, draft and disputed counts and the last five log headings", async () => {
    const headings = Array.from(
      { length: 7 },
      (_, i) => `## [2026-12-0${i + 1}] lint | Pass ${i + 1}`,
    );
    const cwd = await makeTestWiki({
      "raw/2026-12-04-one.md": source,
      "raw/2026-12-04-two.md": source,
      "areas/a.md": page("draft"),
      "areas/b.md": page("draft"),
      "resources/c.md": page("disputed"),
      "resources/d.md": page("current"),
      "index.md": [
        "# Index",
        "",
        "## Sources awaiting ingest",
        "",
        "- [Two](raw/2026-12-04-two.md)",
        "",
      ].join("\n"),
      "log.md": [
        "# Log",
        "",
        `## [${date}] source | One`,
        "",
        "- **Source**: [One](raw/2026-12-04-one.md)",
        "",
        `## [${date}] source | Two`,
        "",
        "- **Source**: [Two](raw/2026-12-04-two.md)",
        "",
        ...headings.flatMap((h) => [h, ""]),
      ].join("\n"),
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "startup",
    });
    assert.equal(result.exitCode, 0);
    const context = result.json.hookSpecificOutput;
    assert.equal(context.hookEventName, "SessionStart");
    const text: string = context.additionalContext;
    assert.match(text, /raw\/2026-12-04-two\.md/);
    assert.doesNotMatch(text, /raw\/2026-12-04-one\.md/);
    assert.match(text, /Drafts: 2/);
    assert.match(text, /Disputed: 1/);
    for (const heading of headings.slice(2)) assert.ok(text.includes(heading));
    for (const heading of headings.slice(0, 2)) {
      assert.ok(!text.includes(heading), heading);
    }
  });

  test("lists a URL whose page waits to be clipped, until a clipping of it is captured", async () => {
    const waiting = (title: string) =>
      [
        `## [${date}] source | ${title}`,
        "",
        "Not captured: waiting for the operator to clip it with Web Clipper.",
        "",
      ].join("\n");
    const clipping = (url: string) =>
      markdown(`type: clipping\ncaptured: ${date}\nurl: ${url}\ntags: []`);
    const cwd = await makeTestWiki({
      "raw/2026-12-04-clipped.md": clipping("https://example.com/clipped"),
      "raw/2026-12-04-uncaptured.md": clipping("https://example.com/waiting"),
      "index.md": [
        "# Index",
        "",
        "## Sources awaiting ingest",
        "",
        "- [Clipped](raw/2026-12-04-clipped.md)",
        "",
      ].join("\n"),
      "log.md": [
        "# Log",
        "",
        waiting("https://example.com/waiting"),
        waiting("https://example.com/clipped"),
        `## [${date}] source | Clipped`,
        "",
        "- **Source**: [Clipped](raw/2026-12-04-clipped.md)",
        "",
      ].join("\n"),
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "startup",
    });
    const text: string = result.json.hookSpecificOutput.additionalContext;
    assert.match(
      text,
      /URLs waiting to be clipped: 1\n- https:\/\/example\.com\/waiting\n/,
    );
    assert.doesNotMatch(text, /- https:\/\/example\.com\/clipped/);

    const lint = await runWiki({ args: ["lint"], cwd });
    assert.deepEqual(
      JSON.parse(lint.stdout).findings.filter(
        (f: { file: string }) => f.file === "log.md",
      ),
      [],
      "a waiting URL's source entry is a valid log entry",
    );
  });

  test("lists a URL as waiting only for a source entry that opens with Not captured", async () => {
    const entry = (operation: string, name: string, ...body: string[]) =>
      [
        `## [${date}] ${operation} | https://example.com/${name}`,
        ...body,
        "",
      ].join("\n");
    const cwd = await makeTestWiki({
      "log.md": [
        entry("source", "indented", "  ", "  Not captured: clip it."),
        entry("source", "midline", "It was not captured: odd."),
        entry("query", "query", "Not captured: clip it."),
        entry("source", "later", "Captured.", "Not captured: its figures."),
        `## [${date}] source | https://example.com/empty`,
      ].join("\n"),
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "startup",
    });
    const text: string = result.json.hookSpecificOutput.additionalContext;
    assert.match(
      text,
      /URLs waiting to be clipped: 1\n- https:\/\/example\.com\/indented\n/,
    );
  });

  test("names the wiki's skills, and not its rules file", async () => {
    const cwd = await makeTestWiki({
      "AGENTS.md": "# Rules\n",
      "areas/a.md": page(),
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "startup",
    });
    const text: string = result.json.hookSpecificOutput.additionalContext;
    assert.equal(text.split("\n")[1], skillsLine);
    assert.doesNotMatch(text, /AGENTS\.md/);
  });

  test("says so when nothing awaits ingest and the log is empty, in a wiki with its committed files", async () => {
    const cwd = await makeTestWiki({
      "AGENTS.md": "# Rules\n",
      "dashboard.base": "views: []\n",
      "areas/a.md": page(),
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "compact",
    });
    assert.equal(
      result.json.hookSpecificOutput.additionalContext,
      [
        "Research wiki at docs/research:",
        skillsLine,
        "Sources awaiting ingest: none",
        "Drafts: 0",
        "Disputed: 0",
        "Latest log entries: none",
      ].join("\n"),
    );
  });

  test("lists sources awaiting capture, and reads past files without front matter", async () => {
    const cwd = await makeTestWiki({
      "areas/bare.md": "# No front matter\n",
      "areas/draft.md": page("draft"),
      "raw/2026-12-04-one.md": "# Clipped without front matter\n",
      "raw/assets/notes.md": "# An attachment\n",
      "log.md": `# Log\n\n## [${date}] lint | Pass\n`,
    });
    const result = await hook(cwd, "summary", {
      hook_event_name: "SessionStart",
      source: "startup",
    });
    assert.equal(
      result.json.hookSpecificOutput.additionalContext,
      [
        "Research wiki at docs/research:",
        skillsLine,
        "Sources awaiting ingest: none",
        "Sources awaiting capture: 1",
        "- raw/2026-12-04-one.md",
        "Drafts: 1",
        "Disputed: 0",
        "Latest log entries: 1",
        `- ## [${date}] lint | Pass`,
      ].join("\n"),
    );
  });
});

const committedOnly = {
  "AGENTS.md": "# Rules\n",
  "dashboard.base": "views: []\n",
};

function assertNoWiki(mode: string, result: Awaited<ReturnType<typeof hook>>) {
  assert.equal(result.exitCode, 0);
  if (mode === "summary") {
    const context = result.json.hookSpecificOutput;
    assert.equal(context.hookEventName, "SessionStart");
    assert.match(
      context.additionalContext,
      /No research wiki at docs\/research/,
    );
  } else {
    assert.deepEqual(result.json, {});
  }
}

const modeInputs = [
  ["guard", { tool_name: "Edit", tool_input: { file_path: "/x/raw/a.md" } }],
  ["lint", { tool_name: "Edit", tool_input: { file_path: "/x/areas/a.md" } }],
  ["summary", { hook_event_name: "SessionStart", source: "resume" }],
] as const;

describe("wiki hook without a research wiki", () => {
  for (const [mode, input] of modeInputs) {
    test(`${mode} does nothing${mode === "summary" ? " and says so" : ""}`, async () => {
      const cwd = await makeTempFolder("no-wiki");
      assertNoWiki(mode, await hook(cwd, mode, input));
    });
  }
});

describe("wiki hook with only the committed rules file and dashboard", () => {
  for (const [mode, input] of modeInputs) {
    test(`${mode} does nothing`, async () => {
      const cwd = await makeTestWiki(committedOnly);
      assertNoWiki(mode, await hook(cwd, mode, input));
    });
  }
});

const wikiScript = fileURLToPath(
  new URL("../scripts/wiki.ts", import.meta.url),
);
const presenceModule = fileURLToPath(
  new URL("../src/wiki/presence.ts", import.meta.url),
);

async function scriptWithoutTheLibrary(): Promise<string> {
  const repo = await makeTempFolder("no-library");
  for (const [path, source] of [
    ["scripts/wiki.ts", wikiScript],
    ["src/wiki/presence.ts", presenceModule],
  ] as const) {
    await mkdir(dirname(join(repo, path)), { recursive: true });
    await copyFile(source, join(repo, path));
  }
  await writeFile(join(repo, "package.json"), '{ "type": "module" }\n');
  return join(repo, "scripts/wiki.ts");
}

describe("wiki hook script without a research wiki, the library or its dependencies", () => {
  for (const [mode, input] of modeInputs) {
    test(`${mode} does nothing`, async () => {
      const script = await scriptWithoutTheLibrary();
      const cwd = await makeTestWiki(committedOnly);
      const child = spawnSync(process.execPath, [script, "hook", mode], {
        cwd,
        input: JSON.stringify(input),
        encoding: "utf8",
      });
      assertNoWiki(mode, {
        exitCode: child.status ?? -1,
        stdout: child.stdout,
        stderr: child.stderr,
        json: JSON.parse(child.stdout),
      });
    });
  }
});

describe("wiki lint script", () => {
  test("finishes while its stdin stays open", async () => {
    const cwd = await makeTestWiki({ "index.md": "# Index\n" });
    const child = spawn(process.execPath, [wikiScript, "lint"], {
      cwd,
      stdio: ["pipe", "ignore", "pipe"],
    });
    const timer = setTimeout(() => child.kill(), 10_000);
    const stderr = text(child.stderr);
    const [code, signal] = await once(child, "exit");
    clearTimeout(timer);
    child.stdin.end();
    assert.deepEqual(
      { code, signal, stderr: await stderr },
      {
        code: 0,
        signal: null,
        stderr: "",
      },
    );
  });
});

describe("wiki hook input", () => {
  test("rejects anything but one known mode", async () => {
    const cwd = await makeTestWiki({});
    for (const modes of [[], ["nope"], ["guard", "lint"]]) {
      const result = await runWiki({
        args: ["hook", ...modes],
        cwd,
        stdin: "{}",
      });
      assert.equal(result.exitCode, 1);
      assert.equal(result.stdout, "");
      assert.match(
        result.stderr,
        /^hook takes one mode: guard, lint, summary\n\nUsage: wiki /,
      );
    }
  });

  test("guard and lint change nothing when the input names no file", async () => {
    const cwd = await makeTestWiki({ "index.md": "# Index\n" });
    for (const mode of ["guard", "lint"]) {
      for (const input of [{}, { tool_input: {} }]) {
        const result = await hook(cwd, mode, input);
        assert.equal(result.exitCode, 0);
        assert.deepEqual(result.json, {});
      }
    }
  });

  test("rejects stdin that isn't JSON", async () => {
    const cwd = await makeTestWiki({ "index.md": "# Index\n" });
    const result = await runWiki({
      args: ["hook", "guard"],
      cwd,
      stdin: "not json",
    });
    assert.equal(result.exitCode, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /JSON/);
  });

  test("rejects JSON that isn't a hook's input, and names the field", async () => {
    const cwd = await makeTestWiki({ "index.md": "# Index\n" });
    for (const [input, named] of [
      [[], /object/],
      [null, /object/],
      [{ tool_input: "areas/a.md" }, /tool_input/],
      [{ tool_input: { file_path: 1 } }, /tool_input\.file_path/],
    ] as const) {
      for (const mode of ["guard", "lint", "summary"]) {
        const result = await runWiki({
          args: ["hook", mode],
          cwd,
          stdin: JSON.stringify(input),
        });
        assert.equal(result.exitCode, 1, `${mode} ${JSON.stringify(input)}`);
        assert.match(result.stderr, named);
      }
    }
  });

  // Rejecting the input would let the edit through: only a denial stops it.
  test("still denies an archived page's edit when its other fields are malformed", async () => {
    const cwd = await makeTestWiki({ "archives/old.md": archived() });
    const file_path = join(cwd, "docs/research/archives/old.md");
    for (const input of [
      { tool_input: { file_path, content: 1 } },
      { tool_input: { file_path, old_string: 1, new_string: null } },
      {
        tool_input: {
          file_path,
          old_string: "# ",
          new_string: "# New ",
          replace_all: 1,
        },
      },
      { cwd: 1, tool_input: { file_path, content: "New." } },
    ]) {
      const result = await hook(cwd, "guard", input);
      assert.equal(result.exitCode, 0);
      assert.equal(result.json.hookSpecificOutput.permissionDecision, "deny");
    }
  });
});

interface Registration {
  event: string;
  matcher: string;
  type: string;
  if: string | undefined;
  command: string;
}

async function registrations(): Promise<Registration[]> {
  const settings = JSON.parse(
    await readFile(
      new URL("../.claude/settings.json", import.meta.url),
      "utf8",
    ),
  ) as {
    hooks: Record<
      string,
      {
        matcher?: string;
        hooks: { type: string; if?: string; command: string }[];
      }[]
    >;
  };
  return Object.entries(settings.hooks).flatMap(([event, groups]) =>
    groups.flatMap((group) =>
      group.hooks.map((hook) => ({
        event,
        matcher: group.matcher ?? "",
        type: hook.type,
        if: hook.if,
        command: hook.command,
      })),
    ),
  );
}

const modeCommand = (mode: string) =>
  `cd "$CLAUDE_PROJECT_DIR" && node scripts/wiki.ts hook ${mode}`;

function matches(matcher: string, value: string): boolean {
  return matcher === "" || new RegExp(`^(?:${matcher})$`).test(value);
}

async function conditionsRunning(
  event: string,
  value: string,
  mode: string,
): Promise<(string | undefined)[]> {
  return (await registrations())
    .filter(
      (hook) =>
        hook.event === event &&
        hook.type === "command" &&
        matches(hook.matcher, value) &&
        hook.command === modeCommand(mode),
    )
    .map((hook) => hook.if);
}

describe("wiki hook registration in .claude/settings.json", () => {
  for (const tool of ["Edit", "Write"]) {
    test(`the source guard runs before ${tool} on a source`, async () => {
      const ifs = await conditionsRunning("PreToolUse", tool, "guard");
      assert.ok(ifs.includes(`${tool}(docs/research/raw/**)`), String(ifs));
    });
  }

  test("the page lint runs after Edit and Write under the wiki", async () => {
    for (const tool of ["Edit", "Write"]) {
      const ifs = await conditionsRunning("PostToolUse", tool, "lint");
      assert.ok(ifs.includes(`${tool}(docs/research/**)`), String(ifs));
    }
  });

  test("the guard runs before Edit and Write on an archived page", async () => {
    for (const tool of ["Edit", "Write"]) {
      const ifs = await conditionsRunning("PreToolUse", tool, "guard");
      assert.ok(
        ifs.includes(`${tool}(docs/research/archives/**)`),
        String(ifs),
      );
    }
  });

  for (const source of ["startup", "resume", "compact"]) {
    test(`the summary runs at session start on ${source}`, async () => {
      assert.deepEqual(
        await conditionsRunning("SessionStart", source, "summary"),
        [undefined],
      );
    });
  }

  test("each mode is registered only on its own event", async () => {
    const events: Record<string, string> = {
      guard: "PreToolUse",
      lint: "PostToolUse",
      summary: "SessionStart",
    };
    for (const hook of await registrations()) {
      const mode = /node scripts\/wiki\.ts hook (\w+)/.exec(hook.command)?.[1];
      if (mode !== undefined) assert.equal(hook.event, events[mode], mode);
    }
  });
});
