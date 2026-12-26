import React, { useMemo, useState } from 'react';
import { PiggyBank, ShoppingBag, Wallet } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { ExpenseDashboardSummary } from '../shared/types.ts';
import {
  SmartChatShell,
  createChatMessage,
  type SmartChatMessage,
  type SmartInsightCard,
} from '../components/SmartChatShell.tsx';

const WELCOME_BUTTONS = [
  'How much can I safely spend right now?',
  'Show my budget & shortfall status',
  'How much did I spend today?',
  'Predict my month-end spending',
];

const SUGGESTED_EXPENSE_QUESTIONS = [
  'How much can I safely spend right now?',
  'Can I afford 1500 headphones?',
  'How much did I spend today?',
  'Show my budget & shortfall status',
  'Which category did I spend the most on?',
  'Predict my month-end spending',
  'What are my biggest expenses?',
  'Show my spending by payment method',
  'How can I reduce my expenses this month?',
  'Compare this week vs last week',
];

function getFollowUpButtons(question: string): string[] {
  const q = question.toLowerCase();
  if (q.includes('afford') || q.includes('buy')) {
    return ['Show my budget & shortfall status', 'Predict my month-end spending'];
  }
  if (q.includes('category') || q.includes('biggest')) {
    return ['How can I reduce my expenses this month?', 'Show my spending by payment method'];
  }
  if (q.includes('today') || q.includes('week')) {
    return ['How much can I safely spend right now?', 'Compare this week vs last week'];
  }
  return ['Which category did I spend the most on?', 'Can I afford 1500 headphones?'];
}

export function ExpenseAssistantView({
  summary,
  onOpenAffordability,
  onNavigate,
}: {
  summary: ExpenseDashboardSummary;
  onOpenAffordability: () => void;
  onNavigate: (tab: string) => void;
}) {
  const [messages, setMessages] = useState<SmartChatMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const insights = useMemo<SmartInsightCard[]>(() => {
    const cur = summary.currency;
    const topCat = summary.categoryBreakdown.find((c) => c.spentPaise > 0) ?? null;

    const healthCard: SmartInsightCard =
      summary.monthlyBudgetPaise === 0
        ? {
            type: 'Budget Setup',
            title: 'Set a monthly budget',
            detail: 'Configure a budget in Budget Planner to unlock Safe-to-Spend, shortfall warnings, and daily limits.',
            tone: 'default',
            prompt: 'Show my budget & shortfall status',
          }
        : summary.safeToSpendPaise < 0
          ? {
              type: 'Shortfall Alert',
              title: `Shortfall: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
              detail: `Upcoming reserved bills (${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}) exceed your remaining budget (${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}).`,
              tone: 'danger',
              prompt: 'Show my budget & shortfall status',
            }
          : {
              type: 'Safe to Spend',
              title: `${formatCurrencyFromPaise(summary.safeToSpendPaise, cur)} available safely`,
              detail: `Keep daily spending within ${formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur)}/day for the next ${summary.remainingDaysInclusive} day(s).`,
              tone: 'success',
              prompt: 'How much can I safely spend right now?',
            };

    const categoryCard: SmartInsightCard = topCat
      ? {
          type: 'Top Category',
          title: `${topCat.category}: ${formatCurrencyFromPaise(topCat.spentPaise, cur)}`,
          detail:
            topCat.budgetPaise !== null
              ? `Using ${topCat.percentUsed ?? 0}% of your ${formatCurrencyFromPaise(topCat.budgetPaise, cur)} category limit.`
              : 'Add a category limit inside Budget Planner to get automatic 70/80/90/100% warnings.',
          tone: topCat.percentUsed !== null && topCat.percentUsed >= 85 ? 'danger' : 'default',
          prompt: 'Which category did I spend the most on?',
        }
      : {
          type: 'Category Spend',
          title: 'No category spending yet',
          detail: 'Log your first expense to see live category breakdowns and savings suggestions.',
          tone: 'default',
          prompt: 'How much did I spend today?',
        };

    const forecastCard: SmartInsightCard =
      summary.projectedOverspendingPaise > 0
        ? {
            type: 'Month-End Forecast',
            title: `Projected overspend: ${formatCurrencyFromPaise(summary.projectedOverspendingPaise, cur)}`,
            detail: `Month-end estimate is ${formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}. Target ${formatCurrencyFromPaise(summary.recommendedDailyToStayInBudgetPaise, cur)}/day to stay on track.`,
            tone: 'danger',
            prompt: 'Predict my month-end spending',
          }
        : {
            type: 'Month-End Forecast',
            title: `Projected total: ${formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}`,
            detail:
              summary.monthlyBudgetPaise > 0
                ? 'On pace to finish within your monthly budget based on your current daily average.'
                : 'Based on your average daily variable spend plus upcoming reserved bills.',
            tone: 'default',
            prompt: 'Predict my month-end spending',
          };

    return [healthCard, categoryCard, forecastCard];
  }, [summary]);

  const sendQuestion = async (question: string) => {
    const clean = question.trim();
    if (!clean || loading) return;

    setMessages((prev) => [...prev, createChatMessage('user', clean)]);
    setLoading(true);

    try {
      const res = await authFetch('/api/expenses/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question: clean }),
      });
      const data = (await res.json()) as {
        answer?: string;
        error?: string;
      };
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          createChatMessage('assistant', data.error || 'Could not compute an answer right now.', {
            error: true,
          }),
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          createChatMessage('assistant', data.answer || 'No matching details found.', {
            quickReplies: getFollowUpButtons(clean),
          }),
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        createChatMessage('assistant', err instanceof Error ? err.message : 'Network error.', {
          error: true,
        }),
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SmartChatShell
      title="Expense Smart Assistant"
      subtitle="Live budget & Safe-to-Spend calculator"
      avatarIcon={Wallet}
      welcomeTitle="Hi! I am your Expense Assistant"
      welcomeBody="Ask anything about your Safe-to-Spend balance, affordability checks, daily spending, categories, or month-end forecast. Every answer is computed live from your saved expenses and budget — tap a quick button below or type your question."
      welcomeButtons={WELCOME_BUTTONS}
      suggestedPrompts={SUGGESTED_EXPENSE_QUESTIONS}
      placeholder='Message Expense Assistant... e.g. "Can I buy 1500 shoes?"'
      messages={messages}
      loading={loading}
      onSend={(q) => void sendQuestion(q)}
      onClear={() => setMessages([])}
      insights={insights}
      insightsHeading="Expense Insights"
      headerActions={[
        {
          label: 'Can I Afford It?',
          icon: ShoppingBag,
          onClick: onOpenAffordability,
          variant: 'accent',
        },
        {
          label: 'Budget Planner',
          icon: PiggyBank,
          onClick: () => onNavigate('exp-budget'),
          variant: 'neutral',
        },
      ]}
    />
  );
}
