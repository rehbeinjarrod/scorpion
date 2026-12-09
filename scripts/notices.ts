import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const licenceFile = /^licen[cs]e(\.(md|txt))?$/i;
const readmeFile = /^readme(\.(md|markdown|txt))?$/i;

type Notice = { heading: string; text: string };

const mitPermission = `The README links to the MIT licence instead of including it. Its terms, as published by SPDX, follow.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

export async function thirdPartyNotices(
  packageDirs: string[],
): Promise<string> {
  const notices: Notice[] = [];
  for (const dir of packageDirs) notices.push(await noticeOf(dir));
  notices.sort((a, b) => a.heading.localeCompare(b.heading));
  const sections = notices.map(
    ({ heading, text }) =>
      `${heading}\n${"=".repeat(heading.length)}\n\n${text.trim()}\n`,
  );
  return `The plugin's bundles include the following third-party packages, each under the licence that follows its name.\n\n${sections.join("\n")}`;
}

async function noticeOf(dir: string): Promise<Notice> {
  const manifest = JSON.parse(
    await readFile(join(dir, "package.json"), "utf8"),
  );
  const id = `${manifest.name}@${manifest.version}`;
  const declared: unknown = manifest.license ?? manifest.licenses?.[0]?.type;
  const heading = `${id} (${typeof declared === "string" ? declared : "UNKNOWN"})`;
  const names = await readdir(dir);
  const licence = names.find((name) => licenceFile.test(name));
  if (licence !== undefined)
    return { heading, text: await readFile(join(dir, licence), "utf8") };
  for (const readme of names.filter((name) => readmeFile.test(name))) {
    const section = licenceSection(await readFile(join(dir, readme), "utf8"));
    if (section === undefined) continue;
    const text =
      declared === "MIT" ? `${section.trim()}\n\n${mitPermission}` : section;
    return { heading, text };
  }
  throw new Error(
    `${id} has no licence file and no License section in its README`,
  );
}

function licenceSection(readme: string): string | undefined {
  const lines = readme.split("\n");
  const headingSpanAt = (i: number): number => {
    const line = lines[i] ?? "";
    if (/^#{1,6}\s/.test(line)) return 1;
    return line.trim() !== "" && /^(=+|-+)\s*$/.test(lines[i + 1] ?? "")
      ? 2
      : 0;
  };
  const start = lines.findIndex(
    (line, i) =>
      headingSpanAt(i) > 0 &&
      /^licen[cs]e$/i.test(line.replace(/^#+/, "").trim()),
  );
  if (start === -1) return undefined;
  const bodyStart = start + headingSpanAt(start);
  let end = bodyStart;
  while (end < lines.length && headingSpanAt(end) === 0) end++;
  return lines.slice(bodyStart, end).join("\n");
}
