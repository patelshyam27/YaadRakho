export const OWNER_ADMIN_EMAIL = 'shyamweb27@gmail.com';

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}
