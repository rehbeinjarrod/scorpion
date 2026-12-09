import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { resolveLink } from "../src/markdown/links.ts";
import { readOutline } from "../src/markdown/parse.ts";

const kindsIn = (text: string) =>
  readOutline(text).links.map(({ kind, url }) => [kind, url]);

describe("a Markdown link's kind", () => {
  test("names each link as an autolink, an inline link or image, or a definition", () => {
    const text = [
      "<https://example.com/a> and https://example.com/b and",
      "[c](c.md) and ![d](d.png) and [e] and [f][e].",
      "",
      "[e]: e.md",
    ].join("\n");
    assert.deepEqual(kindsIn(text), [
      ["autolink", "https://example.com/a"],
      ["autolink", "https://example.com/b"],
      ["inline", "c.md"],
      ["inline", "d.png"],
      ["definition", "e.md"],
    ]);
  });

  test("gives an autolink no destination, as its URL is its text too", () => {
    const [link] = readOutline("<https://example.com/a>").links;
    assert.equal(link?.verbatimDestination, undefined);
  });

  test("gives an inline link or definition the offsets of its destination when it is written as its URL", () => {
    const text = "[a](a.md) [b](b\\_c.md)\n\n[d]: d.md";
    const at = readOutline(text).links.map((link) =>
      link.verbatimDestination === undefined
        ? undefined
        : text.slice(
            link.verbatimDestination.start,
            link.verbatimDestination.end,
          ),
    );
    assert.deepEqual(at, ["a.md", undefined, "d.md"]);
  });
});

describe("resolving a link from a file", () => {
  const kindOf = (url: string) => resolveLink("/docs/a.md", url).kind;

  test("names an empty link, one with a scheme, or one that starts with / or //, as external", () => {
    for (const url of [
      "https://example.com",
      "mailto:a@b.c",
      "/a.md",
      "//example.com/a.md",
      "",
    ]) {
      assert.equal(kindOf(url), "external", url);
    }
  });

  test("names a link that isn't valid percent-encoding as malformed", () => {
    assert.equal(kindOf("b%zz.md"), "malformed");
  });

  test("resolves a relative link against the file's folder, decoding its anchor fully for GitHub and with decodeURI for Obsidian", () => {
    assert.deepEqual(resolveLink("/docs/a.md", "b%20c.md#d%20e%2Ff"), {
      kind: "relative",
      target: "/docs/b c.md",
      githubAnchor: "d e/f",
      obsidianAnchor: "d e%2Ff",
    });
  });
});

describe("a Markdown file's first paragraph", () => {
  test("is the plain text of the first top-level paragraph, not one in a quote or list", () => {
    const text =
      "# Title\n\n> quoted\n\n- listed\n\nThe *first*\nparagraph.\n\nThe second.";
    assert.equal(readOutline(text).firstParagraph, "The first paragraph.");
  });

  test("is missing when the file has no top-level paragraph", () => {
    assert.equal(readOutline("# Title\n\n> quoted").firstParagraph, undefined);
  });
});
