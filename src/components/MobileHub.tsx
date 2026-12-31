import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BellRing,
  CalendarClock,
  CalendarDays,
  CreditCard,
  History,
  Home,
  LayoutGrid,
  LogOut,
  MessageSquareText,
  PieChart,
  PiggyBank,
  Plus,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
  ChevronRight,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Volume2,
  Users,
  Upload,
} from 'lucide-react';
import { YaadRakhoWordmark } from './BrandMark.tsx';
import { PWAInstallButton } from './PWAInstall.tsx';

export interface MobileHubProps {
  open: boolean;
  activeTab: string;
  onClose: () => void;
  onNavigate: (tab: string) => void;
  onAddExpense: () => void;
  onAddSubscription: () => void;
  onOpenAffordability: () => void;
  onLogout: () => void;
  privacyBlur: boolean;
  onTogglePrivacy: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  isOwnerAdmin?: boolean;
}

interface HubItem {
  id: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}

const EXPENSE_HUB_ITEMS: HubItem[] = [
  {
    id: 'exp-dashboard',
    title: 'Overview',
    desc: 'Safe balance, mascot & streak',
    icon: Wallet,
    tint: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  },
  {
    id: 'exp-list',
    title: 'Expenses',
    desc: 'Daily logs, search & CSV',
    icon: Receipt,
    tint: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
  },
  {
    id: 'exp-splits',
    title: 'Split Tracker',
    desc: 'Friends owed & UPI settle',
    icon: Users,
    tint: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
  },
  {
    id: 'exp-budget',
    title: 'Budget Planner',
    desc: 'Monthly & category limits',
    icon: PiggyBank,
    tint: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  },
  {
    id: 'exp-analytics',
    title: 'Analytics',
    desc: 'Charts & top categories',
    icon: PieChart,
    tint: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  },
  {
    id: 'exp-alerts',
    title: 'Smart Alerts',
    desc: 'Budget warnings & reports',
    icon: BellRing,
    tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  },
  {
    id: 'exp-assistant',
    title: 'Smart Chat',
    desc: 'WhatsApp-style Q&A helper',
    icon: MessageSquareText,
    tint: 'bg-[#E7F8F3] text-[#008069] dark:bg-[#1E3B37] dark:text-[#52D9BA]',
  },
];

const SUB_HUB_ITEMS: HubItem[] = [
  {
    id: 'dashboard',
    title: 'Home',
    desc: 'Monthly & yearly burn',
    icon: Home,
    tint: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
  {
    id: 'subscriptions',
    title: 'My Plans',
    desc: 'Add, pause & mark renewed',
    icon: CreditCard,
    tint: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  },
  {
    id: 'upcoming',
    title: 'Upcoming',
    desc: 'Bills due very soon',
    icon: CalendarClock,
    tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  },
  {
    id: 'calendar',
    title: 'Calendar',
    desc: 'Dates & Google Calendar sync',
    icon: CalendarDays,
    tint: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    desc: 'Category & cycle charts',
    icon: BarChart3,
    tint: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  },
  {
    id: 'telegram',
    title: 'Telegram Bot',
    desc: '2-way chat & reminders',
    icon: Send,
    tint: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
  },
  {
    id: 'notifications',
    title: 'Alert History',
    desc: 'Sent messages & queue',
    icon: History,
    tint: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  {
    id: 'ai',
    title: 'Smart Chat',
    desc: 'WhatsApp-style plan Q&A',
    icon: MessageSquareText,
    tint: 'bg-[#E7F8F3] text-[#008069] dark:bg-[#1E3B37] dark:text-[#52D9BA]',
  },
];

export function MobileFeatureHub({
  open,
  activeTab,
  onClose,
  onNavigate,
  onAddExpense,
  onAddSubscription,
  onOpenAffordability,
  onLogout,
  privacyBlur,
  onTogglePrivacy,
  darkMode,
  onToggleDarkMode,
  isOwnerAdmin = false,
}: MobileHubProps) {
  const go = (tab: string) => {
    onNavigate(tab);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="All YaadRakho features"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-h-[90dvh] w-full rounded-t-3xl bg-[#F6F8FB] dark:bg-[#0B1120] border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drag Handle & Header */}
            <div className="bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-4 pt-2.5 pb-3 shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <YaadRakhoWordmark
                    iconClassName="w-7 h-7"
                    textClassName="text-base font-extrabold tracking-tight text-slate-900 dark:text-white"
                  />
                  <span className="text-[11px] font-semibold text-slate-400">· All Features</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close features menu"
                  className="interactive-press p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Feature Cards */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {/* Quick Actions */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddExpense();
                  }}
                  className="interactive-press flex flex-col items-center gap-1.5 rounded-2xl bg-blue-600 text-white p-3 shadow-xs"
                >
                  <Plus className="w-5 h-5" />
                  <span className="text-[11px] font-bold">Add Expense</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddSubscription();
                  }}
                  className="interactive-press flex flex-col items-center gap-1.5 rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white p-3 shadow-xs"
                >
                  <CreditCard className="w-5 h-5" />
                  <span className="text-[11px] font-bold">Add Plan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAffordability();
                  }}
                  className="interactive-press flex flex-col items-center gap-1.5 rounded-2xl bg-emerald-600 text-white p-3 shadow-xs"
                >
                  <ShoppingBag className="w-5 h-5" />
                  <span className="text-[11px] font-bold">Can I Buy?</span>
                </button>
              </div>

              {/* Quick Controls — cleanly moved out of the phone top header */}
              <section className="space-y-2">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-0.5">
                  Quick Controls
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={onTogglePrivacy}
                    className={`interactive-press flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center transition-colors ${
                      privacyBlur
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {privacyBlur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span className="text-[10.5px] font-bold leading-tight">
                      {privacyBlur ? 'Amounts Hidden' : 'Hide Amounts'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDarkMode}
                    className="interactive-press flex flex-col items-center gap-1 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 p-2.5 text-center"
                  >
                    {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
                    <span className="text-[10.5px] font-bold leading-tight">
                      {darkMode ? 'Light Mode' : 'Dark Mode'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => go('settings')}
                    className="interactive-press flex flex-col items-center gap-1 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 p-2.5 text-center"
                  >
                    <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-[10.5px] font-bold leading-tight">Bolta Voice</span>
                  </button>
                </div>
                <div className="empty:hidden pt-0.5">
                  <PWAInstallButton />
                </div>
              </section>

              {/* Expense Tracker Section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Expense Tracker
                  </h2>
                  <span className="text-[10.5px] font-medium text-slate-400">Daily money &amp; budgets</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {EXPENSE_HUB_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go(item.id)}
                        className={`interactive-press flex items-start gap-2.5 rounded-2xl p-3 text-left border transition-colors ${
                          active
                            ? 'bg-blue-50/90 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tint}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Subscription Tracker Section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Subscription Tracker
                  </h2>
                  <span className="text-[10.5px] font-medium text-slate-400">Recurring bills &amp; alerts</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {SUB_HUB_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go(item.id)}
                        className={`interactive-press flex items-start gap-2.5 rounded-2xl p-3 text-left border transition-colors ${
                          active
                            ? 'bg-blue-50/90 dark:bg-blue-950/50 border-blue-300 dark:border-blue-700'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tint}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Settings, Sounds & Account */}
              <div className="space-y-2 pb-3">
                {isOwnerAdmin && (
                  <button
                    type="button"
                    onClick={() => go('admin')}
                    className="interactive-press w-full flex items-center justify-between gap-3 rounded-2xl bg-slate-900 dark:bg-blue-600/20 border border-slate-800 dark:border-blue-500/40 p-3.5 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">
                          Owner Admin Console
                        </p>
                        <p className="text-[10.5px] text-slate-300">
                          Users, global ledgers, Telegram broadcast &amp; DB tools
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => go('settings')}
                  className="interactive-press w-full flex items-center justify-between gap-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Settings, Bolta Voice &amp; Sounds
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Hindi voice modes, coin effects, theme &amp; CSV export
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="interactive-press w-full flex items-center justify-center gap-2 rounded-2xl border border-red-200/80 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 py-3 text-xs font-bold text-red-600 dark:text-red-400"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function MobileQuickAddSheet({
  open,
  onClose,
  onAddExpense,
  onImportExpenses,
  onAddSubscription,
  onOpenAffordability,
  onOpenAllFeatures,
}: {
  open: boolean;
  onClose: () => void;
  onAddExpense: () => void;
  onImportExpenses?: () => void;
  onAddSubscription: () => void;
  onOpenAffordability: () => void;
  onOpenAllFeatures: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Quick add menu"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 pt-2.5 pb-6 shadow-2xl space-y-2.5"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-2" />
            <div className="flex items-center justify-between px-1 pb-1">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                What would you like to do?
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick add"
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAddExpense();
              }}
              className="interactive-press w-full flex items-center gap-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70 p-3.5 text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Add Expense</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Log food, shopping, travel or bills with live budget update
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
            </button>

            {onImportExpenses && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onImportExpenses();
                }}
                className="interactive-press w-full flex items-center gap-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 p-3.5 text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Import UPI SMS / CSV</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Bulk-import bank SMS alerts or CSV statement rows
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-indigo-600 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onAddSubscription();
              }}
              className="interactive-press w-full flex items-center gap-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5 text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Add Subscription</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Track Netflix, Spotify, cloud plans &amp; renewal alerts
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAffordability();
              }}
              className="interactive-press w-full flex items-center gap-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/70 p-3.5 text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Can I Afford It?</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Check safely before spending any amount
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAllFeatures();
              }}
              className="interactive-press w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LayoutGrid className="w-4 h-4" />
              Browse All Features
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
