import type { ExpenseItem } from '../shared/types.ts';

export type ExperienceMode = 'fun' | 'silent' | 'professional';

export interface ExperiencePrefs {
  mode: ExperienceMode;
  soundEnabled: boolean;
  volume: number; // 0..1, default 0.25
  coinAnimations: boolean;
  mascotEnabled: boolean;
  funnyMessages: boolean;
  confettiEnabled: boolean;
  achievementsEnabled: boolean;
  streaksEnabled: boolean;
  reducedMotion: boolean;
}

export const DEFAULT_EXPERIENCE_PREFS: ExperiencePrefs = {
  mode: 'fun',
  soundEnabled: true,
  volume: 0.25,
  coinAnimations: true,
  mascotEnabled: true,
  funnyMessages: true,
  confettiEnabled: true,
  achievementsEnabled: true,
  streaksEnabled: true,
  reducedMotion: false,
};

const PREFS_KEY = 'yaadrakho_exp_prefs_v1';
const UNLOCKED_KEY = 'yaadrakho_achievements_v1';
const NOSPEND_KEY = 'yaadrakho_nospend_days_v1';
const SHOPPER_USED_KEY = 'yaadrakho_afford_checked_v1';
const MILESTONE_KEY_PREFIX = 'yaadrakho_budget_ms_';

export function loadExperiencePrefs(): ExperiencePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_EXPERIENCE_PREFS;
    const parsed = JSON.parse(raw) as Partial<ExperiencePrefs>;
    return {
      ...DEFAULT_EXPERIENCE_PREFS,
      ...parsed,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_EXPERIENCE_PREFS.volume,
    };
  } catch {
    return DEFAULT_EXPERIENCE_PREFS;
  }
}

export function saveExperiencePrefs(prefs: ExperiencePrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function prefersSystemReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const SENSITIVE_KEYWORDS = [
  'hospital',
  'medicine',
  'medical',
  'doctor',
  'pharmacy',
  'clinic',
  'health',
  'ambulance',
  'surgery',
  'emergency',
  'insurance',
  'tuition',
  'fee',
  'rent',
  'electricity',
  'water bill',
];

export function isSensitiveExpense(category?: string, title?: string): boolean {
  const cat = (category || '').toLowerCase();
  if (cat === 'health' || cat === 'healthcare' || cat === 'medical' || cat === 'education') {
    return true;
  }
  const combined = `${cat} ${(title || '').toLowerCase()}`;
  return SENSITIVE_KEYWORDS.some((kw) => combined.includes(kw));
}

type FunnyBucket =
  | 'food'
  | 'shopping'
  | 'transport'
  | 'entertainment'
  | 'subscription'
  | 'delete'
  | 'renewed'
  | 'overspend'
  | 'budget50'
  | 'budget80'
  | 'budget90'
  | 'budget100'
  | 'safeBuy'
  | 'cautionBuy'
  | 'unsafeBuy'
  | 'expenseGeneral'
  | 'savings';

const FUNNY_LINES: Record<FunnyBucket, string[]> = {
  food: [
    'Pet full, wallet empty!',
    'Khana zaroori hai, budget bhi!',
    'Taste accha tha, bill bhi bada tha!',
    'Ek aur treat, ek aur expense!',
  ],
  shopping: [
    'Cart khali, wallet bhi!',
    'Discount mila, paisa phir bhi gaya!',
    'Dekhne gaye the, kharid ke aa gaye!',
    'Shopping therapy successful!',
  ],
  transport: [
    'Safar jaari hai, kharcha bhi!',
    'Petrol mehenga, budget tension mein!',
    'Destination reached, balance reduced!',
  ],
  entertainment: [
    'Mauj masti, budget ki chhutti!',
    'Entertainment ka bill aa gaya!',
    'Enjoyment unlocked!',
  ],
  subscription: [
    'Ek aur monthly commitment!',
    'Har mahine milte rahenge!',
    'Subscription added, wallet notified!',
    'Auto-renewal ka dhyan rakhna!',
  ],
  delete: [
    'Paisa wapas! Wallet khush!',
    'Galti sudhar li, balance bach gaya!',
    'Crisis averted — paisa safe!',
  ],
  renewed: [
    'Payment recorded, next cycle set!',
    'Renewal done! Next month phir milte hain.',
  ],
  overspend: [
    'Bhai, bas kar!',
    'Wallet ko bhi aaram chahiye!',
    'Budget ko thoda respect do!',
    'Kharcha express full speed!',
  ],
  budget50: [
    'Halfway there! Thoda nazar rakho.',
    '50% budget used — pace badhiya hai!',
  ],
  budget80: [
    'Thoda sambhal ke! 80% crossed.',
    'Wallet is squinting at your cart now.',
  ],
  budget90: [
    'Bas bhai bas! Only 10% buffer left.',
    'Red zone approaching — easy on spending!',
  ],
  budget100: [
    'Budget khatam! Full stop mode on.',
    'Zero buffer left — essential spends only!',
  ],
  safeBuy: [
    'Lele bhai, budget hai!',
    'Green signal! Wallet approved.',
  ],
  cautionBuy: [
    'Soch le ek baar!',
    'Possible hai, par margin tight hoga.',
  ],
  unsafeBuy: [
    'Budget allow nahi kar raha!',
    'Ruk ja bhai, reserved bills pehle!',
  ],
  savings: [
    'Future you is proud!',
    'Aaj bachaya, kal kaam aayega!',
    'Paisa bachana bhi ek talent hai!',
  ],
  expenseGeneral: [
    'Logged! Every rupee accounted for.',
    'Bye bye money — budget updated!',
    'Note kar liya! Balance recalculated.',
  ],
};

const lastLineByBucket = new Map<FunnyBucket, string>();

export function pickFunnyLine(bucket: FunnyBucket, category?: string, title?: string): string {
  if (
    bucket !== 'delete' &&
    bucket !== 'safeBuy' &&
    bucket !== 'cautionBuy' &&
    bucket !== 'unsafeBuy' &&
    bucket !== 'savings' &&
    bucket !== 'subscription' &&
    isSensitiveExpense(category, title)
  ) {
    return 'Expense recorded accurately. Your budget totals are updated.';
  }
  const pool = FUNNY_LINES[bucket] ?? FUNNY_LINES.expenseGeneral;
  if (pool.length === 1) return pool[0];
  const prev = lastLineByBucket.get(bucket);
  const candidates = pool.filter((l) => l !== prev);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  lastLineByBucket.set(bucket, chosen);
  return chosen;
}

export function categoryToBucket(category?: string): FunnyBucket {
  const c = (category || '').toLowerCase();
  if (c.includes('food') || c.includes('dining') || c.includes('grocer')) return 'food';
  if (c.includes('shop')) return 'shopping';
  if (c.includes('transport') || c.includes('travel') || c.includes('fuel')) return 'transport';
  if (c.includes('entertain') || c.includes('movie') || c.includes('game')) return 'entertainment';
  return 'expenseGeneral';
}

export function getMascotTips(percentUsed: number, safeToSpendRupees: number): string[] {
  if (percentUsed <= 0) {
    return [
      'Clean slate! Set a realistic monthly budget and track daily.',
      'No spends recorded yet — Paisa Buddy is chilling.',
    ];
  }
  if (percentUsed <= 25) {
    return [
      'Life is Good! Keep this pace and savings will smile.',
      `Safe buffer looks strong (₹${Math.max(0, Math.round(safeToSpendRupees)).toLocaleString('en-IN')}).`,
    ];
  }
  if (percentUsed <= 50) {
    return [
      'Sab control mein hai! Mid-month pace looks healthy.',
      'Small daily wins add up to big monthly savings.',
    ];
  }
  if (percentUsed <= 70) {
    return [
      'Thoda dhyan rakho — check your top category today.',
      'Use "Can I Afford It?" before any impulse buy.',
    ];
  }
  if (percentUsed <= 85) {
    return [
      'Ab thoda control! Try one no-spend day this week.',
      'Pause non-essential shopping for a few days.',
    ];
  }
  if (percentUsed < 100) {
    return [
      'Bas bhai bas! Only essential expenses from here.',
      'Protect your reserved subscriptions & bills first.',
    ];
  }
  return [
    'Budget khatam zone! Review your biggest expenses tab.',
    'Reset your plan next cycle — tracking helps you recover fast.',
  ];
}

// Budget milestone one-time tracker per period
export function checkAndMarkBudgetMilestone(periodKey: string, percentUsed: number): 50 | 80 | 90 | 100 | 101 | null {
  if (!periodKey || percentUsed < 50) return null;
  const hit: 50 | 80 | 90 | 100 | 101 =
    percentUsed > 100 ? 101 : percentUsed >= 100 ? 100 : percentUsed >= 90 ? 90 : percentUsed >= 80 ? 80 : 50;
  try {
    const key = `${MILESTONE_KEY_PREFIX}${periodKey}`;
    const prev = Number(localStorage.getItem(key) || '0');
    if (hit <= prev) return null;
    localStorage.setItem(key, String(hit));
    return hit;
  } catch {
    return null;
  }
}

// No-spend days & daily tracking streak
export function loadNoSpendDays(): string[] {
  try {
    const raw = localStorage.getItem(NOSPEND_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function markNoSpendDay(isoDate: string): string[] {
  const existing = new Set(loadNoSpendDays());
  existing.add(isoDate);
  const next = Array.from(existing).sort();
  try {
    localStorage.setItem(NOSPEND_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface StreakInfo {
  currentStreak: number;
  longestStreak: number;
  todayLogged: boolean;
  last7Days: Array<{ date: string; label: string; active: boolean; noSpend: boolean }>;
}

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeTrackingStreak(expenses: ExpenseItem[], noSpendDays: string[]): StreakInfo {
  const activeDates = new Set<string>();
  const noSpendSet = new Set(noSpendDays);

  for (const e of expenses) {
    if (e.expenseDate) activeDates.add(e.expenseDate.slice(0, 10));
  }
  for (const d of noSpendDays) {
    activeDates.add(d.slice(0, 10));
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = toLocalIso(today);
  const todayLogged = activeDates.has(todayIso);

  // Current streak (start from today if logged, otherwise yesterday)
  let currentStreak = 0;
  const cursor = new Date(today);
  if (!todayLogged) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDates.has(toLocalIso(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak
  const sorted = Array.from(activeDates).sort();
  let longestStreak = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const ds of sorted) {
    const t = new Date(`${ds}T00:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevTime = t;
  }

  // Last 7 days strip
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const last7Days: StreakInfo['last7Days'] = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const iso = toLocalIso(dt);
    last7Days.push({
      date: iso,
      label: dayNames[dt.getDay()],
      active: activeDates.has(iso),
      noSpend: noSpendSet.has(iso),
    });
  }

  return { currentStreak, longestStreak, todayLogged, last7Days };
}

// Lightweight Achievements
export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  emoji: string;
  unlocked: boolean;
}

export function markAffordabilityChecked(): boolean {
  try {
    const already = localStorage.getItem(SHOPPER_USED_KEY) === '1';
    localStorage.setItem(SHOPPER_USED_KEY, '1');
    return !already;
  } catch {
    return false;
  }
}

export function hasCheckedAffordability(): boolean {
  try {
    return localStorage.getItem(SHOPPER_USED_KEY) === '1';
  } catch {
    return false;
  }
}

export function computeAchievements(args: {
  expenseCount: number;
  subscriptionCount: number;
  percentBudgetUsed: number;
  monthlyBudgetPaise: number;
  streak: number;
  affordChecked: boolean;
}): AchievementDef[] {
  return [
    {
      id: 'first_step',
      title: 'First Step',
      desc: 'Record your first expense',
      emoji: '🪙',
      unlocked: args.expenseCount >= 1,
    },
    {
      id: 'money_manager',
      title: 'Money Manager',
      desc: 'Log 10 expenses',
      emoji: '📊',
      unlocked: args.expenseCount >= 10,
    },
    {
      id: 'smart_shopper',
      title: 'Smart Shopper',
      desc: 'Use Can I Afford It?',
      emoji: '🛒',
      unlocked: args.affordChecked,
    },
    {
      id: 'budget_guardian',
      title: 'Budget Guardian',
      desc: 'Set a budget & stay under 80%',
      emoji: '🛡️',
      unlocked: args.monthlyBudgetPaise > 0 && args.expenseCount >= 1 && args.percentBudgetUsed <= 80,
    },
    {
      id: 'consistency_king',
      title: 'Consistency King',
      desc: 'Reach a 7-day tracking streak',
      emoji: '🔥',
      unlocked: args.streak >= 7,
    },
    {
      id: 'sub_master',
      title: 'Subscription Master',
      desc: 'Track 3+ recurring plans',
      emoji: '🔄',
      unlocked: args.subscriptionCount >= 3,
    },
  ];
}

export function claimNewAchievements(defs: AchievementDef[]): AchievementDef[] {
  try {
    const raw = localStorage.getItem(UNLOCKED_KEY);
    const seen = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    const newly: AchievementDef[] = [];
    for (const d of defs) {
      if (d.unlocked && !seen.has(d.id)) {
        seen.add(d.id);
        newly.push(d);
      }
    }
    if (newly.length > 0) {
      localStorage.setItem(UNLOCKED_KEY, JSON.stringify(Array.from(seen)));
    }
    return newly;
  } catch {
    return [];
  }
}

// Secret Amount & Midnight Easter Eggs
export function getAmountEasterEgg(amountPaise: number): string | null {
  if (amountPaise === 100) return 'Har ek rupiya important hai!';
  if (amountPaise === 99900) return '₹1 bachane ki strategy!';
  if (amountPaise >= 10000000) return 'Sir, aap toh bade aadmi nikle!';
  return null;
}

export function getMidnightEgg(): string | null {
  const hour = new Date().getHours();
  if (hour >= 0 && hour < 4) {
    return 'So ja bhai, budget kal bhi rahega!';
  }
  return null;
}

export function pickSubscriptionLine(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('netflix') || n.includes('prime') || n.includes('hotstar')) {
    return 'Series dekho, paise jaate dekho!';
  }
  if (n.includes('gym') || n.includes('fitness') || n.includes('cult')) {
    return 'Gym bhi jaana hai, sirf payment nahi!';
  }
  if (n.includes('spotify') || n.includes('music') || n.includes('apple music')) {
    return 'Gaane suno, wallet ka rona nahi!';
  }
  return pickFunnyLine('subscription');
}

// Financial Weather System mapped directly to real budget usage
export interface FinancialWeather {
  emoji: string;
  label: string;
  desc: string;
  cardClass: string;
}

export function getFinancialWeather(percentUsed: number, configured: boolean): FinancialWeather {
  if (!configured) {
    return {
      emoji: '🌤️',
      label: 'Setup Needed',
      desc: 'Set a budget for forecast',
      cardClass: 'bg-slate-50 border-slate-200/80 text-slate-700 dark:bg-slate-800/50 dark:border-slate-700 dark:text-slate-200',
    };
  }
  if (percentUsed <= 25) {
    return {
      emoji: '☀️',
      label: 'Sunshine',
      desc: 'Clear financial skies',
      cardClass: 'bg-emerald-50/80 border-emerald-200/80 text-emerald-800 dark:bg-emerald-950/35 dark:border-emerald-800/70 dark:text-emerald-300',
    };
  }
  if (percentUsed <= 50) {
    return {
      emoji: '🌤️',
      label: 'Partly Sunny',
      desc: 'Smooth sailing ahead',
      cardClass: 'bg-sky-50/80 border-sky-200/80 text-sky-800 dark:bg-sky-950/35 dark:border-sky-800/70 dark:text-sky-300',
    };
  }
  if (percentUsed <= 70) {
    return {
      emoji: '⛅',
      label: 'Cloudy',
      desc: 'Keep an eye on spending',
      cardClass: 'bg-amber-50/70 border-amber-200/80 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800/70 dark:text-amber-300',
    };
  }
  if (percentUsed <= 85) {
    return {
      emoji: '🌧️',
      label: 'Light Rain',
      desc: 'Slow down non-essentials',
      cardClass: 'bg-orange-50/80 border-orange-200/80 text-orange-800 dark:bg-orange-950/35 dark:border-orange-800/70 dark:text-orange-300',
    };
  }
  if (percentUsed <= 100) {
    return {
      emoji: '⛈️',
      label: 'Thunderstorm',
      desc: 'Budget nearly exhausted',
      cardClass: 'bg-red-50/80 border-red-200/80 text-red-800 dark:bg-red-950/35 dark:border-red-800/70 dark:text-red-300',
    };
  }
  return {
    emoji: '🌪️',
    label: 'Tornado',
    desc: 'Over budget! Pause spending',
    cardClass: 'bg-rose-100/90 border-rose-300 text-rose-900 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200',
  };
}

// Working-Time Equivalent Calculator (persisted locally)
const WORK_RATE_KEY = 'yaadrakho_work_rate_v1';

export interface WorkRateConfig {
  monthlyIncomeRupees: number;
  monthlyHours: number;
}

export function loadWorkRate(): WorkRateConfig {
  try {
    const raw = localStorage.getItem(WORK_RATE_KEY);
    if (!raw) return { monthlyIncomeRupees: 0, monthlyHours: 180 };
    const parsed = JSON.parse(raw) as Partial<WorkRateConfig>;
    return {
      monthlyIncomeRupees: Math.max(0, Number(parsed.monthlyIncomeRupees) || 0),
      monthlyHours: Math.max(1, Number(parsed.monthlyHours) || 180),
    };
  } catch {
    return { monthlyIncomeRupees: 0, monthlyHours: 180 };
  }
}

export function saveWorkRate(cfg: WorkRateConfig): void {
  try {
    localStorage.setItem(WORK_RATE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function formatWorkHours(amountPaise: number, cfg: WorkRateConfig): string | null {
  if (cfg.monthlyIncomeRupees <= 0 || cfg.monthlyHours <= 0 || amountPaise <= 0) return null;
  const hourly = cfg.monthlyIncomeRupees / cfg.monthlyHours;
  if (hourly <= 0) return null;
  const totalMinutes = Math.round((amountPaise / 100 / hourly) * 60);
  if (totalMinutes < 1) return 'less than 1 min';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hour${hrs === 1 ? '' : 's'}`;
  return `${hrs}h ${mins}m`;
}

