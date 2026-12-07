import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// In-memory OAuth access tokens ONLY — kept strictly separate per integration
let cachedCalendarToken: string | null = null;
let cachedGmailToken: string | null = null;
let cachedWorkspaceToken: string | null = null;
let isSigningIn = false;

export interface OAuthConnectOutcome {
  user: User | null;
  accessToken: string | null;
  idToken: string | null;
  cancelled: boolean;
  errorMessage?: string;
}

export function getCalendarAccessToken(): string | null {
  return cachedCalendarToken;
}

export function getGmailAccessToken(): string | null {
  return cachedGmailToken;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearCalendarAccessToken(): void {
  cachedCalendarToken = null;
}

export function clearGmailAccessToken(): void {
  cachedGmailToken = null;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceToken = null;
}

export function clearAllGoogleIntegrationTokens(): void {
  cachedCalendarToken = null;
  cachedGmailToken = null;
  cachedWorkspaceToken = null;
}

function buildProvider(scopes: string[]): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const s of scopes) {
    provider.addScope(s);
  }
  provider.setCustomParameters({
    prompt: 'select_account',
    include_granted_scopes: 'false',
  });
  return provider;
}

async function runScopedPopup(
  scopes: string[],
  target: 'basic' | 'calendar' | 'gmail' | 'workspace'
): Promise<OAuthConnectOutcome> {
  if (isSigningIn) {
    return {
      user: auth.currentUser,
      accessToken: null,
      idToken: null,
      cancelled: true,
    };
  }
  try {
    isSigningIn = true;
    const provider = buildProvider(scopes);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken ?? null;
    const idToken = await result.user.getIdToken();

    if (target === 'calendar' && accessToken) {
      cachedCalendarToken = accessToken;
    } else if (target === 'gmail' && accessToken) {
      cachedGmailToken = accessToken;
    } else if (target === 'workspace' && accessToken) {
      cachedWorkspaceToken = accessToken;
    }

    return {
      user: result.user,
      accessToken,
      idToken,
      cancelled: false,
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        user: auth.currentUser,
        accessToken: null,
        idToken: null,
        cancelled: true,
        errorMessage: 'Google popup was closed before completing. Please try again.',
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        user: auth.currentUser,
        accessToken: null,
        idToken: null,
        cancelled: true,
        errorMessage:
          'Your browser blocked the Google popup. Please allow popups for this page and try again.',
      };
    }
    return {
      user: auth.currentUser,
      accessToken: null,
      idToken: null,
      cancelled: true,
      errorMessage: err instanceof Error ? err.message : 'Google connection failed.',
    };
  } finally {
    isSigningIn = false;
  }
}

export async function verifyGoogleForMigration(): Promise<OAuthConnectOutcome> {
  return runScopedPopup([], 'basic');
}

export async function connectGoogleCalendar(): Promise<OAuthConnectOutcome> {
  return runScopedPopup(['https://www.googleapis.com/auth/calendar.readonly'], 'calendar');
}

export async function connectGoogleGmail(): Promise<OAuthConnectOutcome> {
  return runScopedPopup(['https://www.googleapis.com/auth/gmail.readonly'], 'gmail');
}

export async function connectGoogleWorkspaceExtras(): Promise<OAuthConnectOutcome> {
  return runScopedPopup(
    [
      'https://www.googleapis.com/auth/tasks',
      'https://www.googleapis.com/auth/spreadsheets.readonly',
      'https://www.googleapis.com/auth/documents.readonly',
    ],
    'workspace'
  );
}

export async function disconnectAllGooglePopupAuth(): Promise<void> {
  clearAllGoogleIntegrationTokens();
  await signOut(auth).catch(() => {});
}
