import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import type * as z from "zod";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { adr } from "../src/schemas/adr.ts";
import { landedSpec } from "../src/schemas/spec.ts";
import { fillTemplate } from "./helpers/templates.ts";

const docs = new URL("../docs/", import.meta.url);
const decisions = new URL("architecture/decisions/", docs);
const specs = new URL("specs/", docs);

const issueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/1";

/** Reads a doc's front matter, failing the test if it has none. */
function frontMatterOf(text: string): unknown {
  const result = readFrontMatter(text);
  assert.ok(result.ok, result.ok ? "" : result.message);
  return result.data;
}

/** Asserts the data validates, listing every issue when it doesn't. */
function assertValid(schema: z.ZodType, data: unknown, label: string) {
  const result = schema.safeParse(data);
  assert.ok(
    result.success,
    `${label}: ${result.error?.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ")}`,
  );
}

/** Lists the Markdown files in a folder, leaving out its AGENTS.md. */
async function markdownIn(folder: URL): Promise<string[]> {
  return (await readdir(folder)).filter(
    (name) => name.endsWith(".md") && name !== "AGENTS.md",
  );
}

/**
 * Names a spec after its title, by the closure rule: lowercase, every run of
 * characters other than a–z and 0–9 becomes one hyphen, and hyphens are
 * trimmed from both ends.
 */
function kebabCase(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Fills a doc template's placeholders and reads its front matter. */
async function filledFrontMatter(name: string): Promise<unknown> {
  return frontMatterOf(
    await fillTemplate(name, { spec: issueUrl, issue: issueUrl }),
  );
}

const validAdr = {
  type: "adr",
  status: "proposed",
  date: "2026-12-04",
  "decision-makers": ["Jarrod Rehbein"],
  spec: issueUrl,
  tags: ["adr"],
};

const validSpec = {
  type: "spec",
  status: "built",
  date: "2026-12-04",
  issue: issueUrl,
  tags: ["spec"],
};

describe("committed ADRs", () => {
  test("every ADR in the decisions folder validates", async () => {
    const names = await markdownIn(decisions);
    assert.ok(names.length > 0, "no ADRs found");
    for (const name of names) {
      const text = await readFile(new URL(name, decisions), "utf8");
      assertValid(adr, frontMatterOf(text), name);
    }
  });

  test("every ADR that names a landed spec points at a file that exists", async () => {
    for (const name of await markdownIn(decisions)) {
      const text = await readFile(new URL(name, decisions), "utf8");
      const { spec } = adr.parse(frontMatterOf(text));
      if (!spec.endsWith(".md")) continue;
      await access(new URL(spec, new URL(name, decisions)));
    }
  });
});

describe("committed specs", () => {
  // Passes with nothing to check until the first spec lands.
  test("every landed spec validates", async () => {
    for (const name of await markdownIn(specs)) {
      const text = await readFile(new URL(name, specs), "utf8");
      assertValid(landedSpec, frontMatterOf(text), name);
    }
  });

  // A landed spec is named after its title, in kebab-case, with no number:
  // the issue URL in its front matter is the stable identifier.
  test("every landed spec is named in kebab-case after its title", async () => {
    for (const name of await markdownIn(specs)) {
      const text = await readFile(new URL(name, specs), "utf8");
      const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
      const title = body.match(/^# (.+)$/m)?.[1];
      assert.ok(title, `${name} has no # title`);
      assert.equal(name, `${kebabCase(title)}.md`);
    }
  });
});

// Requirements describe the future end state, so they never track the specs
// that slice them. Requirements have no schema yet, so this only checks the
// fields naming specs are absent.
describe("requirements", () => {
  const requirements = new URL("requirements/", docs);

  /** The spec-naming fields a requirement's front matter carries. */
  function specFields(data: unknown): string[] {
    assert.ok(
      data !== null && typeof data === "object",
      "front matter is not a map",
    );
    return ["spec", "specs"].filter((field) => field in data);
  }

  // Checks only the template until the first requirement lands.
  test("neither the requirement template nor any requirement names its specs", async () => {
    assert.deepEqual(
      specFields(await filledFrontMatter("requirement.md")),
      [],
      "requirement.md",
    );
    const names = (await readdir(requirements, { recursive: true })).filter(
      (name) => name.endsWith(".md") && !name.endsWith("AGENTS.md"),
    );
    for (const name of names) {
      const text = await readFile(new URL(name, requirements), "utf8");
      assert.deepEqual(specFields(frontMatterOf(text)), [], name);
    }
  });
});

describe("doc templates", () => {
  test("an ADR made from the ADR template validates", async () => {
    assertValid(adr, await filledFrontMatter("adr.md"), "adr.md");
  });

  test("a spec made from the spec template validates", async () => {
    assertValid(landedSpec, await filledFrontMatter("spec.md"), "spec.md");
  });
});

describe("ADR front matter", () => {
  test("accepts a spec issue URL", () => {
    assert.equal(adr.safeParse(validAdr).success, true);
  });

  test("accepts a relative path to a landed spec", () => {
    const landed = { ...validAdr, spec: "../../specs/spec-lifecycle.md" };
    assert.equal(adr.safeParse(landed).success, true);
  });

  test("accepts each lifecycle status", () => {
    const landed = { ...validAdr, spec: "../../specs/spec-lifecycle.md" };
    for (const status of [
      "proposed",
      "accepted",
      "rejected",
      "superseded by ADR-0004",
    ]) {
      assert.equal(adr.safeParse({ ...landed, status }).success, true, status);
    }
  });

  test("rejects an accepted or superseded ADR that still names its spec's issue", () => {
    for (const status of ["accepted", "superseded by ADR-0004"]) {
      const result = adr.safeParse({ ...validAdr, status });
      assert.equal(result.success, false, status);
      assert.deepEqual(
        result.error?.issues.map((issue) => issue.path),
        [["spec"]],
        status,
      );
    }
  });

  test("accepts a rejected ADR that still names its spec's issue", () => {
    const rejected = { ...validAdr, status: "rejected" };
    assert.equal(adr.safeParse(rejected).success, true);
  });

  test("rejects an ADR without a spec", () => {
    const { spec: _, ...withoutSpec } = validAdr;
    assert.equal(adr.safeParse(withoutSpec).success, false);
  });

  test("rejects a spec that is neither an issue URL nor a spec path", () => {
    for (const bad of [
      "#1",
      "https://github.com/rehbeinjarrod/scorpion/pull/1",
      "https://example.com/issues/1",
      "../../requirements/thing.md",
      "spec-lifecycle",
      "../specs/spec-lifecycle.md",
    ]) {
      assert.equal(
        adr.safeParse({ ...validAdr, spec: bad }).success,
        false,
        bad,
      );
    }
  });

  test("rejects an unknown status", () => {
    assert.equal(
      adr.safeParse({ ...validAdr, status: "superseded" }).success,
      false,
    );
  });
});

describe("spec front matter", () => {
  test("accepts a landed spec", () => {
    assert.equal(landedSpec.safeParse(validSpec).success, true);
  });

  test("rejects a landed spec without its issue", () => {
    const { issue: _, ...withoutIssue } = validSpec;
    assert.equal(landedSpec.safeParse(withoutIssue).success, false);
  });

  test("rejects an issue that is not a GitHub issue URL", () => {
    assert.equal(
      landedSpec.safeParse({ ...validSpec, issue: "#1" }).success,
      false,
    );
  });

  test("rejects a spec that is not built", () => {
    assert.equal(
      landedSpec.safeParse({ ...validSpec, status: "draft" }).success,
      false,
    );
  });
});
