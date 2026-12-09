export function section(text: string, heading: string): string {
  const level = heading.indexOf(" ");
  const lines = text.split("\n");
  const start = lines.indexOf(heading);
  if (start === -1) return "";
  let fence = "";
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const marker = /^(`{3,})/.exec(line)?.[1];
    if (marker && (!fence || marker === fence)) {
      fence = fence ? "" : marker;
    } else if (!fence && new RegExp(`^#{1,${level}} `).test(line)) {
      break;
    }
    body.push(line);
  }
  return body.join("\n");
}

export function bullet(text: string, heading: string, label: string): string {
  return (
    section(text, heading)
      .split(/\n(?=- \*\*)/)
      .find((item) => item.startsWith(`- **${label}**`)) ?? ""
  );
}
