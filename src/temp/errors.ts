export function isMissing(error: unknown): boolean {
  return hasCode(error, "ENOENT");
}

export function isDenied(error: unknown): boolean {
  return hasCode(error, "EACCES");
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
