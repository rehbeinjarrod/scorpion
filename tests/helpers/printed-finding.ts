import type { Finding } from "../../src/wiki/findings.ts";

type KeyOfAnyMember<T> = T extends unknown ? keyof T : never;

export type PrintedFinding = Finding & {
  [K in KeyOfAnyMember<Finding>]?: unknown;
};
