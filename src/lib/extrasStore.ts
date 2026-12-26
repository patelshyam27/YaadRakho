import { getMonthlyEquivalentPaise } from '../shared/calculations.ts';
import type { SubscriptionItem } from '../shared/types.ts';

export interface SavingsGoal {
  id: string;
  title: string;
  targetPaise: number;
  savedPaise: number;
  emoji: string;
  createdAt: string;
}

export interface IncomeEntry {
  id: string;
  label: string;
  amountPaise: number;
  date: string;
}

export interface GraveyardItem {
  id: string;
  name: string;
  category: string;
  amountPaise: number;
  billingCycle: 'monthly' | 'yearly';
  monthlyEquivalentPaise: number;
  currency: string;
  farewell: string;
  removedAt: string;
}

const KEYS = {
  savings: 'yaadrakho_savings_goals_v1',
  income: 'yaadrakho_income_log_v1',
  graveyard: 'yaadrakho_sub_graveyard_v1',
  usesPerMonth: 'yaadrakho_sub_uses_v1',
  privacyBlur: 'yaadrakho_privacy_blur_v1',
  lastExpense: 'yaadrakho_last_expense_v1',
};

const FAREWELL_LINES = [
  'Rest in peace, auto-debit. Wallet finally breathes.',
  'Alvida! Future you just got richer.',
  'Gone but not billed anymore. Respect!',
  'Ek aur recurring kharcha chala gaya!',
  'Freedom unlocked — zero renewal stress.',
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

/* ---- Savings Goals (Digital Piggy Bank & Money Tree) ---- */
export function loadSavingsGoals(): SavingsGoal[] {
  return safeRead<SavingsGoal[]>(KEYS.savings, []);
}

export function saveSavingsGoals(goals: SavingsGoal[]): void {
  safeWrite(KEYS.savings, goals);
}

/* ---- Quick Income Log (Money Rain) ---- */
export function loadIncomeEntries(): IncomeEntry[] {
  return safeRead<IncomeEntry[]>(KEYS.income, []);
}

export function saveIncomeEntries(entries: IncomeEntry[]): void {
  safeWrite(KEYS.income, entries.slice(0, 50));
}

/* ---- Subscription Graveyard ---- */
export function loadGraveyard(): GraveyardItem[] {
  return safeRead<GraveyardItem[]>(KEYS.graveyard, []);
}

export function addToGraveyard(sub: SubscriptionItem): GraveyardItem[] {
  const current = loadGraveyard();
  const farewell = FAREWELL_LINES[Math.floor(Math.random() * FAREWELL_LINES.length)];
  const entry: GraveyardItem = {
    id: `${sub.id}-${Date.now()}`,
    name: sub.subscriptionName,
    category: sub.category,
    amountPaise: sub.amountPaise,
    billingCycle: sub.billingCycle,
    monthlyEquivalentPaise: Math.round(getMonthlyEquivalentPaise(sub)),
    currency: sub.currency,
    farewell,
    removedAt: new Date().toISOString(),
  };
  const next = [entry, ...current].slice(0, 40);
  safeWrite(KEYS.graveyard, next);
  return next;
}

export function clearGraveyardItem(id: string): GraveyardItem[] {
  const next = loadGraveyard().filter((item) => item.id !== id);
  safeWrite(KEYS.graveyard, next);
  return next;
}

/* ---- Cost-Per-Use Slider Ratings ---- */
export function loadUsesMap(): Record<string, number> {
  return safeRead<Record<string, number>>(KEYS.usesPerMonth, {});
}

export function setUsesForSub(subId: number, uses: number): Record<string, number> {
  const map = loadUsesMap();
  map[String(subId)] = Math.max(0, Math.min(100, uses));
  safeWrite(KEYS.usesPerMonth, map);
  return map;
}

/* ---- Privacy Blur ---- */
export function loadPrivacyBlur(): boolean {
  try {
    return localStorage.getItem(KEYS.privacyBlur) === '1';
  } catch {
    return false;
  }
}

export function savePrivacyBlur(enabled: boolean): void {
  try {
    localStorage.setItem(KEYS.privacyBlur, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

/* ---- Duplicate Expense Guard ---- */
interface LastExpenseStamp {
  amountPaise: number;
  category: string;
  ts: number;
}

export function checkDuplicateExpense(amountPaise: number, category: string): boolean {
  const last = safeRead<LastExpenseStamp | null>(KEYS.lastExpense, null);
  const now = Date.now();
  safeWrite(KEYS.lastExpense, { amountPaise, category, ts: now });
  if (!last) return false;
  const withinTwoMin = now - last.ts < 2 * 60 * 1000;
  return withinTwoMin && last.amountPaise === amountPaise && last.category === category;
}
