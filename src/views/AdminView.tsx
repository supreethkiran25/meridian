import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import {
  clearRedactedErrors,
  getRecentRedactedErrors,
  type RedactedErrorEvent,
} from '../services/monitoring';
import { isSupabaseConfigured } from '../services/supabaseClient';
import type { AppRoute, AuthSession } from '../types/finance';

interface AdminViewProps {
  session: AuthSession | null;
  onNavigate: (route: AppRoute) => void;
}

interface HealthPayload {
  ok?: boolean;
  service?: string;
  amfiEnabled?: boolean;
  twelveDataConfigured?: boolean;
  alphaVantageConfigured?: boolean;
  timestamp?: string;
}

export const AdminView: React.FC<AdminViewProps> = ({ session, onNavigate }) => {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [healthError, setHealthError] = useState('');
  const [logs, setLogs] = useState<RedactedErrorEvent[]>(() => getRecentRedactedErrors());

  const isAuthorizedAdmin = Boolean(session?.accountMode === 'real' && session?.isAdmin);

  const checkHealth = async () => {
    setHealthError('');
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as HealthPayload;
      setHealth(json);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : 'Health probe unreachable');
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: '28px 20px 64px' }}>
      <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate(session ? '/app/overview' : '/')}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            {session ? 'Back to workspace' : 'Back to home'}
          </button>
          <span className={`status-pill ${isAuthorizedAdmin ? 'status-positive' : 'status-warning'}`}>
            {isAuthorizedAdmin ? 'Admin role verified' : 'Restricted operator view'}
          </span>
        </div>

        <section className="panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <ShieldAlert size={18} color="var(--warning)" aria-hidden="true" />
            <h1 style={{ fontSize: 19, fontWeight: 700 }}>Meridian Administrative Diagnostics</h1>
          </div>
          {!isAuthorizedAdmin ? (
            <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
              Full administrative mutations require a Supabase authenticated user with{' '}
              <code>app_metadata.role = &quot;admin&quot;</code> and an active row in{' '}
              <code>public.admin_users</code>. No user financial records are exposed on this route.
              Read-only environment status and locally redacted runtime diagnostics appear below.
            </p>
          ) : (
            <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
              Authenticated admin session active ({session?.email}).
            </p>
          )}
        </section>

        <div className="grid-1-1">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Environment &amp; API Health</h2>
                <p className="panel-subtitle">Live server proxy &amp; Supabase config state</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void checkHealth()}>
                <RefreshCw size={14} aria-hidden="true" />
                Probe
              </button>
            </div>
            <div className="hairline-list">
              <div className="hairline-row">
                <span style={{ fontSize: 13 }}>Supabase Client Configured</span>
                <span className={`status-pill ${isSupabaseConfigured ? 'status-positive' : 'status-warning'}`}>
                  {isSupabaseConfigured ? 'Configured' : 'Not configured'}
                </span>
              </div>
              <div className="hairline-row">
                <span style={{ fontSize: 13 }}>Market API Proxy (/api/health)</span>
                {healthError ? (
                  <span className="status-pill status-negative">{healthError}</span>
                ) : (
                  <span className={`status-pill ${health?.ok ? 'status-positive' : 'status-neutral'}`}>
                    <Activity size={12} aria-hidden="true" /> {health?.ok ? '200 OK' : 'Checking'}
                  </span>
                )}
              </div>
              {health && (
                <>
                  <div className="hairline-row">
                    <span className="mono" style={{ fontSize: 12.5 }}>provider.amfiEodNav</span>
                    <span className={`status-pill ${health.amfiEnabled ? 'status-positive' : 'status-neutral'}`}>
                      {String(Boolean(health.amfiEnabled))}
                    </span>
                  </div>
                  <div className="hairline-row">
                    <span className="mono" style={{ fontSize: 12.5 }}>provider.twelveData</span>
                    <span className={`status-pill ${health.twelveDataConfigured ? 'status-positive' : 'status-neutral'}`}>
                      {String(Boolean(health.twelveDataConfigured))}
                    </span>
                  </div>
                  <div className="hairline-row">
                    <span className="mono" style={{ fontSize: 12.5 }}>provider.alphaVantage</span>
                    <span className={`status-pill ${health.alphaVantageConfigured ? 'status-positive' : 'status-neutral'}`}>
                      {String(Boolean(health.alphaVantageConfigured))}
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Feature Flags &amp; Gating</h2>
                <p className="panel-subtitle">Regulatory &amp; commercial gates</p>
              </div>
            </div>
            <div className="hairline-list">
              {Object.entries(FEATURE_FLAGS).map(([flag, enabled]) => (
                <div key={flag} className="hairline-row">
                  <span className="mono" style={{ fontSize: 12.5 }}>
                    {flag}
                  </span>
                  <span className={`status-pill ${enabled ? 'status-positive' : 'status-warning'}`}>
                    {enabled ? 'Enabled' : 'Disabled (gated)'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Redacted Client Error Buffer</h2>
              <p className="panel-subtitle">
                Tokens, PANs, emails, and amounts are scrubbed prior to storage
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                clearRedactedErrors();
                setLogs([]);
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              Clear buffer
            </button>
          </div>
          {logs.length === 0 ? (
            <div className="panel-body" style={{ fontSize: 13, color: 'var(--text-3)' }}>
              No redacted runtime errors captured in this session.
            </div>
          ) : (
            <div className="hairline-list">
              {logs.map((item) => (
                <div key={item.id} className="hairline-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{item.context}</span>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                      {new Date(item.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--negative)' }}>
                    {item.message}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
