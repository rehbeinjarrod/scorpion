// Renders an Obsidian Web Clipper template the way the extension does, so a
// test can check what a clip made with it would look like. The template
// language is Knap, the engine Web Clipper itself uses; the rest follows Web
// Clipper's source (https://github.com/obsidianmd/obsidian-clipper):
// `validateImportedTemplate` in src/utils/import-export.ts, the variables in
// src/utils/shared.ts and `generateFrontmatter` in the same file.
import { createEngine, standardFilters } from "knap";

/** A property in a Web Clipper template. */
export type ClipperProperty = { name: string; value: string; type?: string };

/** A Web Clipper template, as its JSON export holds it. */
export type ClipperTemplate = {
  name: string;
  behavior: string;
  noteNameFormat: string;
  path: string;
  noteContentFormat: string;
  properties: ClipperProperty[];
};

/** What Web Clipper reads from the page being clipped. */
export type ClippedPage = {
  url: string;
  title: string;
  content: string;
  author?: string;
  published?: string;
  /** When the clip is made, as Web Clipper's `{{date}}` gives it. */
  now: string;
};

const propertyTypes = [
  "text",
  "multitext",
  "number",
  "checkbox",
  "date",
  "datetime",
];

/** Why Web Clipper's import would refuse the template, or none when it accepts it. */
export function importProblems(template: unknown): string[] {
  if (typeof template !== "object" || template === null) {
    return ["not a JSON object"];
  }
  const fields = template as Record<string, unknown>;
  const problems: string[] = [];
  const daily =
    fields.behavior === "append-daily" || fields.behavior === "prepend-daily";
  const required = ["name", "behavior", "properties", "noteContentFormat"];
  if (!daily) required.push("noteNameFormat", "path");
  for (const field of required) {
    if (!Object.hasOwn(fields, field)) problems.push(`lacks ${field}`);
  }
  const properties = fields.properties;
  if (
    !Array.isArray(properties) ||
    !properties.every(
      (property) =>
        typeof property === "object" &&
        property !== null &&
        Object.hasOwn(property, "name") &&
        Object.hasOwn(property, "value") &&
        (!Object.hasOwn(property, "type") ||
          propertyTypes.includes(property.type)),
    )
  ) {
    problems.push("properties need a name, a value and a known type");
  }
  if (fields.context !== undefined && typeof fields.context !== "string") {
    problems.push("context must be a string");
  }
  return problems;
}

/**
 * The vault path and Markdown a clip of `page` made with `template` gets.
 * Web Clipper keeps one type per property name, shared by every template, so
 * a type set elsewhere can win over the template's: `sharedTypes` gives those.
 */
export async function clip(
  template: ClipperTemplate,
  page: ClippedPage,
  sharedTypes: Record<string, string> = {},
): Promise<{ path: string; text: string }> {
  const engine = createEngine({ filters: standardFilters });
  const variables = {
    author: (page.author ?? "").trim(),
    content: page.content.trim(),
    date: page.now,
    time: page.now,
    published: (page.published ?? "").split(",")[0]?.trim() ?? "",
    title: page.title.trim(),
    url: page.url.trim(),
  };
  const render = (format: string) =>
    engine.renderOrThrow(format, { variables });
  const name = await render(template.noteNameFormat);
  const properties: ClipperProperty[] = [];
  for (const property of template.properties) {
    properties.push({
      ...property,
      type: sharedTypes[property.name] ?? property.type ?? "text",
      value: await render(property.value),
    });
  }
  return {
    path: `${template.path}/${name}.md`,
    text: `${frontMatter(properties)}${await render(template.noteContentFormat)}`,
  };
}

/** Web Clipper's `generateFrontmatter`, for the property types it can give. */
function frontMatter(properties: ClipperProperty[]): string {
  let yaml = "---\n";
  for (const { name, value, type = "text" } of properties) {
    yaml += `${name}:`;
    if (type === "multitext") {
      const items = value
        .split(/,(?![^[]*\]\])/)
        .map((item) => item.trim())
        .filter((item) => item !== "");
      yaml += "\n";
      for (const item of items) yaml += `  - "${quoted(item)}"\n`;
    } else if (type === "date" || type === "datetime") {
      yaml += value.trim() !== "" ? ` ${value}\n` : "\n";
    } else if (type === "text") {
      yaml += value.trim() !== "" ? ` "${quoted(value)}"\n` : "\n";
    } else {
      throw new Error(`The helper doesn't render ${type} properties`);
    }
  }
  return `${yaml}---\n`;
}

function quoted(value: string): string {
  return value.replace(/"/g, '\\"');
}
