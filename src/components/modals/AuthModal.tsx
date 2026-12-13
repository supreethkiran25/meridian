import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  isSupabaseConfigured,
} from '../../services/supabaseClient';
import {
  signInWithEmail,
  signUpWithEmail,
} from '../../services/auth';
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
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session =
        mode === 'signup'
          ? await signUpWithEmail(fullName, email, password)
          : await signInWithEmail(email, password);
      onAuthenticated(session);
      onClose();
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
      title={mode === 'signup' ? 'Create real account' : 'Sign in to Meridian'}
      subtitle={
        isSupabaseConfigured
          ? 'Connected to Supabase Auth & PostgreSQL RLS.'
          : 'Offline-first local auth (PBKDF2/SHA-256) — auto-syncs once Supabase .env is set.'
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--bg)',
            border: '1px solid var(--hairline)',
            fontSize: 12.5,
            color: 'var(--text-2)',
          }}
        >
          <ShieldCheck size={16} color="var(--accent)" aria-hidden="true" />
          Real accounts disable simulated market prices and isolate data per user.
        </div>

        <div className="segmented" style={{ alignSelf: 'flex-start' }}>
          <button
            type="button"
            className={`segmented-btn ${mode === 'signup' ? 'active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError('');
            }}
          >
            Create account
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'signin' ? 'active' : ''}`}
            onClick={() => {
              setMode('signin');
              setError('');
            }}
          >
            Sign in
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'signup' && (
            <div className="field">
              <label className="field-label" htmlFor="auth-name">
                Full name
              </label>
              <input
                id="auth-name"
                className="input"
                placeholder="Priya Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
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
              placeholder="priya@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              className="input"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="field-error-text">{error}</p>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy
                ? 'Authenticating…'
                : mode === 'signup'
                ? 'Create account'
                : 'Sign in'}
            </button>
          </div>
        </form>
      </div>
    </OverlayModal>
  );
};
