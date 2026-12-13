import {
  createDemoSandboxState,
  createEmptyLedgerState,
  DEFAULT_DASHBOARD_WIDGETS,
} from '../data/seedData.ts';
import type {
  AccountMode,
  PersistedLedgerState,
  SyncQueueItem,
} from '../types/finance.ts';
import { getSupabaseClient } from './supabaseClient.ts';

const DB_NAME = 'MeridianProdDB_v5';
const DB_VERSION = 1;
const STORE_NAME = 'user_ledgers';

function ledgerKey(userId: string, accountMode: AccountMode) {
  return `${accountMode}:${userId}`;
}

function lsFallbackKey(userId: string, accountMode: AccountMode) {
  return `meridian_v5_${accountMode}_${userId}`;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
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

export function normalizeLoadedState(
  raw: Partial<PersistedLedgerState>,
  accountMode: AccountMode
): PersistedLedgerState {
  const base = createEmptyLedgerState();
  const requestedProvider = raw.settings?.marketProvider;
  const safeProvider =
    accountMode === 'real' && requestedProvider === ('simulated' as unknown)
      ? 'auto'
      : requestedProvider ?? base.settings.marketProvider;

  return {
    ...base,
    ...raw,
    schemaVersion: 4,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
      marketProvider: safeProvider,
      accountMode,
      dashboardWidgets:
        raw.settings?.dashboardWidgets && raw.settings.dashboardWidgets.length > 0
          ? raw.settings.dashboardWidgets
          : DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w })),
    },
    notificationPrefs: {
      ...base.notificationPrefs,
      ...(raw.notificationPrefs ?? {}),
    },
  };
}

export async function loadPersistedState(
  userId: string,
  accountMode: AccountMode
): Promise<PersistedLedgerState> {
  const key = ledgerKey(userId, accountMode);

  try {
    const db = await openDB();
    const record = await new Promise<PersistedLedgerState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as PersistedLedgerState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record) {
      return normalizeLoadedState(record, accountMode);
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(lsFallbackKey(userId, accountMode));
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedLedgerState;
      return normalizeLoadedState(parsed, accountMode);
    }
  } catch {
    // Ignore parse error
  }

  const initial =
    accountMode === 'demo' ? createDemoSandboxState() : createEmptyLedgerState();
  await savePersistedState(userId, accountMode, initial);
  return initial;
}

export async function savePersistedState(
  userId: string,
  accountMode: AccountMode,
  state: PersistedLedgerState
): Promise<void> {
  try {
    localStorage.setItem(lsFallbackKey(userId, accountMode), JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx
        .objectStore(STORE_NAME)
        .put(state, ledgerKey(userId, accountMode));
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Saved in localStorage
  }
}

export async function deleteAllUserData(
  userId: string,
  accountMode: AccountMode
): Promise<void> {
  try {
    localStorage.removeItem(lsFallbackKey(userId, accountMode));
  } catch {
    // Ignore
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(ledgerKey(userId, accountMode));
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore
  }

  const sb = getSupabaseClient();
  if (sb && accountMode === 'real') {
    const tables = [
      'reconciliation_logs',
      'financial_documents',
      'subscriptions',
      'notification_deliveries',
      'notification_preferences',
      'price_alerts',
      'corporate_actions',
      'sip_plans',
      'trades',
      'holdings',
      'recurring_bills',
      'financial_goals',
      'budget_categories',
      'transactions',
      'financial_accounts',
      'user_profiles',
    ];
    for (const table of tables) {
      try {
        await sb.from(table).delete().eq('user_id', userId);
      } catch {
        // Continue best-effort cascade cleanup
      }
    }
  }
}

export async function resetPersistedState(
  userId: string,
  accountMode: AccountMode
): Promise<PersistedLedgerState> {
  const initial =
    accountMode === 'demo' ? createDemoSandboxState() : createEmptyLedgerState();
  await savePersistedState(userId, accountMode, initial);
  return initial;
}

export function enqueueSync(
  queue: SyncQueueItem[],
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  operation: SyncQueueItem['operation'] = 'upsert',
  version = 1
): SyncQueueItem[] {
  const now = Date.now();
  const idempotencyKey = `${entityType}:${entityId}:v${version}:${operation}`;
  const filtered = queue.filter(
    (item) => !(item.entityType === entityType && item.entityId === entityId)
  );
  return [
    ...filtered,
    {
      id: `sync-${entityType}-${entityId}-${now}`,
      idempotencyKey,
      entityType,
      entityId,
      operation,
      version,
      queuedAt: now,
      attempts: 0,
      nextRetryAt: now,
    },
  ];
}

export async function flushOfflineSyncQueue(
  userId: string,
  accountMode: AccountMode,
  state: PersistedLedgerState
): Promise<{
  syncedCount: number;
  remainingQueue: SyncQueueItem[];
  lastSyncedAt: number;
  mode: 'supabase' | 'demo_local' | 'offline';
  errorMessage?: string;
}> {
  if (accountMode === 'demo') {
    return {
      syncedCount: state.syncQueue.length,
      remainingQueue: [],
      lastSyncedAt: Date.now(),
      mode: 'demo_local',
    };
  }

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!isOnline) {
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue,
      lastSyncedAt: state.lastSyncedAt ?? Date.now(),
      mode: 'offline',
    };
  }

  const sb = getSupabaseClient();
  if (!sb) {
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue,
      lastSyncedAt: state.lastSyncedAt ?? Date.now(),
      mode: 'offline',
      errorMessage: 'Supabase remote sync requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const now = Date.now();
  const readyItems = state.syncQueue.filter((item) => item.nextRetryAt <= now);
  if (readyItems.length === 0) {
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue,
      lastSyncedAt: state.lastSyncedAt ?? now,
      mode: 'supabase',
    };
  }

  try {
    // Idempotent relational upsert honoring versioned conflict handling
    const { error: profErr } = await sb.from('user_profiles').upsert({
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
    if (profErr) throw profErr;

    if (state.accounts.length > 0) {
      const { error } = await sb.from('financial_accounts').upsert(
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
          version: a.version,
          last_reconciled_at: a.lastReconciledAt
            ? new Date(a.lastReconciledAt).toISOString()
            : null,
          last_reconciled_balance: a.lastReconciledBalance ?? null,
          updated_at: new Date(a.updatedAt).toISOString(),
        }))
      );
      if (error) throw error;
    }

    if (state.transactions.length > 0) {
      const { error } = await sb.from('transactions').upsert(
        state.transactions.map((t) => ({
          id: t.id,
          user_id: userId,
          account_id: t.accountId,
          to_account_id: t.toAccountId ?? null,
          title: t.title,
          amount: t.amount,
          tx_type: t.type,
          category: t.category,
          tx_date: t.date,
          notes: t.notes ?? null,
          bill_id: t.billId ?? null,
          goal_id: t.goalId ?? null,
          is_refund: Boolean(t.isRefund),
          external_hash: t.externalHash ?? null,
          idempotency_key: t.idempotencyKey ?? t.id,
          version: t.version,
          updated_at: new Date(t.updatedAt).toISOString(),
        }))
      );
      if (error) throw error;
    }

    const syncedIds = new Set(readyItems.map((i) => i.id));
    return {
      syncedCount: readyItems.length,
      remainingQueue: state.syncQueue.filter((i) => !syncedIds.has(i.id)),
      lastSyncedAt: now,
      mode: 'supabase',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supabase sync error';
    return {
      syncedCount: 0,
      remainingQueue: state.syncQueue.map((item) => {
        const nextAttempt = item.attempts + 1;
        const backoffMs = Math.min(300_000, 2000 * Math.pow(2, nextAttempt));
        return {
          ...item,
          attempts: nextAttempt,
          nextRetryAt: now + backoffMs,
          lastError: msg,
        };
      }),
      lastSyncedAt: state.lastSyncedAt ?? now,
      mode: 'supabase',
      errorMessage: msg,
    };
  }
}
