import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
  linkWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.owned',
] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Keep default Google Sign-In strictly to basic identity scopes so any user can log in
// without triggering Google's sensitive-scope verification wall.
// Calendar scopes are requested lazily only inside connectGoogleCalendar().
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Keep the Google Workspace OAuth access token strictly in memory (never localStorage/sessionStorage).
let cachedGoogleAccessToken: string | null = null;
let googleTokenExpiresAt: number | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedGoogleAccessToken = null;
    googleTokenExpiresAt = null;
  }
});

function storeGoogleCredentialToken(token: string | null | undefined) {
  if (token) {
    cachedGoogleAccessToken = token;
    // Google OAuth access tokens typically expire in ~1 hour; treat 55m as safe window.
    googleTokenExpiresAt = Date.now() + 55 * 60 * 1000;
  }
}

export function getGoogleCalendarAccessToken(): string | null {
  if (!cachedGoogleAccessToken) return null;
  if (googleTokenExpiresAt && Date.now() > googleTokenExpiresAt) {
    cachedGoogleAccessToken = null;
    googleTokenExpiresAt = null;
    return null;
  }
  return cachedGoogleAccessToken;
}

export function clearGoogleCalendarAccessToken(): void {
  cachedGoogleAccessToken = null;
  googleTokenExpiresAt = null;
}

export const signInWithGoogle = async () => {
  clearGoogleCalendarAccessToken();
  return signInWithPopup(auth, googleAuthProvider);
};

/**
 * Explicitly request / refresh a Google Calendar OAuth access token for the signed-in user.
 * Never alters the Firebase UID when the user is already signed in with Google.
 */
export async function connectGoogleCalendar(): Promise<string> {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_CALENDAR_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });

  const currentUser = auth.currentUser;
  let result;

  if (!currentUser) {
    result = await signInWithPopup(auth, provider);
  } else {
    const hasGoogleProvider = currentUser.providerData.some(
      (p) => p.providerId === 'google.com',
    );
    if (hasGoogleProvider) {
      result = await reauthenticateWithPopup(currentUser, provider);
    } else {
      try {
        result = await linkWithPopup(currentUser, provider);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('auth/provider-already-linked') || msg.includes('auth/credential-already-in-use')) {
          result = await reauthenticateWithPopup(currentUser, provider);
        } else {
          throw err;
        }
      }
    }
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Calendar permission was not granted. Please allow access and try again.');
  }
  storeGoogleCredentialToken(credential.accessToken);
  return credential.accessToken;
}

export const logOut = async () => {
  clearGoogleCalendarAccessToken();
  return signOut(auth);
};

export async function signInWithEmail(email: string, password: string) {
  clearGoogleCalendarAccessToken();
  return signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithEmail(fullName: string, email: string, password: string) {
  clearGoogleCalendarAccessToken();
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() });
  }
  return cred;
}

export async function requestPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
