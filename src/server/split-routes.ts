import type { Express } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, ensureExtendedSchema } from '../db/index.ts';
import {
  expenseSplits,
  splitParticipants,
  telegramConnections,
  users,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { formatCurrencyFromPaise, formatReadableShortDate } from '../shared/calculations.ts';
import type {
  ExpenseSplitItem,
  SplitParticipantItem,
  SplitsSummary,
} from '../shared/types.ts';
import { createExpenseRecord } from './expense-engine.ts';
import { logNotification, sendTelegramMessage } from './telegram.ts';
import { getOrCreateUser } from './users-repo.ts';

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeOptionalVpa(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!UPI_VPA_REGEX.test(trimmed)) return null;
  return trimmed;
}

function buildSafeUpiPayLink(params: {
  pa: string;
  pn: string;
  amountPaise: number;
  note: string;
}): string | null {
  if (!UPI_VPA_REGEX.test(params.pa)) return null;
  const qs = new URLSearchParams({
    pa: params.pa,
    pn: params.pn.slice(0, 60),
    am: (params.amountPaise / 100).toFixed(2),
    cu: 'INR',
    tn: params.note.slice(0, 80),
  });
  return `upi://pay?${qs.toString()}`;
}

const createSplitSchema = z.object({
  title: z.string().trim().min(1, 'Split title is required').max(120),
  category: z.string().trim().min(1).max(60).default('Food & Dining'),
  totalAmountPaise: z.number().int().min(100, 'Total must be at least ₹1').max(1_000_000_000),
  mySharePaise: z.number().int().min(0).max(1_000_000_000),
  paidByMe: z.boolean().default(true),
  splitDate: z.string().regex(DATE_ONLY_REGEX, 'Date must be YYYY-MM-DD'),
  notes: z.string().trim().max(500).nullable().optional(),
  logMyShare: z.boolean().default(true),
  participants: z
    .array(
      z.object({
        friendName: z.string().trim().min(1, 'Friend name is required').max(80),
        sharePaise: z.number().int().min(100, 'Participant share must be at least ₹1').max(1_000_000_000),
        friendUpiId: z
          .string()
          .trim()
          .max(100)
          .nullable()
          .optional()
          .refine((val) => !val || UPI_VPA_REGEX.test(val), {
            message: 'Enter a valid UPI ID like friend@okaxis',
          }),
      }),
    )
    .min(1, 'Add at least one friend to split with')
    .max(30),
});

const updateUpiSchema = z.object({
  upiId: z
    .string()
    .trim()
    .max(100)
    .nullable()
    .optional()
    .refine((val) => !val || UPI_VPA_REGEX.test(val), {
      message: 'Enter a valid UPI ID like yourname@okaxis',
    }),
});

async function resolveUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? '',
    fullName: typeof decoded.name === 'string' ? decoded.name : undefined,
    photoUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
  });
}

function mapParticipant(r: typeof splitParticipants.$inferSelect): SplitParticipantItem {
  return {
    id: r.id,
    splitId: r.splitId,
    friendName: r.friendName,
    friendUpiId: r.friendUpiId ?? null,
    sharePaise: r.sharePaise,
    status: r.status === 'settled' ? 'settled' : 'pending',
    settledAt: r.settledAt ? r.settledAt.toISOString() : null,
    lastRemindedAt: r.lastRemindedAt ? r.lastRemindedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function fetchUserSplitsBundle(userId: number): Promise<{
  splits: ExpenseSplitItem[];
  summary: SplitsSummary;
}> {
  await ensureExtendedSchema();
  const splitRows = await db
    .select()
    .from(expenseSplits)
    .where(eq(expenseSplits.userId, userId))
    .orderBy(desc(expenseSplits.splitDate), desc(expenseSplits.id));

  if (splitRows.length === 0) {
    return {
      splits: [],
      summary: {
        totalOwedToYouPaise: 0,
        totalYouOwePaise: 0,
        netBalancePaise: 0,
        openSplitsCount: 0,
        openParticipantsCount: 0,
      },
    };
  }

  const splitIds = splitRows.map((s) => s.id);
  const participantRows = await db
    .select()
    .from(splitParticipants)
    .where(and(eq(splitParticipants.userId, userId), inArray(splitParticipants.splitId, splitIds)));

  const bySplit = new Map<number, SplitParticipantItem[]>();
  for (const p of participantRows) {
    const arr = bySplit.get(p.splitId) ?? [];
    arr.push(mapParticipant(p));
    bySplit.set(p.splitId, arr);
  }

  let totalOwedToYouPaise = 0;
  let totalYouOwePaise = 0;
  let openSplitsCount = 0;
  let openParticipantsCount = 0;

  const splits: ExpenseSplitItem[] = splitRows.map((s) => {
    const parts = bySplit.get(s.id) ?? [];
    const pendingParts = parts.filter((p) => p.status === 'pending');
    if (pendingParts.length > 0) {
      openSplitsCount += 1;
      openParticipantsCount += pendingParts.length;
      for (const p of pendingParts) {
        if (s.paidByMe) {
          totalOwedToYouPaise += p.sharePaise;
        } else {
          totalYouOwePaise += p.sharePaise;
        }
      }
    }

    return {
      id: s.id,
      userId: s.userId,
      title: s.title,
      category: s.category,
      totalAmountPaise: s.totalAmountPaise,
      mySharePaise: s.mySharePaise,
      paidByMe: s.paidByMe,
      splitDate: s.splitDate,
      notes: s.notes ?? null,
      expenseId: s.expenseId ?? null,
      status: s.status === 'settled' ? 'settled' : 'open',
      participants: parts,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    };
  });

  return {
    splits,
    summary: {
      totalOwedToYouPaise,
      totalYouOwePaise,
      netBalancePaise: totalOwedToYouPaise - totalYouOwePaise,
      openSplitsCount,
      openParticipantsCount,
    },
  };
}

export function registerSplitRoutes(app: Express) {
  app.get('/api/splits', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const user = await resolveUser(req);
      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({
        ...bundle,
        upiId: user.upiId ?? null,
      });
    } catch (err) {
      console.error('GET /api/splits error:', err);
      res.status(500).json({ error: 'Failed to load bill splits.' });
    }
  });

  app.patch('/api/splits/upi-id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const parsed = updateUpiSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid UPI ID format.' });
        return;
      }

      const user = await resolveUser(req);
      const cleanUpi = sanitizeOptionalVpa(parsed.data.upiId ?? null);

      await db
        .update(users)
        .set({ upiId: cleanUpi, updatedAt: new Date() })
        .where(eq(users.id, user.id));

      res.json({ ok: true, upiId: cleanUpi });
    } catch (err) {
      console.error('PATCH /api/splits/upi-id error:', err);
      res.status(500).json({ error: 'Failed to save UPI ID.' });
    }
  });

  app.post('/api/splits', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const parsed = createSplitSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid split details.' });
        return;
      }

      const user = await resolveUser(req);
      const d = parsed.data;

      let linkedExpenseId: number | null = null;
      let expenseLogged = false;
      if (d.logMyShare && d.mySharePaise >= 100) {
        const expRes = await createExpenseRecord({
          userId: user.id,
          title: `${d.title} (my share)`,
          amountPaise: d.mySharePaise,
          category: d.category,
          paymentMethod: 'UPI',
          expenseDate: d.splitDate,
          notes: d.notes
            ? `${d.notes} · Split with ${d.participants.map((p) => p.friendName).join(', ')}`
            : `Split with ${d.participants.map((p) => p.friendName).join(', ')}`,
          source: 'web',
        });
        linkedExpenseId = expRes.expense.id;
        expenseLogged = true;
      }

      const [createdSplit] = await db
        .insert(expenseSplits)
        .values({
          userId: user.id,
          title: d.title,
          category: d.category,
          totalAmountPaise: d.totalAmountPaise,
          mySharePaise: d.mySharePaise,
          paidByMe: d.paidByMe,
          splitDate: d.splitDate,
          notes: d.notes ?? null,
          expenseId: linkedExpenseId,
          status: 'open',
        })
        .returning();

      await db.insert(splitParticipants).values(
        d.participants.map((p) => ({
          splitId: createdSplit.id,
          userId: user.id,
          friendName: p.friendName,
          friendUpiId: sanitizeOptionalVpa(p.friendUpiId ?? null),
          sharePaise: p.sharePaise,
          status: 'pending',
        })),
      );

      const bundle = await fetchUserSplitsBundle(user.id);
      const createdItem = bundle.splits.find((s) => s.id === createdSplit.id) ?? null;

      res.status(201).json({
        split: createdItem,
        splits: bundle.splits,
        summary: bundle.summary,
        expenseLogged,
      });
    } catch (err) {
      console.error('POST /api/splits error:', err);
      res.status(500).json({ error: 'Failed to create bill split.' });
    }
  });

  app.post('/api/splits/:splitId/participants/:participantId/settle', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params['splitId']);
      const participantId = Number(req.params['participantId']);
      if (!Number.isInteger(splitId) || splitId <= 0 || !Number.isInteger(participantId) || participantId <= 0) {
        res.status(400).json({ error: 'Invalid split or participant ID.' });
        return;
      }

      const user = await resolveUser(req);
      const [participant] = await db
        .select()
        .from(splitParticipants)
        .where(
          and(
            eq(splitParticipants.id, participantId),
            eq(splitParticipants.splitId, splitId),
            eq(splitParticipants.userId, user.id),
          ),
        )
        .limit(1);

      if (!participant) {
        res.status(404).json({ error: 'Split participant not found.' });
        return;
      }

      const nextStatus = participant.status === 'settled' ? 'pending' : 'settled';
      await db
        .update(splitParticipants)
        .set({
          status: nextStatus,
          settledAt: nextStatus === 'settled' ? new Date() : null,
        })
        .where(
          and(
            eq(splitParticipants.id, participantId),
            eq(splitParticipants.splitId, splitId),
            eq(splitParticipants.userId, user.id),
          ),
        );

      const siblings = await db
        .select({ status: splitParticipants.status })
        .from(splitParticipants)
        .where(and(eq(splitParticipants.splitId, splitId), eq(splitParticipants.userId, user.id)));

      const allSettled = siblings.length > 0 && siblings.every((s) => s.status === 'settled');
      await db
        .update(expenseSplits)
        .set({
          status: allSettled ? 'settled' : 'open',
          updatedAt: new Date(),
        })
        .where(and(eq(expenseSplits.id, splitId), eq(expenseSplits.userId, user.id)));

      const bundle = await fetchUserSplitsBundle(user.id);
      const split = bundle.splits.find((s) => s.id === splitId) ?? null;

      res.json({ ok: true, split, splits: bundle.splits, summary: bundle.summary });
    } catch (err) {
      console.error('POST /api/splits/:splitId/participants/:participantId/settle error:', err);
      res.status(500).json({ error: 'Failed to update settlement status.' });
    }
  });

  app.post('/api/splits/:splitId/participants/:participantId/remind', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params['splitId']);
      const participantId = Number(req.params['participantId']);
      if (!Number.isInteger(splitId) || splitId <= 0 || !Number.isInteger(participantId) || participantId <= 0) {
        res.status(400).json({ error: 'Invalid split or participant ID.' });
        return;
      }

      const user = await resolveUser(req);
      const [split] = await db
        .select()
        .from(expenseSplits)
        .where(and(eq(expenseSplits.id, splitId), eq(expenseSplits.userId, user.id)))
        .limit(1);

      if (!split) {
        res.status(404).json({ error: 'Split not found.' });
        return;
      }

      const [participant] = await db
        .select()
        .from(splitParticipants)
        .where(
          and(
            eq(splitParticipants.id, participantId),
            eq(splitParticipants.splitId, splitId),
            eq(splitParticipants.userId, user.id),
          ),
        )
        .limit(1);

      if (!participant) {
        res.status(404).json({ error: 'Split participant not found.' });
        return;
      }

      const [conn] = await db
        .select()
        .from(telegramConnections)
        .where(
          and(
            eq(telegramConnections.userId, user.id),
            eq(telegramConnections.connectionStatus, 'connected'),
          ),
        )
        .limit(1);

      if (!conn) {
        res.status(400).json({
          error: 'Connect your Telegram bot first to send split settle reminders.',
        });
        return;
      }

      const amtText = formatCurrencyFromPaise(participant.sharePaise, user.preferredCurrency || 'INR');
      const dateText = formatReadableShortDate(split.splitDate);
      const targetVpa = split.paidByMe ? user.upiId : participant.friendUpiId;
      const payeeName = split.paidByMe ? user.fullName : participant.friendName;
      const upiUri = targetVpa
        ? buildSafeUpiPayLink({
            pa: targetVpa,
            pn: payeeName || 'YaadRakho',
            amountPaise: participant.sharePaise,
            note: `${split.title} split`,
          })
        : null;

      const forwardCopyText = split.paidByMe
        ? [
            `Hi ${participant.friendName}! Friendly reminder for "${split.title}" (${dateText}): your share is ${amtText}.`,
            ...(user.upiId ? [`UPI ID: ${user.upiId}`] : []),
            ...(upiUri ? [`Pay link: ${upiUri}`] : []),
          ].join('\n')
        : `Reminder: Pay ${amtText} to ${participant.friendName} for "${split.title}" (${dateText}).${
            upiUri ? `\nUPI Link: ${upiUri}` : ''
          }`;

      const telegramText = [
        split.paidByMe ? '💸 Bill Split Settle Reminder' : '🤝 Pending Split Payment Reminder',
        '',
        split.paidByMe
          ? `${participant.friendName} owes you ${amtText} for "${split.title}" (${dateText}).`
          : `You owe ${participant.friendName} ${amtText} for "${split.title}" (${dateText}).`,
        '',
        ...(targetVpa ? [`UPI ID: ${targetVpa}`] : ['Tip: Add your UPI ID in Split Tracker to include a 1-tap pay link.']),
        ...(upiUri ? [`UPI Pay Link: ${upiUri}`] : []),
        '',
        'Forward this text to settle quickly:',
        forwardCopyText,
      ].join('\n');

      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: telegramText,
      });

      await logNotification({
        userId: user.id,
        subscriptionName: split.title,
        notificationType: 'split_reminder',
        message: telegramText,
        deliveryStatus: delivery.ok ? 'sent' : 'failed',
        errorMessage: delivery.error ?? null,
        isDemo: false,
      });

      if (!delivery.ok) {
        res.status(delivery.notConfigured ? 503 : 400).json({
          error: delivery.error || 'Could not send Telegram reminder.',
        });
        return;
      }

      const now = new Date();
      await db
        .update(splitParticipants)
        .set({ lastRemindedAt: now })
        .where(and(eq(splitParticipants.id, participantId), eq(splitParticipants.userId, user.id)));

      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({
        ok: true,
        lastRemindedAt: now.toISOString(),
        reminderText: forwardCopyText,
        splits: bundle.splits,
        summary: bundle.summary,
      });
    } catch (err) {
      console.error('POST /api/splits/:splitId/participants/:participantId/remind error:', err);
      res.status(500).json({ error: 'Failed to send split reminder.' });
    }
  });

  app.delete('/api/splits/:splitId', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params['splitId']);
      if (!Number.isInteger(splitId) || splitId <= 0) {
        res.status(400).json({ error: 'Invalid split ID.' });
        return;
      }

      const user = await resolveUser(req);
      const [deleted] = await db
        .delete(expenseSplits)
        .where(and(eq(expenseSplits.id, splitId), eq(expenseSplits.userId, user.id)))
        .returning({ id: expenseSplits.id });

      if (!deleted) {
        res.status(404).json({ error: 'Split not found.' });
        return;
      }

      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({ ok: true, splits: bundle.splits, summary: bundle.summary });
    } catch (err) {
      console.error('DELETE /api/splits/:splitId error:', err);
      res.status(500).json({ error: 'Failed to delete split.' });
    }
  });
}
