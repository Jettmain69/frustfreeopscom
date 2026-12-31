import Papa from 'papaparse';
import { unzipSync, strFromU8 } from 'fflate';
import { metrics, type Fields } from './model';
export function csv(rows: unknown[][]) {
  return Papa.unparse(
    rows.map((r) => r.map((v) => (typeof v === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(v) ? "'" + v : v))),
  );
}
function sheet(bytes: Uint8Array) {
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(f.name)) return false;
      if ((total += f.originalSize) > 8000000) throw Error('Oversized workbook');
      return true;
    },
  });
  function xml(path: string) {
    const body = strFromU8(files['xl/' + path + '.xml']);
    if (/<!DOCTYPE/i.test(body)) throw Error('Invalid XML');
    return new DOMParser().parseFromString(body, 'application/xml');
  }
  const strings = files['xl/sharedStrings.xml']
    ? Array.from(xml('sharedStrings').querySelectorAll('si'), (n) => n.textContent)
    : [];
  return Array.from(xml('worksheets/sheet1').querySelectorAll('row'), (row) => {
    const out: string[] = [];
    row.querySelectorAll('c').forEach((cell) => {
      const col = cell.getAttribute('r')?.match(/^[A-Z]{1,2}/)?.[0];
      if (!col || cell.querySelector('f')) throw Error('Use values only');
      const i = Array.from(col).reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0);
      const value = cell.textContent;
      out[i - 1] = cell.getAttribute('t') === 's' ? strings[Number(value)] : value;
    });
    return out;
  });
}
export function validate(bytes: Uint8Array, ext: string) {
  if (!bytes.length || bytes.length > 5000000) throw Error('Choose a file up to 5 MB');
  if (ext === 'csv' && !new TextDecoder('utf-8', { fatal: true }).decode(bytes).includes('\0')) return;
  if (ext === 'pdf' && strFromU8(bytes.slice(0, 5)) === '%PDF-') return;
  if (ext === 'xlsx' && bytes.slice(0, 4).join() === '80,75,3,4') return;
  throw Error('File type mismatch');
}
export async function parse(bytes: Uint8Array, ext: string) {
  validate(bytes, ext);
  let rows: string[][];
  if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const doc = await pdf.getDocument({ data: bytes.slice(), isEvalSupported: false, stopAtErrors: true })
      .promise;
    try {
      rows = [];
      if (doc.numPages > 30) throw Error('Too many pages');
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await (await doc.getPage(i)).getTextContent();
        let line = '';
        for (const t of page.items)
          if ('str' in t) {
            line += t.str + ' ';
            if (t.hasEOL) {
              rows.push(line.trim().split(/\s*:\s*/));
              line = '';
            }
          }
        if (line) rows.push(line.trim().split(/\s*:\s*/));
      }
    } finally {
      await doc.destroy();
    }
  } else if (ext === 'xlsx') rows = sheet(bytes);
  else {
    const result = Papa.parse<string[]>(strFromU8(bytes), { skipEmptyLines: 'greedy' });
    if (result.errors.length) throw Error('Malformed CSV');
    rows = result.data;
  }
  return extract(rows);
}
export function extract(rows: string[][]) {
  const fields = ['Month', 'Platform', 'Campaign', 'Content', 'Type', 'Notes', ...metrics];
  const key = (s: string) => fields.find((k) => k.toLowerCase() === s?.trim().toLowerCase());
  const pairs = rows[0]?.length === 2 && rows.every((r) => r.length === 2 && key(r[0]));
  const values = pairs ? rows : rows.length === 2 ? rows[0].map((h, i) => [h, rows[1][i]]) : [];
  const out: Fields = {};
  for (const [h, v] of values) {
    const k = key(h);
    if (!k || !v?.trim()) continue;
    if (
      out[k] ||
      (metrics.includes(k) && !/^\d{1,12}$/.test(v.trim())) ||
      (k === 'Month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.trim()))
    )
      throw Error('Check counts and month');
    out[k] = v.trim();
  }
  if (!metrics.some((k) => out[k])) throw Error('No single content record');
  return out;
}
