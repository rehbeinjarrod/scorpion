import * as z from "zod";
import { adr } from "./adr.ts";
import { doc } from "./doc.ts";
import { feature } from "./feature.ts";
import { storyLedger } from "./ledger.ts";
import { landedSpec } from "./spec.ts";
import { wikiPage } from "./wiki-page.ts";
import { wikiSource } from "./wiki-source.ts";

/**
 * Every schema the repo publishes, keyed by the name of its generated file in
 * `schemas/`. The Zod definitions are the source; the JSON files are output.
 */
export const schemas = {
  adr,
  doc,
  feature,
  ledger: storyLedger,
  spec: landedSpec,
  "wiki-page": wikiPage,
  "wiki-source": wikiSource,
} as const;

/** Renders each schema as JSON Schema 2020-12, keyed by file name. */
export function generateJsonSchemas(): Map<string, string> {
  const files = new Map<string, string>();
  for (const [name, schema] of Object.entries(schemas)) {
    const json = z.toJSONSchema(schema, { target: "draft-2020-12" });
    files.set(`${name}.schema.json`, `${JSON.stringify(json, null, 2)}\n`);
  }
  return files;
}
