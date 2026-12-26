import React, { useMemo, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  SmartChatShell,
  createChatMessage,
  type SmartChatMessage,
  type SmartInsightCard,
} from '../components/SmartChatShell.tsx';

const WELCOME_BUTTONS = [
  'How much am I spending every month?',
  'What renews next week?',
  'Which subscription is the most expensive?',
  'Show my category breakdown',
];

const SUGGESTED_QUESTIONS = [
  'How much am I spending every month?',
  'Which subscription is the most expensive?',
  'What renews next week?',
  'How can I reduce my subscription expenses?',
  'Show my category breakdown',
  'What will I pay next month?',
  'How much can I save by cancelling my top two plans?',
  'Show my paused subscriptions',
];

function getFollowUpButtons(question: string): string[] {
  const q = question.toLowerCase();
  if (q.includes('expensive') || q.includes('save')) {
    return ['How much can I save by cancelling my top two plans?', 'How can I reduce my subscription expenses?'];
  }
  if (q.includes('renew') || q.includes('next')) {
    return ['What will I pay next month?', 'Show my paused subscriptions'];
  }
  return ['Which subscription is the most expensive?', 'What renews next week?'];
}

export function AiAssistantView({
  insights,
}: {
  insights: Array<{ title: string; detail: string; type: 'spend' | 'category' | 'overlap' | 'savings' }>;
}) {
  const [messages, setMessages] = useState<SmartChatMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const mappedInsights = useMemo<SmartInsightCard[]>(() => {
    return insights.map((ins) => ({
      type: `${ins.type} insight`,
      title: ins.title,
      detail: ins.detail,
      tone: ins.type === 'overlap' ? 'danger' : ins.type === 'savings' ? 'success' : 'default',
      prompt:
        ins.type === 'category'
          ? 'Show my category breakdown'
          : ins.type === 'savings'
            ? 'How can I reduce my subscription expenses?'
            : 'How much am I spending every month?',
    }));
  }, [insights]);

  const sendQuestion = async (question: string) => {
    const clean = question.trim();
    if (!clean || loading) return;

    setMessages((prev) => [...prev, createChatMessage('user', clean)]);
    setLoading(true);

    try {
      const res = await authFetch('/api/ai/ask', {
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
      title="Subscription Smart Assistant"
      subtitle="Live renewals & monthly burn calculator"
      avatarIcon={CreditCard}
      welcomeTitle="Hi! I am your Subscription Assistant"
      welcomeBody="Check your monthly burn, upcoming renewals, most expensive plans, category totals, or potential savings from pausing or cancelling subscriptions. Every answer is calculated live from your saved plans."
      welcomeButtons={WELCOME_BUTTONS}
      suggestedPrompts={SUGGESTED_QUESTIONS}
      placeholder='Message Subscription Assistant... e.g. "What renews next week?"'
      messages={messages}
      loading={loading}
      onSend={(q) => void sendQuestion(q)}
      onClear={() => setMessages([])}
      insights={mappedInsights}
      insightsHeading="Subscription Insights"
    />
  );
}
