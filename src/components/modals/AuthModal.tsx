import React, { useState } from 'react';
import { Eye, EyeOff, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  sendPasswordReset,
  signInWithSupabase,
  signUpWithSupabase,
  verifyTotpMfa,
} from '../../services/auth';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import type { AuthSession } from '../../types/finance';
import { OverlayModal } from '../ui/OverlayModal';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      if (mfaFactorId) {
        await verifyTotpMfa(mfaFactorId, mfaCode);
        const res = await signInWithSupabase(email, password);
        if (res.session) {
          onAuthenticated(res.session);
          onClose();
        }
        return;
      }

      if (mode === 'forgot') {
        await sendPasswordReset(email);
        setNotice('Password reset instructions sent if this email exists.');
        return;
      }

      if (mode === 'signup') {
        const res = await signUpWithSupabase(fullName, email, password);
        if (res.session) {
          onAuthenticated(res.session);
          onClose();
        } else if (res.needsEmailVerification) {
          setNotice('Check your inbox to confirm your email before signing in.');
        }
        return;
      }

      const res = await signInWithSupabase(email, password);
      if (res.mfaRequiredFactorId) {
        setMfaFactorId(res.mfaRequiredFactorId);
        setNotice('Enter the 6-digit code from your authenticator app.');
      } else if (res.session) {
        onAuthenticated(res.session);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title={
        mfaFactorId
          ? 'Two-factor verification'
          : mode === 'signup'
          ? 'Create verified account'
          : mode === 'forgot'
          ? 'Reset password'
          : 'Sign in to Meridian'
      }
      subtitle="Supabase Auth with PostgreSQL Row-Level Security & isolated storage."
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderRadius: 10,
            background: isSupabaseConfigured ? 'var(--bg)' : 'var(--warning-bg)',
            border: '1px solid var(--hairline)',
            fontSize: 12.5,
            color: isSupabaseConfigured ? 'var(--text-2)' : 'var(--warning)',
          }}
        >
          {isSupabaseConfigured ? (
            <ShieldCheck size={16} color="var(--accent)" aria-hidden="true" />
          ) : (
            <ShieldAlert size={16} aria-hidden="true" />
          )}
          <span>
            {isSupabaseConfigured
              ? 'Real accounts never fabricate market quotes and keep data isolated via RLS.'
              : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real accounts.'}
          </span>
        </div>

        {!mfaFactorId && (
          <div className="segmented" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              className={`segmented-btn ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => {
                setMode('signin');
                setError('');
                setNotice('');
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`segmented-btn ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
              }}
            >
              Sign up
            </button>
            <button
              type="button"
              className={`segmented-btn ${mode === 'forgot' ? 'active' : ''}`}
              onClick={() => {
                setMode('forgot');
                setError('');
                setNotice('');
              }}
            >
              Reset
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mfaFactorId ? (
            <div className="field">
              <label className="field-label" htmlFor="modal-mfa-code">
                6-digit TOTP code
              </label>
              <input
                id="modal-mfa-code"
                className="input mono tabular"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
              />
            </div>
          ) : (
            <>
              {mode === 'signup' && (
                <div className="field">
                  <label className="field-label" htmlFor="modal-auth-name">
                    Full name
                  </label>
                  <input
                    id="modal-auth-name"
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="modal-auth-email">
                  Email
                </label>
                <input
                  id="modal-auth-email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode !== 'forgot' && (
                <div className="field">
                  <label className="field-label" htmlFor="modal-auth-pw">
                    Password
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      id="modal-auth-pw"
                      type={showPassword ? 'text' : 'password'}
                      minLength={8}
                      className="input"
                      style={{ paddingRight: 40 }}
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
            <p style={{ fontSize: 12.5, color: 'var(--positive)' }}>{notice}</p>
          )}
          {error && <p role="alert" className="field-error-text">{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !isSupabaseConfigured}>
              {busy ? 'Working…' : mode === 'signup' ? 'Create account' : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </OverlayModal>
  );
};
