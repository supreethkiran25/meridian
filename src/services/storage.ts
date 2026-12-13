import { createSeedState } from '../data/seedData.ts';
import type {
  FinancialAccount,
  PersistedLedgerState,
  SyncQueueItem,
  Transaction,
} from '../types/finance.ts';
import { getSupabaseClient } from './supabaseClient.ts';

const DB_NAME = 'MeridianCleanDB_v4';
const DB_VERSION = 1;
const STORE_NAME = 'user_ledgers';

function ledgerKey(userId: string) {
  return `ledger:${userId}`;
}

function lsFallbackKey(userId: string) {
  return `meridian_v4_ledger_${userId}`;
}

function openDB(name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(name, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export function migrateLegacyState(raw: Record<string, unknown>): PersistedLedgerState {
  if (raw.schemaVersion === 3 && Array.isArray(raw.accounts)) {
    return raw as unknown as PersistedLedgerState;
  }

  const base = createSeedState();
  const legacyTxs = Array.isArray(raw.transactions)
    ? (raw.transactions as Array<Record<string, unknown>>)
    : [];
  const legacySettings = (raw.settings as Record<string, unknown> | undefined) ?? {};
  const cashVal =
    typeof legacySettings.cashBalance === 'number' ? legacySettings.cashBalance : 0;

  const accounts: FinancialAccount[] = [
    {
      id: 'acc-primary',
      name: 'Primary Account',
      institution: 'Bank',
      type: 'savings',
      mask: '0001',
      balance: cashVal,
      updatedAt: Date.now(),
    },
  ];

  const migratedTransactions: Transaction[] = legacyTxs.map((t, idx) => ({
    id: String(t.id ?? `tx-mig-${idx}`),
    title: String(t.title ?? 'Migrated entry'),
    amount: Number(t.amount ?? 0),
    type: (t.type as Transaction['type']) ?? 'expense',
    category: String(t.category ?? 'Other'),
    date: String(t.date ?? new Date().toISOString().slice(0, 10)),
    accountId: 'acc-primary',
    account: String(t.account ?? 'Primary Account •0001'),
    notes: t.notes ? String(t.notes) : undefined,
    billId: t.billId ? String(t.billId) : undefined,
  }));

  return {
    ...base,
    accounts: legacyTxs.length > 0 || cashVal > 0 ? accounts : [],
    transactions: migratedTransactions,
    budgets: Array.isArray(raw.budgets)
      ? (raw.budgets as PersistedLedgerState['budgets'])
      : [],
    holdings: Array.isArray(raw.holdings)
      ? (raw.holdings as PersistedLedgerState['holdings'])
      : [],
    trades: Array.isArray(raw.trades)
      ? (raw.trades as PersistedLedgerState['trades'])
      : [],
    bills: Array.isArray(raw.bills) ? (raw.bills as PersistedLedgerState['bills']) : [],
    priceAlerts: Array.isArray(raw.priceAlerts)
      ? (raw.priceAlerts as PersistedLedgerState['priceAlerts'])
      : [],
    watchlist: Array.isArray(raw.watchlist) ? (raw.watchlist as string[]) : [],
    settings: {
      ...base.settings,
      ...legacySettings,
      accountMode: 'real',
      marketProvider:
        legacySettings.marketProvider === 'simulated'
          ? 'auto'
          : ((legacySettings.marketProvider as PersistedLedgerState['settings']['marketProvider']) ??
            'auto'),
    },
  };
}

export async function loadPersistedState(userId: string): Promise<PersistedLedgerState> {
  const key = ledgerKey(userId);

  try {
    const db = await openDB();
    const record = await new Promise<PersistedLedgerState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as PersistedLedgerState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && record.schemaVersion === 3) {
      return record;
    }
  } catch {
    // Try localStorage fallback
  }

  try {
    const raw = localStorage.getItem(lsFallbackKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedLedgerState;
      if (parsed && parsed.schemaVersion === 3) return parsed;
    }
  } catch {
    // Ignore
  }

  const clean = createSeedState();
  await savePersistedState(userId, clean);
  return clean;
}

export async function savePersistedState(
  userId: string,
  state: PersistedLedgerState
): Promise<void> {
  try {
    localStorage.setItem(lsFallbackKey(userId), JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(state, ledgerKey(userId));
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Saved in localStorage
  }
}

export async function resetPersistedState(userId: string): Promise<PersistedLedgerState> {
  const clean = createSeedState();
  await savePersistedState(userId, clean);
  return clean;
}

export function enqueueSync(
  queue: SyncQueueItem[],
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  operation: SyncQueueItem['operation'] = 'upsert'
): SyncQueueItem[] {
  const filtered = queue.filter(
    (item) => !(item.entityType === entityType && item.entityId === entityId)
  );
  return [
    ...filtered,
    {
      id: `sync-${entityType}-${entityId}-${Date.now()}`,
      entityType,
      entityId,
      operation,
      queuedAt: Date.now(),
      attempts: 0,
    },
  ];
}

export async function flushOfflineSyncQueue(
  userId: string,
  state: PersistedLedgerState
): Promise<{
  syncedCount: number;
  remainingQueue: SyncQueueItem[];
  lastSyncedAt: number;
  mode: 'supabase' | 'local-checkpoint';
}> {
  const sb = getSupabaseClient();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!isOnline) {
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue,
      lastSyncedAt: state.lastSyncedAt ?? Date.now(),
      mode: sb ? 'supabase' : 'local-checkpoint',
    };
  }

  if (!sb) {
    return {
      syncedCount: state.syncQueue.length,
      remainingQueue: [],
      lastSyncedAt: Date.now(),
      mode: 'local-checkpoint',
    };
  }

  try {
    await sb.from('user_profiles').upsert({
      user_id: userId,
      email: '',
      account_mode: 'real',
      currency: state.settings.currency,
      theme: state.settings.theme,
      market_provider: state.settings.marketProvider,
      bill_reminder_days: state.settings.billReminderDays,
      volatility_alert_pct: state.settings.volatilityAlertPct,
      updated_at: new Date().toISOString(),
    });

    if (state.accounts.length > 0) {
      await sb.from('financial_accounts').upsert(
        state.accounts.map((a) => ({
          id: a.id,
          user_id: userId,
          name: a.name,
          institution: a.institution,
          account_type: a.type,
          mask: a.mask,
          balance: a.balance,
          credit_limit: a.creditLimit ?? null,
          apr: a.apr ?? null,
          due_day: a.dueDay ?? null,
          emi_amount: a.emiAmount ?? null,
          remaining_emis: a.remainingEmis ?? null,
          updated_at: new Date(a.updatedAt).toISOString(),
        }))
      );
    }

    return {
      syncedCount: state.syncQueue.length,
      remainingQueue: [],
      lastSyncedAt: Date.now(),
      mode: 'supabase',
    };
  } catch {
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue.map((item) => ({
        ...item,
        attempts: item.attempts + 1,
        lastError: 'Network or RLS sync retry pending',
      })),
      lastSyncedAt: state.lastSyncedAt ?? Date.now(),
      mode: 'supabase',
    };
  }
}
