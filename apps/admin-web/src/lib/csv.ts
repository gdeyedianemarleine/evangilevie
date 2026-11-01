// ====================================================================
// ÉVANGILE CONNECT — EXPORT CSV
// Échappement RFC 4180 + neutralisation des injections de formules
// (=, +, -, @, tabulation) pour Excel / LibreOffice.
// ====================================================================

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

function escapeCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let s = Array.isArray(raw) ? raw.join(' | ') : String(raw);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\n\r,]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[], separator = ';'): string {
  const head = columns.map((c) => escapeCell(c.header)).join(separator);
  const body = rows.map((r) => columns.map((c) => escapeCell(c.value(r))).join(separator));
  return [head, ...body].join('\r\n');
}

export function downloadCsv(filename: string, csv: string): void {
  // BOM UTF-8 pour un affichage correct des accents dans Excel.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsv(`${filename}-${stamp}.csv`, toCsv(rows, columns));
}
