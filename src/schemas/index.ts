import * as z from "zod";
import { adr } from "./adr.ts";
import { businessRule } from "./business-rule.ts";
import { doc } from "./doc.ts";
import { evalLedger } from "./eval-ledger.ts";
import { feature } from "./feature.ts";
import { storyLedger } from "./ledger.ts";
import { requirement } from "./requirement.ts";
import { landedSpec } from "./spec.ts";
import { wikiPage } from "./wiki-page.ts";
import { wikiSource } from "./wiki-source.ts";

export const schemas = {
  adr,
  "business-rule": businessRule,
  doc,
  "eval-ledger": evalLedger,
  feature,
  ledger: storyLedger,
  requirement,
  spec: landedSpec,
  "wiki-page": wikiPage,
  "wiki-source": wikiSource,
} as const;

export function generateJsonSchemas(): Map<string, string> {
  const files = new Map<string, string>();
  for (const [name, schema] of Object.entries(schemas)) {
    const json = z.toJSONSchema(schema, { target: "draft-2020-12" });
    files.set(`${name}.schema.json`, `${JSON.stringify(json, null, 2)}\n`);
  }
  return files;
}
