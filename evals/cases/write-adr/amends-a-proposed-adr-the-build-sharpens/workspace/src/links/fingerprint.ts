import { createHash } from "node:crypto";

export function fingerprint(requirement: string): string {
  return createHash("sha256").update(requirement).digest("hex");
}

export function isSuspect(stored: string, parent: string): boolean {
  return stored !== fingerprint(parent);
}
