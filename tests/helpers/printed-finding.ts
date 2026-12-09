import type { Finding } from "../../src/wiki/findings.ts";

type FieldOf<T> = T extends unknown ? keyof T : never;

/**
 * A finding as `wiki lint` prints it, for tests that read a field across
 * rules: its rule's own fields, with any other rule's field read as unknown.
 */
export type PrintedFinding = Finding & {
  [K in FieldOf<Finding>]?: unknown;
};
