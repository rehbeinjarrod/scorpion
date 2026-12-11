export type EvalsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export function refuse(reason: string): EvalsOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
}
