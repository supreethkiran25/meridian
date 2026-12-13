import type { AuthSession } from '../types/finance.ts';
import { isValidEmail, sanitizeText } from '../utils/security.ts';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.ts';

const DEMO_SESSION_FLAG = 'meridian_demo_sandbox_active_v1';

export interface MfaFactorSummary {
  id: string;
  friendlyName: string;
  status: string;
  factorType: string;
}

export interface MfaEnrollResult {
  factorId: string;
  qrCodeSvg: string;
  secret: string;
}

export function clearDemoSandboxFlag(): void {
  try {
    localStorage.removeItem(DEMO_SESSION_FLAG);
  } catch {
    // Ignore
  }
}

export async function restoreSession(): Promise<AuthSession | null> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (data.session?.user) {
        clearDemoSandboxFlag();
        const u = data.session.user;
        let mfaEnabled = false;
        try {
          const factors = await sb.auth.mfa.listFactors();
          mfaEnabled = Boolean(
            factors.data?.totp?.some((f) => f.status === 'verified')
          );
        } catch {
          // Ignore MFA check if unsupported
        }

        const role = String(u.app_metadata?.role ?? u.user_metadata?.role ?? '');
        return {
          userId: u.id,
          email: u.email ?? '',
          fullName: String(u.user_metadata?.full_name ?? u.email ?? 'Meridian User'),
          provider: 'supabase',
          accountMode: 'real',
          emailVerified: Boolean(u.email_confirmed_at),
          mfaEnabled,
          isAdmin: role === 'admin',
          authenticatedAt: Date.now(),
        };
      }
    } catch {
      // Stay signed out if the session cannot be verified.
    }
  }

  return null;
}

export async function signInWithSupabase(
  email: string,
  password: string
): Promise<{ session: AuthSession | null; mfaRequiredFactorId?: string }> {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase Auth is not configured in .env (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
    );
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (password.length < 8) throw new Error('Password must be at least 8 characters.');

  const sb = getSupabaseClient()!;
  const { data, error } = await sb.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? 'Invalid login credentials.');
  }

  // Check if AAL2 MFA challenge is required
  try {
    const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.nextLevel === 'aal2' && aal.data?.currentLevel !== 'aal2') {
      const factors = await sb.auth.mfa.listFactors();
      const verifiedTotp = factors.data?.totp?.find((f) => f.status === 'verified');
      if (verifiedTotp) {
        return { session: null, mfaRequiredFactorId: verifiedTotp.id };
      }
    }
  } catch {
    // Continue if MFA not configured
  }

  clearDemoSandboxFlag();
  const role = String(data.user.app_metadata?.role ?? '');
  return {
    session: {
      userId: data.user.id,
      email: data.user.email ?? cleanEmail,
      fullName: String(data.user.user_metadata?.full_name ?? cleanEmail),
      provider: 'supabase',
      accountMode: 'real',
      emailVerified: Boolean(data.user.email_confirmed_at),
      mfaEnabled: false,
      isAdmin: role === 'admin',
      authenticatedAt: Date.now(),
    },
  };
}

export async function signUpWithSupabase(
  fullName: string,
  email: string,
  password: string
): Promise<{ needsEmailVerification: boolean; session: AuthSession | null }> {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase Auth is not configured in .env. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to register real accounts.'
    );
  }
  const cleanName = sanitizeText(fullName, 64);
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName) throw new Error('Enter your full name.');
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  const sb = getSupabaseClient()!;
  const { data, error } = await sb.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: { full_name: cleanName },
      emailRedirectTo:
        typeof window !== 'undefined' ? `${window.location.origin}/app/overview` : undefined,
    },
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? 'Account registration failed.');
  }

  if (!data.session) {
    return { needsEmailVerification: true, session: null };
  }

  clearDemoSandboxFlag();
  return {
    needsEmailVerification: false,
    session: {
      userId: data.user.id,
      email: data.user.email ?? cleanEmail,
      fullName: cleanName,
      provider: 'supabase',
      accountMode: 'real',
      emailVerified: Boolean(data.user.email_confirmed_at),
      mfaEnabled: false,
      isAdmin: false,
      authenticatedAt: Date.now(),
    },
  };
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Password reset requires Supabase Auth configuration in .env.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  const sb = getSupabaseClient()!;
  const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo:
      typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined,
  });
  if (error) throw new Error(error.message);
}

export async function resendVerificationEmail(email: string): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Email verification requires Supabase Auth configuration in .env.');
  }
  const sb = getSupabaseClient()!;
  const { error } = await sb.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
  if (error) throw new Error(error.message);
}

export async function updateSupabasePassword(newPassword: string): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Password update requires an active Supabase Auth session.');
  }
  if (newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters.');
  }
  const sb = getSupabaseClient()!;
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function listMfaFactors(): Promise<MfaFactorSummary[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) return [];
  return (data.totp ?? []).map((f) => ({
    id: f.id,
    friendlyName: f.friendly_name ?? 'Authenticator App',
    status: f.status,
    factorType: f.factor_type,
  }));
}

export async function enrollTotpMfa(friendlyName = 'Meridian Authenticator'): Promise<MfaEnrollResult> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('MFA enrollment requires Supabase Auth.');
  const { data, error } = await sb.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName,
  });
  if (error || !data) throw new Error(error?.message ?? 'Failed to enroll TOTP MFA.');
  return {
    factorId: data.id,
    qrCodeSvg: data.totp.qr_code,
    secret: data.totp.secret,
  };
}

export async function verifyTotpMfa(factorId: string, code: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('MFA verification requires Supabase Auth.');
  const challenge = await sb.auth.mfa.challenge({ factorId });
  if (challenge.error || !challenge.data) {
    throw new Error(challenge.error?.message ?? 'Could not initiate MFA challenge.');
  }
  const verify = await sb.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code: code.trim(),
  });
  if (verify.error) throw new Error(verify.error.message);
}

export async function signOutAll(): Promise<void> {
  clearDemoSandboxFlag();
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.auth.signOut();
    } catch {
      // Ignore
    }
  }
}
