import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import type * as z from "zod";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { adr } from "../src/schemas/adr.ts";
import { businessRule } from "../src/schemas/business-rule.ts";
import { requirement } from "../src/schemas/requirement.ts";
import { landedSpec } from "../src/schemas/spec.ts";
import { fillTemplate } from "./helpers/templates.ts";

const docs = new URL("../docs/", import.meta.url);

const issueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/1";

function frontMatterOf(text: string): unknown {
  const result = readFrontMatter(text);
  assert.ok(result.ok, result.ok ? "" : result.message);
  return result.data;
}

function assertValid(schema: z.ZodType, data: unknown, label: string) {
  const result = schema.safeParse(data);
  assert.ok(
    result.success,
    `${label}: ${result.error?.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ")}`,
  );
}

async function filledFrontMatter(name: string): Promise<unknown> {
  return frontMatterOf(
    await fillTemplate(name, {
      spec: issueUrl,
      issue: issueUrl,
      source: issueUrl,
      number: "0001",
      requirement: "0001-a-need",
      originator: "Jarrod Rehbein",
    }),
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
  requirements: ["../requirements/0001-a-need.md"],
  tags: ["spec"],
};

describe("requirements", () => {
  const requirements = new URL("requirements/", docs);

  function specFields(data: unknown): string[] {
    assert.ok(
      data !== null && typeof data === "object",
      "front matter is not a map",
    );
    return ["spec", "specs"].filter((field) => field in data);
  }

  test("a requirement whose front matter names its specs is caught", () => {
    for (const field of ["spec", "specs"]) {
      assert.deepEqual(
        specFields(frontMatterOf(`---\n${field}: ${issueUrl}\n---\n`)),
        [field],
      );
    }
  });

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

  test("a requirement made from the requirement template validates", async () => {
    assertValid(
      requirement,
      await filledFrontMatter("requirement.md"),
      "requirement.md",
    );
  });

  test("a business rule made from the business-rule template validates", async () => {
    assertValid(
      businessRule,
      await filledFrontMatter("business-rule.md"),
      "business-rule.md",
    );
  });
});

describe("record templates", () => {
  const headings = async (name: string) =>
    [...(await fillTemplate(name)).matchAll(/^## (.+)$/gm)].map((m) => m[1]);

  test("the requirement template has Need, Rationale, Acceptance criteria and Sources", async () => {
    assert.deepEqual(await headings("requirement.md"), [
      "Need",
      "Rationale",
      "Acceptance criteria",
      "Sources",
    ]);
  });

  test("the business-rule template has Statement and Rationale", async () => {
    assert.deepEqual(await headings("business-rule.md"), [
      "Statement",
      "Rationale",
    ]);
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

  test("rejects a landed spec without its date or its tags", () => {
    const { date: _date, ...withoutDate } = validSpec;
    assert.equal(landedSpec.safeParse(withoutDate).success, false, "date");
    const { tags: _tags, ...withoutTags } = validSpec;
    assert.equal(landedSpec.safeParse(withoutTags).success, false, "tags");
  });

  test("rejects a landed spec with no requirements, an empty list, or a link that isn't a relative path to a Markdown file", () => {
    const { requirements: _, ...withoutRequirements } = validSpec;
    for (const spec of [
      withoutRequirements,
      { ...validSpec, requirements: [] },
      { ...validSpec, requirements: [issueUrl] },
      { ...validSpec, requirements: ["/docs/requirements/0001-a-need.md"] },
      { ...validSpec, requirements: ["../requirements/0001-a-need"] },
      { ...validSpec, requirements: "../requirements/0001-a-need.md" },
    ])
      assert.equal(
        landedSpec.safeParse(spec).success,
        false,
        JSON.stringify(spec),
      );
  });

  test("rejects a landed spec of another type", () => {
    assert.equal(
      landedSpec.safeParse({ ...validSpec, type: "adr" }).success,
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
