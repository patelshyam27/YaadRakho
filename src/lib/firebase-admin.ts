import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveProjectId(): string {
  const envId = process.env['FIREBASE_PROJECT_ID']?.trim().replace(/^["']|["']$/g, '');
  if (envId) return envId;

  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // ignore unreadable config file
  }

  return 'booming-method-w4flp';
}

function createAdminApp() {
  if (getApps().length) return getApp();

  const projectId = resolveProjectId();
  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();
  if (rawServiceAccount) {
    try {
      const sa = JSON.parse(rawServiceAccount) as ServiceAccount;
      return initializeApp({
        credential: cert(sa),
        projectId: sa.projectId || projectId,
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON (falling back to projectId):', err);
    }
  }

  return initializeApp({ projectId });
}

const adminApp = createAdminApp();
export const adminAuth = getAuth(adminApp);
