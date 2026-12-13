import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck, ShieldAlert } from 'lucide-react';
import {
  sendPasswordReset,
  signInWithSupabase,
  signUpWithSupabase,
  updateSupabasePassword,
  verifyTotpMfa,
} from '../services/auth';
import { isSupabaseConfigured } from '../services/supabaseClient';
import type { AppRoute, AuthSession } from '../types/finance';

interface AuthScreenProps {
  mode: 'login' | 'reset-password';
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (session: AuthSession) => void;
}

type AuthTab = 'signin' | 'signup' | 'forgot';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  mode,
  onNavigate,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<AuthTab>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);

    try {
      if (mode === 'reset-password') {
        await updateSupabasePassword(newPassword);
        setNotice('Password updated. Sign in with your new credentials.');
        setNewPassword('');
        onNavigate('/login');
        return;
      }

      if (mfaFactorId) {
        await verifyTotpMfa(mfaFactorId, mfaCode);
        const result = await signInWithSupabase(email, password);
        if (result.session) {
          onAuthenticated(result.session);
          onNavigate('/app/overview');
        }
        return;
      }

      if (tab === 'forgot') {
        await sendPasswordReset(email);
        setNotice('Password reset instructions sent if this email is registered.');
        return;
      }

      if (tab === 'signup') {
        const res = await signUpWithSupabase(fullName, email, password);
        if (res.session) {
          onAuthenticated(res.session);
          onNavigate('/app/overview');
        } else if (res.needsEmailVerification) {
          setNotice(
            'Account created. Check your inbox to verify your email before signing in.'
          );
        }
        return;
      }

      const res = await signInWithSupabase(email, password);
      if (res.mfaRequiredFactorId) {
        setMfaFactorId(res.mfaRequiredFactorId);
        setNotice('Enter the 6-digit code from your authenticator app to complete login.');
      } else if (res.session) {
        onAuthenticated(res.session);
        onNavigate('/app/overview');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate('/')}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to home
          </button>
        </div>

        <div className="panel" style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <img className="brand-mark" src="/meridian.svg" alt="" />
            <div>
              <h1 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {mode === 'reset-password'
                  ? 'Set a new password'
                  : mfaFactorId
                  ? 'Two-factor verification'
                  : tab === 'signup'
                  ? 'Create Meridian account'
                  : tab === 'forgot'
                  ? 'Reset password'
                  : 'Sign in to Meridian'}
              </h1>
              <p style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
                {mfaFactorId ? "Use the code from your authenticator app." : mode === "reset-password" ? "Choose a password you haven’t used before." : tab === "forgot" ? "We’ll email you a reset link." : tab === "signup" ? "Use an email address you can verify." : "Enter your email and password to continue."}
              </p>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div
              style={{
                display: 'flex',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--warning-bg)',
                color: 'var(--warning)',
                fontSize: 12.5,
                marginBottom: 14,
                lineHeight: 1.45,
              }}
            >
              <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>
                Sign-in is unavailable because authentication has not been configured.
              </span>
            </div>
          )}

          {mode === 'login' && !mfaFactorId && (
            <div className="segmented" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={`segmented-btn ${tab === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setTab('signin');
                  setError('');
                  setNotice('');
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`segmented-btn ${tab === 'signup' ? 'active' : ''}`}
                onClick={() => {
                  setTab('signup');
                  setError('');
                  setNotice('');
                }}
              >
                Create account
              </button>
              <button
                type="button"
                className={`segmented-btn ${tab === 'forgot' ? 'active' : ''}`}
                onClick={() => {
                  setTab('forgot');
                  setError('');
                  setNotice('');
                }}
              >
                Reset
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mode === 'reset-password' ? (
              <div className="field">
                <label className="field-label" htmlFor="reset-new-pw">
                  New password (min 8 chars)
                </label>
                <input
                  id="reset-new-pw"
                  type="password"
                  minLength={8}
                  required
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
            ) : mfaFactorId ? (
              <div className="field">
                <label className="field-label" htmlFor="mfa-totp-code">
                  6-digit verification code
                </label>
                <input
                  id="mfa-totp-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  className="input mono tabular"
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
              </div>
            ) : (
              <>
                {tab === 'signup' && (
                  <div className="field">
                    <label className="field-label" htmlFor="auth-fullname">
                      Full name
                    </label>
                    <input
                      id="auth-fullname"
                      className="input"
                      placeholder="Aarav Mehta"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="auth-email">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className="input"
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                {tab !== 'forgot' && (
                  <div className="field">
                    <label className="field-label" htmlFor="auth-password">
                      Password
                    </label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        minLength={8}
                        className="input"
                        style={{ paddingRight: 40 }}
                        placeholder="Minimum 8 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ position: 'absolute', right: 6, width: 28, height: 28 }}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {notice && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '9px 11px',
                  borderRadius: 10,
                  background: 'var(--positive-bg)',
                  color: 'var(--positive)',
                  fontSize: 12.5,
                }}
              >
                <MailCheck size={15} aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}

            {error && <p role="alert" className="field-error-text">{error}</p>}

            <button type="submit" className="btn btn-primary" disabled={busy || !isSupabaseConfigured}>
              <KeyRound size={15} aria-hidden="true" />
              {busy
                ? 'Authenticating…'
                : mode === 'reset-password'
                ? 'Update password'
                : mfaFactorId
                ? 'Verify 2FA & sign in'
                : tab === 'signup'
                ? 'Create account'
                : tab === 'forgot'
                ? 'Send reset link'
                : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
