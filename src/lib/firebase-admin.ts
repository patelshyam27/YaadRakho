import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function resolveProjectId(): string | undefined {
  if (process.env['FIREBASE_PROJECT_ID']) {
    return process.env['FIREBASE_PROJECT_ID'];
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      return parsed.projectId;
    }
  } catch {
    // ignore missing/unreadable config file in external environments
  }
  return undefined;
}

function createAdminApp() {
  if (getApps().length) return getApp();

  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_JSON'];
  if (rawServiceAccount) {
    try {
      const sa = JSON.parse(rawServiceAccount) as ServiceAccount;
      return initializeApp({
        credential: cert(sa),
        projectId: sa.projectId || resolveProjectId(),
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err);
    }
  }

  return initializeApp({
    projectId: resolveProjectId(),
  });
}

const adminApp = createAdminApp();
export const adminAuth = getAuth(adminApp);
