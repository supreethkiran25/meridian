import type { Transaction, TransactionType } from '../types/finance.ts';
import { sha256Hex, sanitizeText } from './security.ts';

export interface ParsedCsvData {
  headers: string[];
  rows: string[][];
}

export interface CsvColumnMapping {
  dateCol: number;
  titleCol: number;
  amountCol: number;
  debitCol: number; // optional separate debit column (-1 if single amount column)
  creditCol: number; // optional separate credit column (-1 if single amount column)
  typeCol: number; // optional explicit type column (-1 if inferred from sign)
}

export interface ImportPreviewRow {
  rowIndex: number;
  date: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  externalHash: string;
  isDuplicate: boolean;
}

export function parseCsvText(text: string): ParsedCsvData {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) lines.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) lines.push(row);
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  return { headers: lines[0], rows: lines.slice(1) };
}

export function inferColumnMapping(headers: string[]): CsvColumnMapping {
  const lower = headers.map((h) => h.toLowerCase());
  const findIdx = (patterns: string[]) =>
    lower.findIndex((h) => patterns.some((p) => h.includes(p)));

  const dateCol = Math.max(0, findIdx(['date', 'txn', 'posted']));
  const titleCol = Math.max(0, findIdx(['narration', 'description', 'particular', 'title', 'memo', 'merchant']));
  const debitCol = findIdx(['debit', 'withdrawal', 'dr']);
  const creditCol = findIdx(['credit', 'deposit', 'cr']);
  const amountCol = debitCol === -1 ? Math.max(0, findIdx(['amount', 'value', 'inr', 'usd'])) : -1;
  const typeCol = findIdx(['type', 'dr/cr']);

  return { dateCol, titleCol, amountCol, debitCol, creditCol, typeCol };
}

export function normalizeDateString(raw: string): string | null {
  const clean = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // DD/MM/YYYY or DD-MM-YYYY (common in Indian bank CSVs like HDFC/ICICI/SBI)
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function autoCategorizeDescription(title: string, type: TransactionType): string {
  if (type === 'income') {
    const t = title.toLowerCase();
    if (t.includes('dividend')) return 'Dividends';
    if (t.includes('interest')) return 'Interest';
    if (t.includes('salary') || t.includes('payroll')) return 'Salary';
    return 'Consulting';
  }

  const t = title.toLowerCase();
  if (/rent|maintenance|housing|society/.test(t)) return 'Housing & Rent';
  if (/bigbasket|blinkit|zepto|dmart|grocery|supermarket|nature/.test(t)) return 'Groceries & Blinkit';
  if (/swiggy|zomato|coffee|cafe|restaurant|dinner|bistro|lunch/.test(t)) return 'Dining & Swiggy';
  if (/uber|ola|metro|petrol|diesel|fuel|fastag|irctc/.test(t)) return 'Fuel & Metro';
  if (/jio|airtel|bescom|electric|broadband|gas|water|utility/.test(t)) return 'Utilities & JioFiber';
  if (/netflix|spotify|icloud|youtube|hotstar|prime|apple|figma/.test(t)) return 'Subscriptions';
  if (/cult|apollo|pharmacy|hospital|clinic|insurance|health/.test(t)) return 'Health & Cult.fit';
  return 'Other';
}

function parseNumericAmount(raw: string): number {
  const cleaned = raw.replace(/[₹$€£,\s]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

export async function buildImportPreview(
  rows: string[][],
  mapping: CsvColumnMapping,
  existingTransactions: Transaction[]
): Promise<ImportPreviewRow[]> {
  const existingHashes = new Set(
    existingTransactions.map((t) => t.externalHash).filter((h): h is string => Boolean(h))
  );

  const preview: ImportPreviewRow[] = [];

  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    const date = normalizeDateString(cols[mapping.dateCol] ?? '');
    const title = sanitizeText(cols[mapping.titleCol] ?? '', 120);
    if (!date || !title) continue;

    let amount = 0;
    let type: TransactionType = 'expense';

    if (mapping.debitCol >= 0 || mapping.creditCol >= 0) {
      const dr = mapping.debitCol >= 0 ? Math.abs(parseNumericAmount(cols[mapping.debitCol] ?? '')) : 0;
      const cr = mapping.creditCol >= 0 ? Math.abs(parseNumericAmount(cols[mapping.creditCol] ?? '')) : 0;
      if (cr > 0 && dr === 0) {
        amount = cr;
        type = 'income';
      } else if (dr > 0) {
        amount = dr;
        type = 'expense';
      }
    } else if (mapping.amountCol >= 0) {
      const signed = parseNumericAmount(cols[mapping.amountCol] ?? '');
      amount = Math.abs(signed);
      if (mapping.typeCol >= 0) {
        const rawType = (cols[mapping.typeCol] ?? '').toLowerCase();
        type = rawType.includes('cr') || rawType.includes('inc') ? 'income' : 'expense';
      } else {
        type = signed > 0 ? 'income' : 'expense';
      }
    }

    if (amount <= 0) continue;

    const hash = await sha256Hex(`${date}|${title.toLowerCase()}|${amount.toFixed(2)}|${type}`);
    const isDuplicate =
      existingHashes.has(hash) ||
      existingTransactions.some(
        (t) => t.date === date && Math.abs(t.amount - amount) < 0.01 && t.title.toLowerCase() === title.toLowerCase()
      );

    preview.push({
      rowIndex: i + 1,
      date,
      title,
      amount: Number(amount.toFixed(2)),
      type,
      category: autoCategorizeDescription(title, type),
      externalHash: hash,
      isDuplicate,
    });
  }

  return preview;
}
