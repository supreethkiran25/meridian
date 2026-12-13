import type { PersistedLedgerState } from '../types/finance.ts';

export function createSeedState(): PersistedLedgerState {
  return {
    schemaVersion: 3,
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
    holdings: [],
    trades: [],
    sips: [],
    corporateActions: [],
    bills: [],
    priceAlerts: [],
    watchlist: [],
    notifications: [],
    syncQueue: [],
    settings: {
      currency: 'INR',
      theme: 'light',
      marketProvider: 'auto',
      alphaVantageKey: '',
      tickIntervalSec: 15,
      notificationsEnabled: false,
      billReminderDays: 5,
      volatilityAlertPct: 2.5,
      accountMode: 'real',
      cashBalance: 0,
    },
  };
}
