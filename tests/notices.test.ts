import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { thirdPartyNotices } from "../scripts/notices.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const modules = await makeTempFolder("notices");

async function makePackage(
  dir: string,
  manifest: Record<string, unknown>,
  files: Record<string, string>,
): Promise<string> {
  const path = join(modules, dir);
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "package.json"), JSON.stringify(manifest));
  for (const [name, content] of Object.entries(files))
    await writeFile(join(path, name), content);
  return path;
}

describe("third-party notices", () => {
  test("gives each package's own licence file, sorted by name", async () => {
    const zed = await makePackage(
      "zed",
      { name: "zed", version: "1.0.0", license: "ISC" },
      { LICENSE: "ISC licence of zed\n" },
    );
    const alpha = await makePackage(
      "alpha",
      { name: "alpha", version: "2.1.0", license: "MIT" },
      { license: "MIT licence of alpha" },
    );
    const notices = await thirdPartyNotices([zed, alpha]);
    assert.match(
      notices,
      /^alpha@2\.1\.0 \(MIT\)\n=+\n\nMIT licence of alpha\n/m,
    );
    assert.match(notices, /^zed@1\.0\.0 \(ISC\)\n=+\n\nISC licence of zed\n/m);
    assert.ok(notices.indexOf("alpha@") < notices.indexOf("zed@"));
    assert.ok(notices.endsWith("\n") && !notices.endsWith("\n\n\n"));
  });

  test("reads LICENSE.md and LICENCE, and the old licenses field", async () => {
    const md = await makePackage(
      "md",
      { name: "md", version: "1.0.0", license: "MIT" },
      { "LICENSE.md": "markdown licence" },
    );
    const british = await makePackage(
      "british",
      {
        name: "british",
        version: "1.0.0",
        licenses: [{ type: "BSD-2-Clause" }],
      },
      { LICENCE: "british licence" },
    );
    const notices = await thirdPartyNotices([md, british]);
    assert.match(notices, /markdown licence/);
    assert.match(notices, /^british@1\.0\.0 \(BSD-2-Clause\)$/m);
    assert.match(notices, /british licence/);
  });

  test("falls back to a README's License section when there is no licence file", async () => {
    const readme = await makePackage(
      "readme",
      { name: "readme", version: "0.2.2", licenses: [{ type: "MIT" }] },
      {
        "Readme.md":
          "readme\n======\n\nUsage\n-----\n\nuse it\n\nLicense\n=======\n\nCopyright 2010 Someone\n\n[MIT license](http://example.org)\n",
      },
    );
    const notices = await thirdPartyNotices([readme]);
    assert.match(
      notices,
      /readme@0\.2\.2 \(MIT\)\n=+\n\nCopyright 2010 Someone\n\n\[MIT license\]\(http:\/\/example\.org\)\n/,
    );
    assert.doesNotMatch(notices, /use it/);
    assert.match(
      notices,
      /\n\nThe README links to the MIT licence[^\n]*\n\nPermission is hereby granted, free of charge,[\s\S]*OTHER DEALINGS IN THE\nSOFTWARE\.\n$/,
    );
  });

  test("reads a #-style License heading up to the next heading", async () => {
    const hashed = await makePackage(
      "hashed",
      { name: "hashed", version: "1.0.0", license: "ISC" },
      {
        "README.md":
          "# hashed\n\n## License\n\nMIT © Someone\n\n## Other\n\nnot it\n",
      },
    );
    const notices = await thirdPartyNotices([hashed]);
    assert.match(notices, /MIT © Someone/);
    assert.doesNotMatch(notices, /not it/);
    assert.doesNotMatch(notices, /Permission is hereby granted/);
  });

  test("refuses a package with neither a licence file nor a License section", async () => {
    const bare = await makePackage(
      "bare",
      { name: "bare", version: "1.0.0", license: "MIT" },
      { "README.md": "# bare\n\nno licence here\n" },
    );
    await assert.rejects(
      thirdPartyNotices([bare]),
      /bare@1\.0\.0 has no licence/,
    );
    const empty = await makePackage(
      "empty",
      { name: "empty", version: "1.0.0" },
      {},
    );
    await assert.rejects(
      thirdPartyNotices([empty]),
      /empty@1\.0\.0 has no licence/,
    );
  });

  test("names a package with no declared licence UNKNOWN", async () => {
    const undeclared = await makePackage(
      "undeclared",
      { name: "undeclared", version: "1.0.0" },
      { LICENSE: "some terms" },
    );
    assert.match(
      await thirdPartyNotices([undeclared]),
      /^undeclared@1\.0\.0 \(UNKNOWN\)$/m,
    );
  });
});
