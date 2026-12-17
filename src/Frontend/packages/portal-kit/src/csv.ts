export function parseCSV(input: string): string[][] {
  // Excel in some regions saves CSV with semicolons: use them when the header row has no comma.
  const header = input.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  const delimiter = !header.includes(",") && header.includes(";") ? ";" : ",";
  const text = input;
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  if (quoted) throw new Error("The CSV has an unclosed quoted value.");
  return rows.map((r, i) =>
    i === 0 ? r.map((x) => x.trim().replace(/^\uFEFF/, "")) : r,
  );
}
export function downloadCSV(
  name: string,
  rows: Record<string, string>[],
  headers: string[],
) {
  const text = [headers, ...rows.map((r) => headers.map((h) => r[h] || ""))]
    .map((r) => r.map((x) => '"' + x.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
