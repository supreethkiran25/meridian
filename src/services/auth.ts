import type { AuthSession } from '../types/finance.ts';
import { hashPasswordLocal, isValidEmail, sanitizeText } from '../utils/security.ts';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.ts';

const SESSION_KEY = 'meridian_auth_session_v2';
const LOCAL_USERS_KEY = 'meridian_local_users_v2';

interface LocalUserRecord {
  userId: string;
  email: string;
  fullName: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
}

function readLocalUsers(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? (JSON.parse(raw) as LocalUserRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalUsers(users: LocalUserRecord[]) {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDefaultLocalSession(): AuthSession {
  return {
    userId: 'workspace-local',
    email: 'local@meridian',
    fullName: 'Local Workspace',
    provider: isSupabaseConfigured ? 'supabase' : 'local',
    accountMode: 'real',
    authenticatedAt: Date.now(),
  };
}

export function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.userId ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession | null) {
  try {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export async function restoreSession(): Promise<AuthSession> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (data.session?.user) {
        const u = data.session.user;
        const session: AuthSession = {
          userId: u.id,
          email: u.email ?? '',
          fullName: String(u.user_metadata?.full_name ?? u.email ?? 'Meridian User'),
          provider: 'supabase',
          accountMode: 'real',
          authenticatedAt: Date.now(),
        };
        saveStoredSession(session);
        return session;
      }
    } catch {
      // Fallback to stored local session
    }
  }
  const stored = getStoredSession();
  if (stored) return stored;
  const fresh = getDefaultLocalSession();
  saveStoredSession(fresh);
  return fresh;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthSession> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? 'Invalid Supabase credentials.');
    }
    const session: AuthSession = {
      userId: data.user.id,
      email: data.user.email ?? cleanEmail,
      fullName: String(data.user.user_metadata?.full_name ?? cleanEmail),
      provider: 'supabase',
      accountMode: 'real',
      authenticatedAt: Date.now(),
    };
    saveStoredSession(session);
    return session;
  }

  const users = readLocalUsers();
  const match = users.find((u) => u.email === cleanEmail);
  if (!match) {
    throw new Error('No account found for this email. Create an account first.');
  }
  const candidateHash = await hashPasswordLocal(password, match.salt);
  if (candidateHash !== match.passwordHash) {
    throw new Error('Incorrect password.');
  }

  const session: AuthSession = {
    userId: match.userId,
    email: match.email,
    fullName: match.fullName,
    provider: 'local',
    accountMode: 'real',
    authenticatedAt: Date.now(),
  };
  saveStoredSession(session);
  return session;
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<AuthSession> {
  const cleanName = sanitizeText(fullName, 64);
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName) throw new Error('Enter your full name.');
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { full_name: cleanName } },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? 'Could not create Supabase account.');
    }
    const session: AuthSession = {
      userId: data.user.id,
      email: data.user.email ?? cleanEmail,
      fullName: cleanName,
      provider: 'supabase',
      accountMode: 'real',
      authenticatedAt: Date.now(),
    };
    saveStoredSession(session);
    return session;
  }

  const users = readLocalUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    throw new Error('An account with this email already exists. Sign in instead.');
  }
  const salt = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const passwordHash = await hashPasswordLocal(password, salt);
  const userId = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  users.push({
    userId,
    email: cleanEmail,
    fullName: cleanName,
    passwordHash,
    salt,
    createdAt: Date.now(),
  });
  writeLocalUsers(users);

  const session: AuthSession = {
    userId,
    email: cleanEmail,
    fullName: cleanName,
    provider: 'local',
    accountMode: 'real',
    authenticatedAt: Date.now(),
  };
  saveStoredSession(session);
  return session;
}

export async function signOutSession(): Promise<AuthSession> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.auth.signOut();
    } catch {
      // Ignore
    }
  }
  const local = getDefaultLocalSession();
  saveStoredSession(local);
  return local;
}
