import { getTodayInTimezone } from './calculations.ts';
import { detectExpenseCategory, detectPaymentMethod } from './expense-calculations.ts';
import type { ExpenseItem, ExpensePaymentMethod } from './types.ts';

export interface ParsedImportRow {
  id: string;
  title: string;
  merchantName: string | null;
  amountPaise: number;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string; // YYYY-MM-DD
  notes: string;
  sourceKind: 'sms' | 'csv';
  isPossibleDuplicate: boolean;
  rawLine: string;
}

const MONTHS_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  sept: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function cleanTitleCase(input: string): string {
  return input
    .replace(/[_*#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Parses common Indian date formats:
 * - YYYY-MM-DD
 * - DD-MM-YYYY / DD/MM/YYYY / DD-MM-YY / DD/MM/YY
 * - DD Mon YYYY / DD-Mon-YY / DD Mon
 */
export function parseFlexibleIndianDate(raw: string, fallbackDate: string): string {
  const isoMatch = raw.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  const dmyMatch = raw.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const yRaw = dmyMatch[3];
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  const textMonthMatch = raw.match(/\b(\d{1,2})[-\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*(?:[-\s,]+(\d{2,4}))?\b/i);
  if (textMonthMatch) {
    const d = textMonthMatch[1].padStart(2, '0');
    const mon = MONTHS_MAP[textMonthMatch[2].toLowerCase()];
    const yRaw = textMonthMatch[3];
    const y = yRaw ? (yRaw.length === 2 ? `20${yRaw}` : yRaw) : fallbackDate.slice(0, 4);
    if (mon && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mon}-${d}`;
    }
  }

  return fallbackDate;
}

function isLikelyDuplicate(
  candidate: { amountPaise: number; expenseDate: string; title: string },
  existingExpenses: ExpenseItem[],
): boolean {
  const titleLower = candidate.title.toLowerCase();
  return existingExpenses.some((ex) => {
    if (ex.amountPaise !== candidate.amountPaise || ex.expenseDate !== candidate.expenseDate) {
      return false;
    }
    const exTitle = ex.title.toLowerCase();
    const exMerchant = (ex.merchantName || '').toLowerCase();
    return (
      exTitle.includes(titleLower.slice(0, 6)) ||
      titleLower.includes(exTitle.slice(0, 6)) ||
      (exMerchant && titleLower.includes(exMerchant.slice(0, 5)))
    );
  });
}

function extractSmsMerchant(segment: string): string {
  // Match common Indian bank SMS merchant markers: "To SWIGGY", "at DMART", "towards Zomato", "Info: UPI/..."
  const patterns: RegExp[] = [
    /\b(?:to|at|towards)\s+([A-Za-z0-9][A-Za-z0-9\s.&'_-]{1,42}?)(?:\s+(?:on|via|using|from|ref|upi|avl|not|if|for)\b|[.;,\n]|$)/i,
    /\b(?:VPA|UPI)\s*[:/-]?\s*([A-Za-z0-9._-]+)@[A-Za-z0-9.-]+/i,
    /\bInfo[:\s]+(?:UPI|POS|BIL|NEFT|IMPS)[/: -]*([A-Za-z0-9\s.&'_-]{2,40})/i,
  ];
  for (const re of patterns) {
    const m = segment.match(re);
    if (m && m[1]) {
      const cleaned = cleanTitleCase(
        m[1]
          .replace(/\b(vpa|upi|pvt|ltd|limited|india)\b/gi, ' ')
          .replace(/\s+/g, ' '),
      );
      if (cleaned.length >= 2 && !/^(a\/c|acct|account|card|bank)$/i.test(cleaned)) {
        return cleaned;
      }
    }
  }
  return '';
}

/**
 * Splits multi-message SMS dumps into candidate transaction blocks and extracts debits.
 */
export function parseUpiSmsMessages(
  rawText: string,
  existingExpenses: ExpenseItem[] = [],
  timezone = 'Asia/Kolkata',
): { rows: ParsedImportRow[]; skippedCredits: number } {
  const fallbackDate = getTodayInTimezone(timezone);
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { rows: [], skippedCredits: 0 };

  // Split by blank lines OR new lines that begin with typical bank/amount prefixes
  const rawLines = normalized
    .split(/\n{2,}|\n(?=(?:Dear|Sent|Paid|Debited|INR|Rs\.?|₹|Your\s+(?:a\/c|acct|account|HDFC|SBI|ICICI|Axis|Kotak|Card)|Alert|Txn|UPI))/i)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 6);

  const rows: ParsedImportRow[] = [];
  let skippedCredits = 0;

  rawLines.forEach((line, idx) => {
    const lower = line.toLowerCase();

    // Skip explicit incoming credits unless clearly marked as a spend/payment
    const looksLikeCredit =
      /\b(credited|received|deposited|refunded|cashback credited)\b/i.test(lower) &&
      !/\b(debited|spent|sent|paid|withdrawn|purchase)\b/i.test(lower);
    if (looksLikeCredit) {
      skippedCredits += 1;
      return;
    }

    // Must match currency or debit context
    const amtMatch =
      line.match(/(?:Rs\.?|INR|₹)\s*([0-9]{1,7}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i) ||
      line.match(/\b(?:debited\s+(?:by|for|with)|spent|paid|sent)\s+(?:Rs\.?|INR|₹)?\s*([0-9]{1,7}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i);

    if (!amtMatch || !amtMatch[1]) return;

    const rupees = Number(amtMatch[1].replace(/,/g, ''));
    if (!Number.isFinite(rupees) || rupees < 1 || rupees > 10_000_000) return;

    const amountPaise = Math.round(rupees * 100);
    const expenseDate = parseFlexibleIndianDate(line, fallbackDate);
    const paymentMethod = detectPaymentMethod(line);
    const merchant = extractSmsMerchant(line);
    const category = detectExpenseCategory(`${merchant} ${line}`) ?? 'Other';
    const title = merchant || (category !== 'Other' ? `${category} Payment` : 'UPI Payment');

    const isDup = isLikelyDuplicate({ amountPaise, expenseDate, title }, existingExpenses);

    rows.push({
      id: `sms-${idx}-${amountPaise}`,
      title,
      merchantName: merchant || null,
      amountPaise,
      category,
      paymentMethod,
      expenseDate,
      notes: `Imported from SMS: ${line.slice(0, 140)}`,
      sourceKind: 'sms',
      isPossibleDuplicate: isDup,
      rawLine: line,
    });
  });

  return { rows, skippedCredits };
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseRupeeCell(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹,\s]|rs\.?|inr/gi, '').replace(/[()]/g, '');
  if (!cleaned || cleaned === '-') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function cleanBankNarration(raw: string): string {
  // Turn "UPI/429381234/ZOMATO/zomato@okaxis" or "POS 4111XXXX SWIGGY BANGALORE" into clean title
  const upiParts = raw.split(/[/-]/).map((p) => p.trim()).filter(Boolean);
  const meaningful = upiParts.filter(
    (p) =>
      p.length >= 2 &&
      !/^\d{5,}$/.test(p) &&
      !/^(upi|pos|imps|neft|rtgs|bil|atm|dr|cr|in|pay|okaxis|okhdfcbank|ybl|ibl|paytm)$/i.test(p) &&
      !p.includes('@'),
  );
  if (meaningful.length > 0) {
    return cleanTitleCase(meaningful.slice(0, 3).join(' '));
  }
  return cleanTitleCase(raw) || 'Bank Transaction';
}

/**
 * Parses bank / UPI CSV statements (HDFC, SBI, ICICI, Axis, Kotak, or YaadRakho CSVs).
 */
export function parseBankCsvStatement(
  rawCsv: string,
  existingExpenses: ExpenseItem[] = [],
  timezone = 'Asia/Kolkata',
): { rows: ParsedImportRow[]; skippedCredits: number } {
  const fallbackDate = getTodayInTimezone(timezone);
  const lines = rawCsv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return { rows: [], skippedCredits: 0 };

  // Find header row (banks often place 1-5 account info rows before header)
  let headerIdx = -1;
  let delimiter = ',';
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const line = lines[i];
    if (line.includes('\t') && !line.includes(',')) delimiter = '\t';
    const lower = line.toLowerCase();
    if (
      (lower.includes('date') && (lower.includes('narration') || lower.includes('description') || lower.includes('particular') || lower.includes('title') || lower.includes('remark'))) ||
      (lower.includes('debit') && lower.includes('credit'))
    ) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx === -1) headerIdx = 0;

  const headers = parseCsvLine(lines[headerIdx], delimiter).map((h) => h.toLowerCase());
  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const dateCol = findCol(['txn date', 'transaction date', 'value date', 'date']);
  const descCol = findCol(['narration', 'description', 'particulars', 'remarks', 'title', 'merchant', 'details']);
  const debitCol = findCol(['withdrawal', 'debit', 'dr amt', 'debit amount']);
  const creditCol = findCol(['deposit', 'credit', 'cr amt', 'credit amount']);
  const amountCol = findCol(['amount (inr)', 'amount', 'txn amount']);
  const typeCol = findCol(['dr/cr', 'cr/dr', 'type']);
  const catCol = findCol(['category']);

  const rows: ParsedImportRow[] = [];
  let skippedCredits = 0;

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;

    const dateStr = dateCol >= 0 ? cols[dateCol] : cols[0];
    const descStr = descCol >= 0 ? cols[descCol] : cols[1] || 'Transaction';
    if (!descStr || /^(opening|closing)\s+balance$/i.test(descStr)) continue;

    let rupees = 0;
    if (debitCol >= 0) {
      const debitVal = parseRupeeCell(cols[debitCol]);
      const creditVal = creditCol >= 0 ? parseRupeeCell(cols[creditCol]) : 0;
      if (debitVal > 0) {
        rupees = debitVal;
      } else if (creditVal > 0) {
        skippedCredits += 1;
        continue;
      }
    } else if (amountCol >= 0) {
      const rawAmt = cols[amountCol] || '';
      const val = parseRupeeCell(rawAmt);
      const typeFlag = (typeCol >= 0 ? cols[typeCol] : '').toLowerCase();
      const isCredit =
        typeFlag === 'cr' ||
        typeFlag === 'credit' ||
        /\bcr\b/i.test(rawAmt) ||
        rawAmt.trim().startsWith('+');
      if (isCredit) {
        skippedCredits += 1;
        continue;
      }
      rupees = Math.abs(val);
    }

    if (!Number.isFinite(rupees) || rupees < 1 || rupees > 10_000_000) continue;

    const amountPaise = Math.round(rupees * 100);
    const expenseDate = parseFlexibleIndianDate(dateStr || '', fallbackDate);
    const title = cleanBankNarration(descStr);
    const rawCat = catCol >= 0 ? cols[catCol]?.trim() : '';
    const category =
      rawCat && rawCat !== 'Other'
        ? rawCat
        : detectExpenseCategory(`${title} ${descStr}`) ?? 'Other';
    const paymentMethod = detectPaymentMethod(descStr);
    const isDup = isLikelyDuplicate({ amountPaise, expenseDate, title }, existingExpenses);

    rows.push({
      id: `csv-${i}-${amountPaise}`,
      title,
      merchantName: title,
      amountPaise,
      category,
      paymentMethod,
      expenseDate,
      notes: `Imported from CSV: ${descStr.slice(0, 120)}`,
      sourceKind: 'csv',
      isPossibleDuplicate: isDup,
      rawLine: lines[i],
    });
  }

  return { rows, skippedCredits };
}
