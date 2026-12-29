export type Requirement = { id: string; title: string; status: string };

const separator = ";";

function cell(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(requirements: readonly Requirement[]): string {
  return requirements
    .map(({ id, title, status }) =>
      [id, title, status].map(cell).join(separator),
    )
    .join("\n");
}
