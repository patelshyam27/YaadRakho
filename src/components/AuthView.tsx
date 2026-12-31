import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Database,
  Download,
  FlaskConical,
  Lock,
  MessageSquareText,
  Moon,
  PieChart,
  PiggyBank,
  Receipt,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Terminal,
  Wallet,
  X,
} from 'lucide-react';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { YaadRakhoWordmark } from './BrandMark.tsx';
import { LandingDemoVideo } from './LandingDemoVideo.tsx';

type AuthMode = 'login' | 'register' | 'reset';

interface BotDemoPreset {
  cmd: string;
  label: string;
  reply: string;
  buttons: string[][];
}

const BOT_DEMO_PRESETS: BotDemoPreset[] = [
  {
    cmd: '/menu',
    label: 'Main Hub',
    reply: `👋 Welcome back, Patel!
Choose a section to open its tools:

💸 Expense Tracker
• Budget: ₹10,000 · Spent: ₹7,500
• 🚨 Shortfall: ₹3,915

🔄 Subscription Tracker
• Active Plans: 5 · Upcoming (period): ₹6,415
• Next Renewal: Spotify (29 Dec)

Select a tracker below:`,
    buttons: [['💸 Expense Tracker'], ['🔄 Subscription Tracker'], ['⚙️ Settings', '❓ Help']],
  },
  {
    cmd: '250 pizza',
    label: 'Quick Expense',
    reply: `Confirm New Expense (Quick Text Detected)

📝 Pizza
💰 Amount: ₹250
📂 Category: Food & Dining (Auto-detected)
💳 Payment: UPI
📅 Date: Today

Tap Save below or adjust before saving:`,
    buttons: [['✅ Save Expense', 'Change Category'], ['Payment Method', 'Cancel']],
  },
  {
    cmd: '/canibuy',
    label: 'Affordability',
    reply: `🛒 Purchase Affordability Check

Item: Headphones
Price: ₹2,500

💰 Remaining Budget: ₹5,500
🔄 Reserved Payments: ₹2,200
🟢 Safe Available Amount: ₹3,300

🟢 Safe to Buy
This purchase leaves ₹800 buffer after upcoming bills.

Recommended maximum amount: ₹3,300`,
    buttons: [['✅ Add as Expense', '❌ Cancel'], ['⬅️ Expense Menu']],
  },
  {
    cmd: '/budget',
    label: 'Budget & Safe',
    reply: `💰 Monthly Budget Overview

Budget: ₹10,000
Spent: ₹7,500 (75%)
Remaining: ₹2,500
Reserved Bills: ₹6,415
🚨 Shortfall: ₹3,915
🎯 Safe Daily Limit: ₹0/day

Update: /setbudget 15000
Category limit: /setcategory food 5000`,
    buttons: [['💵 Balance Details', '📂 Category Limits'], ['⬅️ Expense Menu', '🏠 Main Menu']],
  },
  {
    cmd: '/dates',
    label: 'Renewal Dates',
    reply: `Upcoming Renewal Dates (Sorted Nearest First)

1. Spotify Individual — ₹119/mo
   Due: 3 days · 29 Dec 2026

2. Netflix Standard — ₹649/mo
   Due: 6 days · 01 Jan 2027

3. ChatGPT Plus — ₹1,950/mo
   Due: 14 days · 09 Jan 2027

4. Amazon Prime — ₹1,499/yr
   Due: 42 days · 06 Feb 2027`,
    buttons: [['Mark Spotify Renewed', 'Inspect Netflix'], ['⬅️ Subscription Menu']],
  },
  {
    cmd: '/add',
    label: 'Add Plan',
    reply: `Quick Add Supported!
Reply in one line or follow the guided 6-step wizard:

/add Netflix 649 monthly 2027-01-30 Entertainment

Step 1/6: What is the subscription name?
Tap a quick preset below or type your own:`,
    buttons: [['Netflix', 'Spotify', 'YouTube'], ['ChatGPT Plus', 'Canva Pro'], ['Cancel']],
  },
  {
    cmd: 'Netflix',
    label: 'Plan Actions',
    reply: `Netflix Standard · Entertainment

Amount: ₹649 / monthly
Next Renewal: 01 Jan 2027 (6 days left)
Status: Active  ·  Auto-Renewal: Enabled
Payment Method: Credit Card
Alerts: 7d before, 1d before (09:00 IST)`,
    buttons: [['Mark as Renewed', 'Pause Plan'], ['Edit Amount', 'Edit Date'], ['Preview Alert', 'Delete Plan']],
  },
  {
    cmd: '/export',
    label: 'CSV Export',
    reply: `Select your report period to download CSV directly in Telegram:

Included columns:
Date, Time, Title, Category, Amount (INR),
Payment Method, Type, Source, Notes

Sent directly as a formula-safe Telegram document.`,
    buttons: [['Today', 'This Week'], ['This Month', 'This Year'], ['⬅️ Expense Menu']],
  },
];

const FAQ_ITEMS = [
  {
    q: 'What is YaadRakho?',
    a: 'YaadRakho is a free INR daily expense tracker, monthly budget planner, Safe-to-Spend calculator, and recurring subscription renewal manager with a two-way Telegram bot and Google Calendar sync.',
  },
  {
    q: 'How is Safe to Spend calculated in YaadRakho?',
    a: 'YaadRakho subtracts your recorded expenses and all unpaid upcoming subscriptions and recurring bills inside the current budget period from your monthly budget, then divides by the remaining days to compute your Safe Daily Limit.',
  },
  {
    q: 'Does YaadRakho use AI or paid notification services?',
    a: 'No. Every calculation, month-end spending forecast, affordability check, quick-text Telegram entry, and overspending alert runs deterministically on your own PostgreSQL data with the official free Telegram Bot API.',
  },
  {
    q: 'How do I connect my Telegram account?',
    a: 'Sign in to YaadRakho, open Telegram Alerts, and click Connect Telegram to generate a single-use deep link. Tap Start inside Telegram to pair your account and choose between Expense Tracker and Subscription Tracker.',
  },
  {
    q: 'Does YaadRakho sync renewal dates with Google Calendar?',
    a: 'Yes. From the Calendar view, you can export all upcoming subscription renewals as a universal .ics file or add renewal reminders directly into Google Calendar.',
  },
  {
    q: 'Does YaadRakho send real automated reminders?',
    a: 'Yes. A server-side scheduler checks pending subscription reminders and scheduled daily, weekly, and monthly expense reports every 15 seconds against PostgreSQL and delivers them via the official Telegram Bot API.',
  },
  {
    q: 'Can I log expenses and manage subscriptions without opening the website?',
    a: 'Yes. Send quick messages like "250 pizza" to log an expense, run /canibuy 1500 headphones to check affordability, or open the clean two-level /menu to manage both Expense Tracker and Subscription Tracker right in Telegram.',
  },
];

export function AuthView({
  darkMode,
  onToggleDarkMode,
}: {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [selectedBotIdx, setSelectedBotIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [botImgFailed, setBotImgFailed] = useState(false);

  const openAuth = (targetMode: AuthMode) => {
    setMode(targetMode);
    setAuthModalOpen(true);
  };

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen]);

  const activeBotDemo = BOT_DEMO_PRESETS[selectedBotIdx];

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Sticky 3-Zone Header */}
      <header className="sticky top-0 z-40 h-16 bg-[#F6F8FB]/88 dark:bg-[#0B1120]/88 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="w-full max-w-7xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0 whitespace-nowrap focus-visible:outline-none">
            <YaadRakhoWordmark
              iconClassName="w-8 h-8"
              textClassName="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white"
            />
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {[
              ['#demo-video', 'Video Demo'],
              ['#expenses', 'Expenses'],
              ['#features', 'Subscriptions'],
              ['#all-features', 'All Features'],
              ['#faq', 'FAQ'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {label}
              </a>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => openAuth('login')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Sign In
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="bg-subtle-grid">
            <div className="w-full max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
                {/* Left Editorial Copy */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-6 space-y-6"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
                    Smart Expense &amp; Subscription Tracker
                  </p>
                  <h1 className="text-[clamp(2.35rem,4.4vw,3.85rem)] font-extrabold tracking-[-0.03em] leading-[1.06] text-slate-950 dark:text-white text-balance">
                    Track Every Rupee. Never Miss a Renewal.
                  </h1>
                  <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Manage daily expenses, monthly budgets, and Safe-to-Spend limits alongside every recurring OTT, software, and cloud bill—synced with Google Calendar and a two-way Telegram bot.
                  </p>

                  <div className="flex flex-wrap items-center gap-3.5 pt-2">
                    <button
                      type="button"
                      onClick={() => openAuth('register')}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                    >
                      Get Started Free
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <a
                      href="#demo-video"
                      className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      Watch 54s Brand Film
                    </a>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Private per-account workspace · INR paise-exact calculations · Live Telegram Bot API
                  </p>
                </motion.div>

                {/* Right Editorial Visual + Live Snapshot */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-6"
                >
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-xl aspect-[16/10]">
                    {!heroImgFailed ? (
                      <img
                        src="/src/assets/images/hero_yaadrakho_dashboard_1798283413693.jpg"
                        alt="Minimal layered smoked glass and brushed aluminum tiles representing scheduled subscription clarity"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />

                    {/* Anchored Preview Ledger Strip */}
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                      <div className="rounded-xl bg-slate-950/80 backdrop-blur-md border border-white/15 p-4 text-white">
                        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
                          <span className="text-xs font-medium text-slate-300">
                            Sample Workspace Preview
                          </span>
                          <span className="text-[11px] font-mono text-sky-300">
                            Asia/Kolkata · INR
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-4 pt-3">
                          <div>
                            <p className="text-[11px] text-slate-400">Budget Left</p>
                            <p className="mt-0.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-300">
                              ₹2,500
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Plan Renewals</p>
                            <p className="mt-0.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-amber-300">
                              ₹6,415
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Next Alert</p>
                            <p className="mt-0.5 text-sm sm:text-base font-semibold leading-7 truncate text-sky-200">
                              Spotify · 3d
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </section>

        {/* Verified Capability Metrics Strip */}
        <section className="bg-white dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="w-full max-w-7xl mx-auto px-6 py-9">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                ['2-in-1', 'Expense & Subscription Hub', 'Separate focused sections for daily spending and recurring bills in Web & Telegram.'],
                ['35+', 'Interactive Bot Commands', 'Log expenses with quick text, check budgets, run /canibuy, or manage plans in chat.'],
                ['15s', 'Background Scheduler Tick', 'Real server checks deliver reminders and scheduled reports with your tab closed.'],
                ['Zero', 'External AI Dependencies', 'All predictions, Safe-to-Spend math, and alerts run deterministically on your data.'],
              ].map(([value, label, note], i) => (
                <div
                  key={label}
                  className={`${i > 0 ? 'lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-8' : ''}`}
                >
                  <p className="text-3xl font-extrabold font-mono tabular-nums tracking-tight text-slate-950 dark:text-white">
                    {value}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {note}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Guided 2:45 Product Demo Video (Landing Page Only) */}
        <section
          id="demo-video"
          aria-labelledby="demo-video-heading"
          className="w-full max-w-7xl mx-auto px-6 py-16 lg:py-20 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Official Commercial Film · 00:54
            </p>
            <h2
              id="demo-video-heading"
              className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance"
            >
              Watch YaadRakho in under a minute
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Play our broadcast-style product spot with calm male voiceover, optional mic/MP3 narration, sound cues, and animated motion graphics covering Safe-to-Spend math, ATM receipts, Google Calendar sync, and Telegram automation.
            </p>
          </div>
          <LandingDemoVideo onGetStarted={() => openAuth('register')} />
        </section>

        {/* Expense Tracker Section */}
        <section id="expenses" className="w-full max-w-7xl mx-auto px-6 py-20 lg:py-24 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
                Expense Tracker
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
                Know what you can safely spend before every purchase
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Designed for everyday budgets and students. Record daily expenses in seconds, set optional income or pocket money, reserve upcoming bills automatically, and get proactive overspending alerts before money runs out.
              </p>

              {/* Safe-to-Spend Formula Preview Card */}
              <div className="rounded-2xl bg-slate-950 text-white border border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between text-xs font-mono text-sky-300">
                  <span>SAFE-TO-SPEND ENGINE</span>
                  <span>100% Rule-Based</span>
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Monthly Budget</span>
                    <span className="font-mono font-semibold">₹10,000</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">− Recorded Expenses</span>
                    <span className="font-mono font-semibold text-amber-300">₹7,500</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">− Upcoming Subscriptions &amp; Bills</span>
                    <span className="font-mono font-semibold text-sky-300">₹6,415</span>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <span className="font-semibold text-rose-300">Projected Shortfall Alert</span>
                    <span className="font-mono font-bold text-rose-300">−₹3,915</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Automatically warns you via Telegram and recalculates your Safe Daily Limit whenever you log an expense or renew a subscription.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  icon: Wallet,
                  title: 'Daily, Weekly & Monthly Ledger',
                  desc: 'Track Cash, UPI, Credit/Debit Card, and recurring utility bills with search, sorting, custom categories, and auto-logged subscription renewals.',
                  meta: 'Formula-safe CSV export',
                },
                {
                  icon: PiggyBank,
                  title: 'Flexible Budget Planner',
                  desc: 'Set an overall monthly budget, category caps, and optional pocket money or savings goals. Track live progress bars across every category.',
                  meta: 'Student-friendly setup',
                },
                {
                  icon: ShoppingCart,
                  title: 'Can I Afford It? Checker',
                  desc: 'Enter any planned purchase on the web or run /canibuy 2500 headphones in Telegram for an instant Safe, Caution, or Over Budget verdict.',
                  meta: 'One-tap add as expense',
                },
                {
                  icon: BellRing,
                  title: 'Proactive Overspending Alerts',
                  desc: 'Receive duplicate-safe alerts at 70%, 80%, 90%, and 100% thresholds, large expense confirmations, quiet hours, and scheduled summary reports.',
                  meta: 'Daily / Weekly / Monthly',
                },
                {
                  icon: PieChart,
                  title: 'Interactive Spending Analytics',
                  desc: 'Explore Budget vs Actual charts, category share, 14-day daily trend lines, spending heatmaps, payment method splits, and largest expenses.',
                  meta: 'Recharts + period compare',
                },
                {
                  icon: Receipt,
                  title: 'Quick Text Entry in Telegram',
                  desc: 'Send messages like "250 pizza" or "₹500 petrol" anytime. The bot detects amount, category, and payment method and asks for confirmation.',
                  meta: 'No AI keys required',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.title}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <h3 className="text-base font-bold tracking-tight text-slate-950 dark:text-white">
                        {card.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                    <p className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {card.meta}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Core Capabilities — Subscription Tracker Asymmetric Bento */}
        <section id="features" className="w-full max-w-7xl mx-auto px-6 py-20 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Subscription Tracker
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
              Everything required to stop surprise auto-debits
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Built as a real full-stack ledger with PostgreSQL persistence, Firebase Auth account isolation, Google Calendar sync, and live Telegram delivery.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Wide Card 01 */}
            <article className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-semibold text-slate-400">01</span>
                  <CreditCard className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <h3 className="mt-5 text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Centralized INR Subscription Ledger
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Track monthly and yearly plans with payment methods, categories, auto-renewal state, and notes. Toggle any plan between active and paused to see monthly burn recalculate instantly.
                </p>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Quick Presets</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">Netflix, Spotify, Prime &amp; more</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Payment Log</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">One-tap Mark as Renewed</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">CSV Export</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">Web &amp; Telegram download</p>
                </div>
              </div>
            </article>

            {/* Narrow Card 02 */}
            <article className="lg:col-span-5 rounded-2xl bg-slate-950 text-white border border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-semibold text-slate-500">02</span>
                  <CalendarClock className="w-5 h-5 text-sky-400" />
                </div>
                <h3 className="mt-5 text-xl font-bold tracking-tight">
                  Multi-Layer Custom Reminder Engine
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Stack multiple preset offsets (30d, 14d, 7d, 3d, 1d, renewal day), add custom day counts, or schedule exact dates and times with optional per-cycle repetition.
                </p>
              </div>
              <div className="border-t border-white/10 pt-5 flex items-center justify-between gap-3 text-xs font-mono text-sky-300">
                <span>Live preview before saving</span>
                <span>Timezone-aware</span>
              </div>
            </article>

            {/* Narrow Card 03 */}
            <article className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-semibold text-slate-400">03</span>
                  <CalendarDays className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                </div>
                <h3 className="mt-5 text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Visual Renewal Calendar
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  See every renewal date and scheduled Telegram alert across the entire month. Sync events straight to your Google Calendar so your phone notifies you automatically before auto-debit day.
                </p>
              </div>
              <p className="border-t border-slate-100 dark:border-slate-800 pt-5 text-xs text-slate-500 dark:text-slate-400">
                Google Calendar OAuth sync · urgency labels pair explicit text with color.
              </p>
            </article>

            {/* Wide Card 04 */}
            <article className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-semibold text-slate-400">04</span>
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                    <PieChart className="w-5 h-5" />
                    <MessageSquareText className="w-5 h-5" />
                  </div>
                </div>
                <h3 className="mt-5 text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Spend Analytics, Savings Simulator &amp; Smart Assistant
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Compare category spend, monthly vs yearly commitments, and simulate annual savings by toggling off low-value plans. Ask the built-in deterministic Smart Assistant plain-English questions about your upcoming bills anytime.
                </p>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Category Split</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">Interactive Recharts graphs</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">What-If Savings</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">Instant annual impact math</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Overlap Detection</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">Spotted locally from your ledger</p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Interactive Telegram Bot Showcase */}
        <section
          id="telegram"
          className="bg-white dark:bg-slate-900/60 border-y border-slate-200/80 dark:border-slate-800/80 py-20 lg:py-24"
        >
          <div className="w-full max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              {/* Left Info + Editorial Photo */}
              <div className="lg:col-span-5 space-y-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#1A84B8] dark:text-sky-400">
                  Two-Way Telegram Bot
                </p>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
                  Both trackers organized neatly right inside Telegram
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Link once with a secure single-use deep link. Run <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">/menu</code> to pick <strong>Expense Tracker</strong> or <strong>Subscription Tracker</strong> first—then log quick expenses like <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">250 pizza</code>, check <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">/canibuy</code>, track renewals, or download CSV reports directly in chat.
                </p>

                <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                  {!botImgFailed ? (
                    <img
                      src="/src/assets/images/telegram_alerts_scene_1798283413198.jpg"
                      alt="Minimal desk flat-lay with matte black smartphone, architectural grid notebook, and cobalt bookmark ribbon"
                      referrerPolicy="no-referrer"
                      onError={() => setBotImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                      Telegram Bot Ready
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    Supports both automatic polling (great for previews) and HTTPS webhooks.
                  </span>
                </div>
              </div>

              {/* Right Interactive Simulator */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Telegram command previews">
                  {BOT_DEMO_PRESETS.map((preset, idx) => (
                    <button
                      key={preset.cmd}
                      type="button"
                      role="tab"
                      aria-selected={selectedBotIdx === idx}
                      onClick={() => setSelectedBotIdx(idx)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedBotIdx === idx
                          ? 'bg-slate-900 dark:bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span className="font-mono">{preset.cmd}</span>
                      <span className="hidden sm:inline font-normal opacity-75"> · {preset.label}</span>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0F172A] shadow-lg">
                  {/* Chat Header */}
                  <div className="px-5 py-3.5 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#229ED9] flex items-center justify-center shrink-0">
                        <Send className="w-4 h-4 text-white -translate-x-px translate-y-px" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white">YaadRakho Bot</p>
                        <p className="text-[11px] text-slate-400">Two-level menu preview · 35+ commands</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-sky-300">t.me/yaadrakho_web_bot</span>
                  </div>

                  {/* Chat Thread */}
                  <div className="p-5 sm:p-6 space-y-4 min-h-[360px] flex flex-col justify-between">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeBotDemo.cmd}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="space-y-4"
                      >
                        {/* Outgoing User Bubble */}
                        <div className="flex justify-end">
                          <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-blue-600 text-white px-4 py-2.5 text-sm font-mono">
                            {activeBotDemo.cmd}
                          </div>
                        </div>

                        {/* Incoming Bot Bubble */}
                        <div className="flex justify-start">
                          <div className="w-full max-w-lg space-y-2">
                            <div className="rounded-2xl rounded-tl-sm bg-slate-800/95 border border-white/10 text-slate-100 px-4 py-3.5">
                              <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed">
                                {activeBotDemo.reply}
                              </pre>
                            </div>
                            {/* Simulated Inline Keyboard */}
                            <div className="space-y-1.5">
                              {activeBotDemo.buttons.map((row, rIdx) => (
                                <div key={rIdx} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
                                  {row.map((btnLabel) => (
                                    <button
                                      key={btnLabel}
                                      type="button"
                                      onClick={() => {
                                        const low = btnLabel.toLowerCase();
                                        if (low.includes('expense tracker') || low.includes('expense menu')) setSelectedBotIdx(3);
                                        else if (low.includes('subscription tracker') || low.includes('subscription menu')) setSelectedBotIdx(4);
                                        else if (low.includes('netflix')) setSelectedBotIdx(6);
                                        else if (low.includes('csv')) setSelectedBotIdx(7);
                                        else if (low.includes('main menu')) setSelectedBotIdx(0);
                                        else if (low.includes('category')) setSelectedBotIdx(3);
                                      }}
                                      className="px-2.5 py-2 rounded-lg bg-slate-800/70 hover:bg-slate-700/80 border border-white/10 text-[11px] font-medium text-sky-200 transition-colors truncate"
                                    >
                                      {btnLabel}
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    </AnimatePresence>

                    <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
                      <span>Tap any command above or inline button inside the preview.</span>
                      <button
                        type="button"
                        onClick={() => openAuth('register')}
                        className="font-semibold text-sky-300 hover:text-sky-200 transition-colors"
                      >
                        Connect your real bot →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="w-full max-w-7xl mx-auto px-6 py-20 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              How It Works
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
              From scattered renewals to calm predictability in three steps
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-10 border-t border-slate-200 dark:border-slate-800 pt-10">
            {[
              [
                '01',
                'Set your budget & add recurring plans',
                'Define your monthly budget, optional pocket money, and recurring OTT, AI, or utility plans—or load instant demo data.',
              ],
              [
                '02',
                'Link Telegram & Google Calendar',
                'Pair YaadRakho Bot via a single-use deep link and optionally connect Google Calendar for device-level renewal alerts.',
              ],
              [
                '03',
                'Spend safely & never miss a bill',
                'Log expenses in chat ("250 pizza"), check /canibuy before purchases, and get proactive budget warnings & renewal reminders.',
              ],
            ].map(([num, title, body]) => (
              <div key={num} className="space-y-3">
                <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                  {num}
                </span>
                <h3 className="text-lg font-bold text-slate-950 dark:text-white">{title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Complete Functions Directory */}
        <section
          id="all-features"
          aria-labelledby="all-features-heading"
          className="w-full max-w-7xl mx-auto px-6 py-20 lg:py-24 border-t border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Complete Function Directory
            </p>
            <h2
              id="all-features-heading"
              className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance"
            >
              Every tool included in your YaadRakho workspace
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              All expense, budget, subscription, calendar, interactive animation, and Telegram features run 100% free with zero external AI API costs.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8">
            {[
              {
                num: '01',
                title: 'Daily Expenses & Safe-to-Spend Budget Engine',
                items: [
                  'Quick Tap Presets (Chai, Auto, Lunch, Groceries, Petrol) & Custom Categories',
                  'Payment method tracking across Cash, UPI, Credit Card, Debit Card & Net Banking',
                  'Monthly Budget, Optional Income / Pocket Money & Savings Goal planner',
                  'Safe-to-Spend & Safe Daily Limit subtracting upcoming subscriptions automatically',
                  'Can I Afford It? pre-purchase checker with Safe, Caution & Over Budget verdicts',
                  'Duplicate-safe Overspending Warnings (50%–100%), Large Expense Alerts & Quiet Hours',
                ],
              },
              {
                num: '02',
                title: 'Subscriptions, Calendar Sync & Smart Assistant',
                items: [
                  'Monthly & Yearly INR subscription ledger with quick service presets',
                  'Active vs Paused burn toggle & one-tap Mark as Renewed payment logging',
                  'Multi-layer custom reminders (30d, 14d, 7d, 3d, 1d, exact date/time)',
                  'Monthly Renewal Calendar with one-click Google Calendar OAuth sync & .ics export',
                  'Subscription Graveyard & What-If Annual Savings Simulator',
                  'Rule-based Smart Assistant answering natural-language budget & bill questions',
                ],
              },
              {
                num: '03',
                title: 'Interactive Financial Experiences',
                items: [
                  'ATM Receipt Printer dispensing downloadable PNG & shareable expense receipts',
                  'Money Paper Airplane animations when recording daily spending',
                  'Digital Cash-Counting Machine when logging income or checking balances',
                  'Physics Floating Category Bubbles you can drag, throw, and tap for history',
                  'Golden Scratch Cards, Tracking Streaks, Badges & Shareable Monthly Money Story',
                  'Optional Fun Mode rupee coin cursor trail & Hindi Bolta Wallet voice reactions',
                ],
              },
              {
                num: '04',
                title: 'Two-Way Telegram Bot, Security & Offline PWA',
                items: [
                  '35+ commands including /menu, /canibuy, /dates, /budget, /undo & /export',
                  'Quick natural-text logging in chat (send "250 pizza" or "₹500 petrol")',
                  '15-second background scheduler & daily, weekly, monthly scheduled Telegram reports',
                  'Private per-user isolation via Firebase Auth (Google & Email/Password)',
                  'PostgreSQL persistence with formula-safe CSV export for Excel & Google Sheets',
                  'Dark / Light theme toggle, Mobile Quick-Add Hub & installable offline PWA',
                ],
              },
            ].map((group) => (
              <article
                key={group.num}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 space-y-5"
              >
                <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <h3 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white">
                    {group.num}. {group.title}
                  </h3>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 leading-relaxed">
                      <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* Architecture & Hackathon Live Demo Mode */}
        <section className="bg-slate-950 text-white py-16 lg:py-20">
          <div className="w-full max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-sky-300">
                  <FlaskConical className="w-4 h-4" />
                  Hackathon Live Demo Mode
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
                  Watch a real server-scheduled Telegram alert fire in 60 seconds
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Built to prove real end-to-end automation—not a static mockup. Queue a live 1-, 2-, or 5-minute alert inside the Telegram tab, follow the live countdown ticker, and receive the actual Telegram message from the backend scheduler.
                </p>
              </div>

              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  [Database, 'PostgreSQL Persistence', 'Drizzle ORM schema storing users, plans, reminders, payment logs, and Telegram links.'],
                  [ShieldCheck, 'Firebase Auth Isolation', 'Every API request verifies your Firebase ID token server-side so data stays strictly private.'],
                  [Clock, '15-Second Scheduler', 'Persisted reminder queue checks due alerts reliably across restarts and browser closes.'],
                  [Download, 'Formula-Safe CSV Export', 'Export clean INR spreadsheets from the Settings view or right inside Telegram with /export.'],
                ].map(([Icon, title, desc]) => {
                  const Comp = Icon as React.ComponentType<{ className?: string }>;
                  return (
                    <div
                      key={title as string}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-4 space-y-2"
                    >
                      <Comp className="w-4 h-4 text-sky-300" />
                      <h3 className="text-sm font-semibold">{title as string}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{desc as string}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Quick Answers & Knowledge Summary (AEO & GEO) */}
        <section id="quick-answers" className="w-full max-w-7xl mx-auto px-6 pt-20 pb-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Quick Reference
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              How YaadRakho works at a glance
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                q: 'What is YaadRakho?',
                a: 'YaadRakho is a free INR expense tracker, monthly budget planner, and subscription renewal reminder web app built for Indian Rupee (₹) workflows with Firebase Auth isolation.',
              },
              {
                q: 'How is Safe-to-Spend computed?',
                a: 'Safe-to-Spend = Monthly Budget minus Recorded Expenses minus Reserved Upcoming Subscriptions & Recurring Bills. Dividing by remaining days sets your Safe Daily Limit.',
              },
              {
                q: 'How do Telegram & Calendar work?',
                a: 'Pair @yaadrakho_web_bot with a one-time link to log expenses via text ("250 pizza"), check /canibuy, receive 15-second scheduler alerts, and sync renewals to Google Calendar.',
              },
              {
                q: 'What does YaadRakho cost?',
                a: '₹0 INR. YaadRakho runs deterministically on PostgreSQL + Drizzle ORM with the official Telegram Bot API and exports formula-safe CSV spreadsheets anytime.',
              },
            ].map((card) => (
              <article
                key={card.q}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2"
              >
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">{card.q}</h3>
                <p className="aeo-answer text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.a}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="w-full max-w-4xl mx-auto px-6 py-20 lg:py-24">
          <div className="text-center max-w-xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400">
              Frequently Asked Questions
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
              Clear answers before you sign in
            </h2>
          </div>

          <div className="mt-10 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="w-full max-w-5xl mx-auto px-6 py-16 text-center space-y-5">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white text-balance">
              Ready to take control of every renewal?
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
              Create your private YaadRakho workspace and connect Telegram in under two minutes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openAuth('register')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
              >
                Create Free Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors"
              >
                Sign In
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#F6F8FB] dark:bg-[#0B1120]">
        <div className="w-full max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <YaadRakhoWordmark
              iconClassName="w-6 h-6"
              textClassName="text-sm font-bold tracking-tight text-slate-900 dark:text-white"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Track Every Rupee. Never Miss a Renewal.
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="flex items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
              <a href="#demo-video" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                Video Demo
              </a>
              <a href="#expenses" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                Expenses
              </a>
              <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                Subscriptions
              </a>
              <a href="#all-features" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                All Features
              </a>
              <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                FAQ
              </a>
            </div>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </footer>

      {/* Auth Modal */}
      <AnimatePresence>
        {authModalOpen && (
          <AuthModal
            mode={mode}
            onModeChange={setMode}
            onClose={() => setAuthModalOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function AuthModal({
  mode,
  onModeChange,
  onClose,
}: {
  mode: AuthMode;
  onModeChange: (m: AuthMode) => void;
  onClose: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    onModeChange(next);
    setError(null);
    setInfo(null);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setError(formatAuthError(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await requestPasswordReset(cleanEmail);
        setInfo('Password reset email sent. Check your inbox for further instructions.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not send reset email.';
        setError(formatAuthError(msg));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(fullName.trim(), cleanEmail, password);
      } else {
        await signInWithEmail(cleanEmail, password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(formatAuthError(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-8">
          <YaadRakhoWordmark
            iconClassName="w-7 h-7"
            textClassName="text-sm font-bold tracking-tight text-slate-900 dark:text-white"
          />
          <h2 id="auth-modal-title" className="mt-4 text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            {mode === 'login'
              ? 'Sign in to YaadRakho'
              : mode === 'register'
                ? 'Create your account'
                : 'Reset your password'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'login'
              ? 'Access your subscriptions and Telegram alerts privately.'
              : mode === 'register'
                ? 'Your data is isolated per account with secure authentication.'
                : 'We will email you a link to set a new password.'}
          </p>
        </div>

        {mode !== 'reset' && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleSignIn}
            className="mt-5 w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/70 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Continue with Google
          </button>
        )}

        {mode !== 'reset' && (
          <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span>or continue with email</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Shyam Sharma"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
              />
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {info && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2 flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Send Reset Link'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              New to YaadRakho?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Sign in
              </button>
            </>
          )}
        </div>

        {mode !== 'reset' && (
          <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-center text-slate-400 leading-relaxed flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3 shrink-0" />
            <span>Google Sign-In is ready immediately; Email/Password uses Firebase Auth.</span>
          </p>
        )}
      </motion.div>
    </motion.div>
  );
}

function formatAuthError(msg: string): string {
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Continue with Google or enable Email/Password in Firebase Auth.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Sign-in window was closed before completing authentication.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'This preview domain is not yet listed under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (msg.includes('access_denied') || msg.includes('has not completed the Google verification')) {
    return 'Google Sign-In is still in Testing mode for this project. Publish the OAuth consent screen in Google Cloud Console (booming-method-w4flp) or add this email as a Test User.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Incorrect email or password.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists.';
  }
  return msg.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '');
}
