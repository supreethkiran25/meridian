import React, { useRef, useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../services/notifications';
import { isSupabaseConfigured } from '../services/supabaseClient';
import type {
  AppSettings,
  AuthSession,
  CurrencyCode,
  MarketProviderMode,
  PersistedLedgerState,
} from '../types/finance';

interface SettingsViewProps {
  session: AuthSession;
  settings: AppSettings;
  fullState: PersistedLedgerState;
  isSyncing: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSendTestNotification: () => void;
  onImportState: (next: PersistedLedgerState) => void;
  onResetDemoData: () => void;
  onFlushSync: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  session,
  settings,
  fullState,
  isSyncing,
  onUpdateSettings,
  onSendTestNotification,
  onImportState,
  onResetDemoData,
  onFlushSync,
  onOpenAuth,
  onSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [permState, setPermState] = useState(getBrowserNotificationPermission);
  const [feedback, setFeedback] = useState('');

  const handleEnableNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setPermState(result);
    if (result === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      setFeedback('Browser push notifications enabled.');
    } else if (result === 'denied') {
      setFeedback('Permission denied in browser settings; in-app alerts remain active.');
    } else {
      onUpdateSettings({ notificationsEnabled: true });
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PersistedLedgerState;
      if (!Array.isArray(parsed.transactions) || !parsed.settings) {
        setFeedback('Invalid backup file structure.');
        return;
      }
      onImportState(parsed);
      setFeedback('Backup imported into IndexedDB.');
    } catch {
      setFeedback('Could not parse JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 840 }}>
      {feedback && (
        <div
          className="panel"
          style={{
            padding: '12px 18px',
            background: 'var(--accent-tint)',
            borderColor: 'var(--accent)',
            fontSize: 13.5,
          }}
        >
          {feedback}
        </div>
      )}

      {/* Auth & Supabase Sync */}
      <section className="panel" aria-label="Account and cloud sync">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Account &amp; offline sync</h2>
            <p className="panel-subtitle">
              {session.fullName} ({session.email}) · Live market feeds only
            </p>
          </div>
          <span className="status-pill status-positive">
            <UserCheck size={12} aria-hidden="true" />
            Active
          </span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              <ShieldCheck size={14} aria-hidden="true" />
              {session.userId === 'workspace-local' ? 'Sign in / Create account' : 'Switch account'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onFlushSync} disabled={isSyncing}>
              <RefreshCw size={14} aria-hidden="true" />
              {isSyncing ? 'Syncing…' : `Sync now (${fullState.syncQueue.length} pending)`}
            </button>
            {session.userId !== 'workspace-local' && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut}>
                <LogOut size={14} aria-hidden="true" />
                Sign out
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--text-2)',
            }}
          >
            <Cloud size={15} aria-hidden="true" />
            {isSupabaseConfigured
              ? 'Supabase URL configured — Row-Level Security sync active.'
              : 'Supabase .env keys not configured — running offline-first local Auth + IndexedDB sync checkpoint.'}
          </div>
        </div>
      </section>

      {/* Market Data & API Integration */}
      <section className="panel" aria-label="Market data API integration">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Market data integration</h3>
            <p className="panel-subtitle">
              Yahoo Finance, AMFI Mutual Fund NAVs, and Alpha Vantage
            </p>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="field">
              <label className="field-label" htmlFor="set-provider">
                Quote provider
              </label>
              <select
                id="set-provider"
                className="select"
                value={settings.marketProvider}
                onChange={(e) =>
                  onUpdateSettings({ marketProvider: e.target.value as MarketProviderMode })
                }
              >
                <option value="auto">Auto (Yahoo Finance + AMFI NAV + Alpha Vantage)</option>
                <option value="yahoo">Yahoo Finance + AMFI NAV</option>
                <option value="alphavantage">Alpha Vantage API</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="set-interval">
                Refresh cadence
              </label>
              <select
                id="set-interval"
                className="select"
                value={settings.tickIntervalSec}
                onChange={(e) =>
                  onUpdateSettings({
                    tickIntervalSec: Number(e.target.value) as AppSettings['tickIntervalSec'],
                  })
                }
              >
                <option value={5}>Every 5 seconds</option>
                <option value={15}>Every 15 seconds</option>
                <option value={30}>Every 30 seconds</option>
                <option value={0}>Paused (manual refresh)</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="set-av-key">
              Alpha Vantage API key (optional)
            </label>
            <input
              id="set-av-key"
              type="password"
              className="input mono"
              placeholder="Enter free key from alphavantage.co"
              value={settings.alphaVantageKey}
              onChange={(e) => onUpdateSettings({ alphaVantageKey: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Push Notifications */}
      <section className="panel" aria-label="Push notifications and alerts">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Push notifications &amp; alerts</h3>
            <p className="panel-subtitle">
              Browser notifications for upcoming bills and stock price swings
            </p>
          </div>
          <span className="status-pill status-neutral">Browser status: {permState}</span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleEnableNotifications}>
              <Bell size={14} aria-hidden="true" />
              {permState === 'granted' ? 'Notifications active' : 'Enable push notifications'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onSendTestNotification}>
              Send test alert
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="field">
              <label className="field-label" htmlFor="set-bill-days">
                Bill reminder window (days before due)
              </label>
              <input
                id="set-bill-days"
                type="number"
                min="1"
                max="30"
                className="input tabular"
                value={settings.billReminderDays}
                onChange={(e) =>
                  onUpdateSettings({
                    billReminderDays: Math.max(1, parseInt(e.target.value, 10) || 5),
                  })
                }
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="set-vol-pct">
                Stock volatility alert threshold (%)
              </label>
              <input
                id="set-vol-pct"
                type="number"
                min="0.5"
                max="20"
                step="0.5"
                className="input tabular"
                value={settings.volatilityAlertPct}
                onChange={(e) =>
                  onUpdateSettings({
                    volatilityAlertPct: Math.max(0.5, parseFloat(e.target.value) || 2.5),
                  })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Appearance & Currency */}
      <section className="panel" aria-label="Appearance and display currency">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Appearance &amp; currency</h3>
            <p className="panel-subtitle">Theme and display currency</p>
          </div>
        </div>
        <div className="panel-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="field">
              <span className="field-label">Interface theme</span>
              <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                <button
                  type="button"
                  className={`segmented-btn ${settings.theme === 'light' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                >
                  Light
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${settings.theme === 'dark' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                >
                  Dark
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="set-currency">
                Display currency
              </label>
              <select
                id="set-currency"
                className="select"
                value={settings.currency}
                onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              >
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Local Storage */}
      <section className="panel" aria-label="Local storage management">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Local IndexedDB store</h3>
            <p className="panel-subtitle">
              Export, import, or reset account-scoped data
            </p>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJSON}>
            <Download size={14} aria-hidden="true" />
            Export JSON backup
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} aria-hidden="true" />
            Import backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJSON}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              onResetDemoData();
              setFeedback('Reset current account ledger.');
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset account data
          </button>
        </div>
      </section>
    </div>
  );
};
