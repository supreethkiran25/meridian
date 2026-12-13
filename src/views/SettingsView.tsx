import React, { useEffect, useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import {
  enrollTotpMfa,
  listMfaFactors,
  resendVerificationEmail,
  updateSupabasePassword,
  verifyTotpMfa,
  type MfaFactorSummary,
} from '../services/auth';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../services/notifications';
import { isSupabaseConfigured } from '../services/supabaseClient';
import type {
  AppRoute,
  AppSettings,
  AuthSession,
  CurrencyCode,
  MarketProviderMode,
  NotificationDeliveryRecord,
  NotificationPreferences,
  PersistedLedgerState,
} from '../types/finance';

interface SettingsViewProps {
  session: AuthSession;
  settings: AppSettings;
  notificationPrefs: NotificationPreferences;
  notifications: NotificationDeliveryRecord[];
  fullState: PersistedLedgerState;
  isSyncing: boolean;
  onNavigate: (route: AppRoute) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
  onSendTestNotification: () => void;
  onFlushSync: () => void;
  onResetWorkspace: () => void;
  onDeleteAccountData: () => void;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  session,
  settings,
  notificationPrefs,
  notifications,
  fullState,
  isSyncing,
  onNavigate,
  onUpdateSettings,
  onUpdateNotificationPrefs,
  onSendTestNotification,
  onFlushSync,
  onResetWorkspace,
  onDeleteAccountData,
  onSignOut,
}) => {
  const [permState, setPermState] = useState(getBrowserNotificationPermission);
  const [feedback, setFeedback] = useState('');
  const [mfaFactors, setMfaFactors] = useState<MfaFactorSummary[]>([]);
  const [mfaEnroll, setMfaEnroll] = useState<{
    factorId: string;
    qrCodeSvg: string;
    secret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');

  useEffect(() => {
    if (session.provider === 'supabase') {
      void listMfaFactors().then(setMfaFactors);
    }
  }, [session.provider]);

  const handleEnablePush = async () => {
    const res = await requestBrowserNotificationPermission();
    setPermState(res);
    onUpdateNotificationPrefs({ browserPushEnabled: res === 'granted' });
    setFeedback(
      res === 'granted'
        ? 'Browser push notifications enabled.'
        : 'Browser permission not granted; in-app notifications remain active.'
    );
  };

  const handleExportAllData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      user: { userId: session.userId, email: session.email, accountMode: session.accountMode },
      ledger: fullState,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-full-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 920 }}>
      {feedback && (
        <div
          className="panel"
          style={{
            padding: '12px 18px',
            borderColor: 'var(--accent)',
            background: 'var(--accent-tint)',
            fontSize: 13,
          }}
        >
          {feedback}
        </div>
      )}

      {/* Authentication, MFA & Session Management */}
      <section className="panel" aria-label="Authentication and MFA">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Account, security &amp; MFA</h2>
            <p className="panel-subtitle">
              {session.fullName} ({session.email}) ·{' '}
              {session.accountMode === 'demo' ? 'Password-free Demo Sandbox' : 'Supabase Authenticated'}
            </p>
          </div>
          <span className={`status-pill ${session.accountMode === 'real' ? 'status-positive' : 'status-warning'}`}>
            <UserCheck size={12} />
            {session.accountMode === 'real' ? 'Real account' : 'Demo sandbox'}
          </span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onFlushSync} disabled={isSyncing}>
              <RefreshCw size={14} />
              {isSyncing ? 'Syncing…' : `Flush offline queue (${fullState.syncQueue.length})`}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onSignOut}>
              <LogOut size={14} /> Sign out
            </button>
            {session.isAdmin && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('/admin')}>
                Open admin console
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-2)' }}>
            <Cloud size={15} />
            {isSupabaseConfigured
              ? 'Supabase Auth & PostgreSQL RLS active.'
              : 'Supabase .env keys not configured.'}
          </div>

          {session.provider === 'supabase' && (
            <div
              style={{
                padding: 14,
                borderRadius: 10,
                background: 'var(--bg)',
                border: '1px solid var(--hairline)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                  Email status: {session.emailVerified ? 'Verified' : 'Pending verification'}
                </span>
                {!session.emailVerified && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void resendVerificationEmail(session.email)
                        .then(() => setFeedback('Verification email sent.'))
                        .catch((e: unknown) => setFeedback(e instanceof Error ? e.message : 'Error'))
                    }
                  >
                    Resend verification email
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="password"
                  className="input"
                  style={{ maxWidth: 240 }}
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    void updateSupabasePassword(newPassword)
                      .then(() => {
                        setNewPassword('');
                        setFeedback('Password updated.');
                      })
                      .catch((e: unknown) => setFeedback(e instanceof Error ? e.message : 'Error'))
                  }
                >
                  <KeyRound size={13} /> Update password
                </button>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                    TOTP Multi-Factor Authentication ({mfaFactors.filter((f) => f.status === 'verified').length} active)
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      void enrollTotpMfa()
                        .then(setMfaEnroll)
                        .catch((e: unknown) => setFeedback(e instanceof Error ? e.message : 'MFA error'))
                    }
                  >
                    <ShieldCheck size={13} /> Enroll authenticator
                  </button>
                </div>

                {mfaEnroll && (
                  <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div
                      dangerouslySetInnerHTML={{ __html: mfaEnroll.qrCodeSvg }}
                      style={{ width: 150, height: 150, background: '#fff', padding: 8, borderRadius: 8 }}
                    />
                    <div className="mono" style={{ fontSize: 12 }}>
                      Secret: {mfaEnroll.secret}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input mono"
                        style={{ maxWidth: 180 }}
                        placeholder="6-digit TOTP code"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          void verifyTotpMfa(mfaEnroll.factorId, totpCode)
                            .then(() => {
                              setMfaEnroll(null);
                              setTotpCode('');
                              setFeedback('TOTP MFA verified and enabled.');
                              return listMfaFactors().then(setMfaFactors);
                            })
                            .catch((e: unknown) => setFeedback(e instanceof Error ? e.message : 'Invalid code'))
                        }
                      >
                        Verify code
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Notification Preferences & Delivery History */}
      <section className="panel" aria-label="Notification preferences and history">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Notification preferences &amp; delivery history</h3>
            <p className="panel-subtitle">Browser push state: {permState}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleEnablePush()}>
              <Bell size={14} /> Enable push
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onSendTestNotification}>
              Test alert
            </button>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
            {(
              [
                ['billReminders', 'Upcoming bill reminders'],
                ['priceAlerts', 'Stock price & volatility alerts'],
                ['budgetWarnings', 'Budget overspend alerts'],
                ['syncAlerts', 'Offline sync status alerts'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={notificationPrefs[key]}
                  onChange={(e) => onUpdateNotificationPrefs({ [key]: e.target.checked })}
                  style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                />
                {label}
              </label>
            ))}
          </div>

          <div className="data-table-wrap" style={{ border: '1px solid var(--hairline)', borderRadius: 10 }}>
            {notifications.length === 0 ? (
              <div style={{ padding: 16, fontSize: 13, color: 'var(--text-3)' }}>
                No notifications delivered yet.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Delivered</th>
                    <th>Channel</th>
                    <th>Title</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {notifications.slice(0, 8).map((n) => (
                    <tr key={n.id}>
                      <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                        {new Date(n.deliveredAt).toLocaleTimeString('en-IN')}
                      </td>
                      <td>
                        <span className="status-pill status-neutral">{n.channel}</span>
                      </td>
                      <td style={{ fontWeight: 500 }}>{n.title}</td>
                      <td style={{ color: 'var(--text-2)' }}>{n.body}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* Market Providers, Feature Flags, Privacy & Display */}
      <section className="panel" aria-label="Workspace preferences and feature gates">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Workspace, privacy &amp; market data</h3>
            <p className="panel-subtitle">Theme, currency, privacy mask, and licensed integrations</p>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="set-theme">Theme</label>
              <select
                id="set-theme"
                className="select"
                value={settings.theme}
                onChange={(e) => onUpdateSettings({ theme: e.target.value as AppSettings['theme'] })}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="set-cur">Currency</label>
              <select
                id="set-cur"
                className="select"
                value={settings.currency}
                onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="set-mkt">Market provider</label>
              <select
                id="set-mkt"
                className="select"
                value={settings.marketProvider}
                onChange={(e) => onUpdateSettings({ marketProvider: e.target.value as MarketProviderMode })}
              >
                <option value="auto">Auto (AMFI + Twelve Data + Alpha Vantage)</option>
                <option value="amfi">AMFI India EOD NAV</option>
                <option value="twelvedata">Twelve Data (Server key)</option>
                <option value="alphavantage">Alpha Vantage (Server key)</option>
              </select>
            </div>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: 'var(--bg)',
              border: '1px solid var(--hairline)',
              fontSize: 12.5,
              color: 'var(--text-2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div>
              <strong>Account Aggregator (RBI AA):</strong>{' '}
              {FEATURE_FLAGS.accountAggregator ? 'Enabled' : 'Disabled pending licensed FIP/AA onboarding'}
            </div>
            <div>
              <strong>Broker Execution APIs:</strong>{' '}
              {FEATURE_FLAGS.brokerOrderExecution ? 'Enabled' : 'Disabled — analytics & tracking only'}
            </div>
          </div>
        </div>
      </section>

      {/* Data Export & Account Deletion */}
      <section className="panel" aria-label="Data export and account deletion">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Financial data export &amp; account deletion</h3>
            <p className="panel-subtitle">Download complete JSON archive or permanently purge stored records</p>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportAllData}>
              <Download size={14} /> Export complete financial archive (JSON)
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onResetWorkspace}>
              Reset workspace
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--hairline)' }}>
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder='Type "DELETE" to purge all data'
              value={confirmDelete}
              onChange={(e) => setConfirmDelete(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={confirmDelete !== 'DELETE'}
              onClick={() => {
                setConfirmDelete('');
                onDeleteAccountData();
              }}
            >
              <Trash2 size={14} /> Delete all financial data
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
