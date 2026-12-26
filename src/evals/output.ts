import type { Finding } from "./files.ts";

export type EvalsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export function refuse(reason: string): EvalsOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
}

export function refuseFor(findings: readonly Finding[]): EvalsOutput {
  return refuse(findings.map((f) => `${f.path}: ${f.message}`).join("\n"));
}
