import type { Finding } from "./files.ts";

export type EvalsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export function refuse(reason: string): EvalsOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
}

export function findingLines(findings: readonly Finding[]): string {
  return findings.map((f) => `${f.path}: ${f.message}`).join("\n");
}

export function refuseFor(findings: readonly Finding[]): EvalsOutput {
  return refuse(findingLines(findings));
}
