import assert from "node:assert/strict";
import { describe, test } from "node:test";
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
    assert.equal(link?.destination, undefined);
  });

  test("gives an inline link or definition the offsets of its destination when it is written as its URL", () => {
    const text = "[a](a.md) [b](b\\_c.md)\n\n[d]: d.md";
    const at = readOutline(text).links.map((link) =>
      link.destination === undefined
        ? undefined
        : text.slice(link.destination.start, link.destination.end),
    );
    assert.deepEqual(at, ["a.md", undefined, "d.md"]);
  });
});
