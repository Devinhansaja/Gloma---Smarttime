/**
 * RFC 4180 CSV parser: quoted fields, escaped quotes (""), commas and line breaks inside quotes,
 * CRLF or LF line endings, a UTF-8 byte-order mark. Blank lines are skipped.
 */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, i = 0;
  const endField = () => { row.push(field); field = ""; };
  const endRow = () => { endField(); if (row.length > 1 || row[0] !== "") rows.push(row); row = []; };
  while (i < src.length) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"' && field === "") { quoted = true; i++; continue; }
    if (ch === ",") { endField(); i++; continue; }
    if (ch === "\r") { i++; continue; }
    if (ch === "\n") { endRow(); i++; continue; }
    field += ch; i++;
  }
  if (quoted) throw new Error("A quoted field is not closed.");
  if (field !== "" || row.length) endRow();
  return rows;
}

/** Rows as objects keyed by the (trimmed, lower-cased) header row. */
export function csvRecords(text: string): { header: string[]; records: Record<string, string>[] } {
  const [head, ...rest] = parseCsv(text);
  if (!head) return { header: [], records: [] };
  const header = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return { header, records: rest.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()]))) };
}

/**
 * Writes CSV (RFC 4180, CRLF, UTF-8 with a byte-order mark so Excel reads Sinhala and Tamil). A cell that starts with
 * = + - @ or a tab / carriage return gets a leading apostrophe, so a spreadsheet never runs it as a formula.
 */
export function toCsv(rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
