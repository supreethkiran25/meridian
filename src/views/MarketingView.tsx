import React from 'react';
import { CloudOff, Moon, ShieldCheck, Sun, TrendingUp } from 'lucide-react';
import type { AppRoute, AuthSession, ThemeMode } from '../types/finance';

interface MarketingViewProps {
  session: AuthSession | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
}

export const MarketingView: React.FC<MarketingViewProps> = ({
  session,
  theme,
  onToggleTheme,
  onNavigate,
}) => {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--bg)',
        color: 'var(--text)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top navigation */}
      <header
        style={{
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--surface)',
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img className="brand-mark" src="/meridian.svg" alt="" />
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Meridian
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                Personal Finance &amp; Wealth Ledger
              </div>
            </div>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/privacy')}
            >
              Privacy
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/terms')}
            >
              Terms
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-surface"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, display: 'grid', alignContent: 'center', padding: '64px 22px', gap: 'clamp(48px, 9vh, 96px)' }}>
        <section style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 'clamp(34px, 5vw, 60px)', lineHeight: 1.1, letterSpacing: '-0.045em' }}>
            Your money in one place
          </h1>
          <p style={{ margin: '18px auto 26px', fontSize: 17, lineHeight: 1.55, color: 'var(--text-2)', textWrap: 'balance' }}>
            Track your spending, bills and investments in rupees.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate(session ? '/app/overview' : '/login')}
            >
              {session ? 'Open workspace' : 'Sign in'}
            </button>
          </div>
        </section>

        <section
          aria-label="How Meridian works"
          style={{
            width: '100%', maxWidth: 850, margin: '0 auto', paddingTop: 30,
            borderTop: '1px solid var(--hairline)', display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: 24, color: 'var(--text-2)', fontSize: 14, lineHeight: 1.5,
          }}
        >
          {[
            { Icon: ShieldCheck, label: 'Hide amounts with a click.' },
            { Icon: CloudOff, label: 'Save changes offline.' },
            { Icon: TrendingUp, label: 'Track investments without trading.' },
          ].map(({ Icon, label }) => (
            <p key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
              <Icon size={18} color="var(--accent)" aria-hidden="true" style={{ flexShrink: 0 }} />
              {label}
            </p>
          ))}
        </section>
      </main>

      {/* Footer */}
      <footer
        style={{
          borderTop: '1px solid var(--hairline)',
          background: 'var(--surface)',
          padding: '18px 24px',
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: 12.5,
            color: 'var(--text-3)',
          }}
        >
          <span>Meridian · Personal finance tracker &amp; investment attribution</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/privacy')}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/terms')}
            >
              Terms of Service
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/admin')}
            >
              Admin Diagnostics
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
