import { eq } from 'drizzle-orm';
import { db, ensureExtendedSchema } from '../db/index.ts';
import { telegramConnections, users } from '../db/schema.ts';
import { DEFAULT_PRESET_DAYS, DEFAULT_REMINDER_TIME, DEFAULT_TIMEZONE } from '../shared/calculations.ts';
import { isOwnerAdminEmail } from '../shared/admin.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  fullName?: string;
  photoUrl?: string | null;
}) {
  try {
    await ensureExtendedSchema();
    const cleanEmail = params.email || '';
    const fallbackName = cleanEmail ? cleanEmail.split('@')[0] : 'YaadRakho User';
    const cleanName = params.fullName?.trim() || fallbackName;

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing[0]) {
      // Sync email/photo if changed while preserving user-edited profile name & prefs
      const [updated] = await db
        .update(users)
        .set({
          email: cleanEmail || existing[0].email,
          photoUrl: params.photoUrl ?? existing[0].photoUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        fullName: cleanName,
        email: cleanEmail,
        photoUrl: params.photoUrl ?? null,
        preferredCurrency: 'INR',
        timezone: DEFAULT_TIMEZONE,
        defaultReminderDays: DEFAULT_PRESET_DAYS,
        defaultReminderTime: DEFAULT_REMINDER_TIME,
        telegramConnected: false,
        telegramNotificationsEnabled: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to load your account profile.', { cause: error });
  }
}

export async function getUserProfileWithTelegram(userId: number) {
  try {
    await ensureExtendedSchema();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) return null;

    const [conn] = await db
      .select({
        telegramUsername: telegramConnections.telegramUsername,
        connectionStatus: telegramConnections.connectionStatus,
        connectedAt: telegramConnections.connectedAt,
      })
      .from(telegramConnections)
      .where(eq(telegramConnections.userId, userId))
      .limit(1);

    return {
      id: user.id,
      uid: user.uid,
      fullName: user.fullName,
      email: user.email,
      photoUrl: user.photoUrl,
      preferredCurrency: user.preferredCurrency,
      timezone: user.timezone,
      defaultReminderDays: user.defaultReminderDays,
      defaultReminderTime: user.defaultReminderTime,
      telegramConnected: user.telegramConnected && conn?.connectionStatus === 'connected',
      telegramNotificationsEnabled: user.telegramNotificationsEnabled,
      telegramUsername: conn?.connectionStatus === 'connected' ? conn.telegramUsername : null,
      telegramConnectedAt: conn?.connectionStatus === 'connected' ? conn.connectedAt.toISOString() : null,
      upiId: user.upiId ?? null,
      isAdmin: isOwnerAdminEmail(user.email),
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to fetch user profile:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}
