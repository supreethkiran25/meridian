import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Bell, Briefcase, CalendarDays, ChevronLeft, ChevronRight, Eye, EyeOff, Inbox, Landmark, Menu, Moon, PieChart, Plus, Receipt, Search, Settings, Sun, Target, UserCheck, Wallet, X, Zap } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { MobileTabBar } from './components/mobile/MobileTabBar';
import './styles/mobile.css';
import { AccountModal } from './components/modals/AccountModal';
import { AlertModal } from './components/modals/AlertModal';
import { AuthModal } from './components/modals/AuthModal';
import { BillModal } from './components/modals/BillModal';
import { CorporateActionModal } from './components/modals/CorporateActionModal';
import { CsvImportModal } from './components/modals/CsvImportModal';
import { DocumentModal } from './components/modals/DocumentModal';
import { GoalModal } from './components/modals/GoalModal';
import { OnboardingModal } from './components/modals/OnboardingModal';
import { ReconcileModal } from './components/modals/ReconcileModal';
import { SipModal } from './components/modals/SipModal';
import { TradeModal } from './components/modals/TradeModal';
import { TransactionModal } from './components/modals/TransactionModal';
import {
  restoreSession,
  signOutAll,
} from './services/auth';
import {
  buildUnavailableQuote,
  fetchQuote,
} from './services/marketApi';
import { captureAppError } from './services/monitoring';
import {
  evaluateBillAlerts,
  evaluatePriceAlerts,
  fireBrowserNotification,
} from './services/notifications';
import {
  deleteAllUserData,
  enqueueSync,
  flushOfflineSyncQueue,
  loadPersistedState,
  pullRemoteLedgerState,
  resetPersistedState,
  savePersistedState,
} from './services/storage';
import type {
  AppRoute,
  AppSettings,
  AssetClass,
  AuthSession,
  CorporateAction,
  DashboardWidgetConfig,
  FinancialAccount,
  FinancialDocument,
  FinancialGoal,
  NotificationDeliveryRecord,
  NotificationPreferences,
  PersistedLedgerState,
  PriceAlert,
  RecurringBill,
  ReconciliationRecord,
  SipPlan,
  StockQuote,
  SubscriptionItem,
  Transaction,
} from './types/finance';
import {
  advanceBillDueDate,
  computeAccountBalances,
  computePortfolioSummary,
  computePortfolioXIRR,
} from './utils/calculations';
import type { ImportPreviewRow } from './utils/csvImport';
import { addMoney, computeTradeValue, roundMoney, subMoney } from './utils/money';
import { applyAllocation, redistributeBuckets } from './utils/allocationEngine';
import {
  applyTransactionToBuckets,
  closeFinancialPeriod,
  recordUnallocatedIncome,
} from './utils/financialEvents';
import {
  evaluateAutomationRules,
  type AutomationRule,
} from './utils/automationEngine';
import { createRuleFromCorrection } from './utils/categorization';
import { useAppRouter } from './utils/router';
import { useIsMobile } from './utils/useIsMobile';
import { AuthScreen } from './views/AuthScreen';
import { MarketingView } from './views/MarketingView';

const MobileOverviewView = lazy(() => import('./views/mobile/MobileOverviewView').then((m) => ({ default: m.MobileOverviewView })));
const MobileTransactionsView = lazy(() => import('./views/mobile/MobileTransactionsView').then((m) => ({ default: m.MobileTransactionsView })));
const MobileMoneyPlanView = lazy(() => import('./views/mobile/MobileMoneyPlanView').then((m) => ({ default: m.MobileMoneyPlanView })));
const MobilePortfolioView = lazy(() => import('./views/mobile/MobilePortfolioView').then((m) => ({ default: m.MobilePortfolioView })));
const MobileYouView = lazy(() => import('./views/MobileYouView').then((m) => ({ default: m.MobileYouView })));
const AccountsView = lazy(() => import('./views/AccountsView').then((m) => ({ default: m.AccountsView })));
const AdminView = lazy(() => import('./views/AdminView').then((m) => ({ default: m.AdminView })));
const AutomationsView = lazy(() => import('./views/AutomationsView').then((m) => ({ default: m.AutomationsView })));
const BudgetsView = lazy(() => import('./views/BudgetsView').then((m) => ({ default: m.BudgetsView })));
const CalendarView = lazy(() => import('./views/CalendarView').then((m) => ({ default: m.CalendarView })));
const GoalsView = lazy(() => import('./views/GoalsView').then((m) => ({ default: m.GoalsView })));
const InboxView = lazy(() => import('./views/InboxView').then((m) => ({ default: m.InboxView })));
const LegalView = lazy(() => import('./views/LegalView').then((m) => ({ default: m.LegalView })));
const MoneyPlanView = lazy(() => import('./views/MoneyPlanView').then((m) => ({ default: m.MoneyPlanView })));
const OverviewView = lazy(() => import('./views/OverviewView').then((m) => ({ default: m.OverviewView })));
const PortfolioView = lazy(() => import('./views/PortfolioView').then((m) => ({ default: m.PortfolioView })));
const ReportsView = lazy(() => import('./views/ReportsView').then((m) => ({ default: m.ReportsView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));
const TransactionsView = lazy(() => import('./views/TransactionsView').then((m) => ({ default: m.TransactionsView })));

function buildRecentMonths(count = 6): {
  currentMonthKey: string;
  prevMonthKey: string;
  recentMonthKeys: string[];
} {
  const now = new Date();
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return {
    currentMonthKey: keys[keys.length - 1],
    prevMonthKey: keys[keys.length - 2] ?? keys[keys.length - 1],
    recentMonthKeys: keys,
  };
}

const APP_NAV_ITEMS: Array<{
  route: AppRoute;
  section: 'Core' | 'Planning' | 'Wealth & Insights' | 'System';
  label: string;
  hint: string;
  keywords: string;
  icon: React.FC<{ size?: number; strokeWidth?: number }>;
}> = [
  { route: '/app/overview', section: 'Core', label: 'Overview', hint: 'See your balances, spending and upcoming bills.', keywords: 'dashboard widgets net worth cash flow', icon: Landmark },
  { route: '/app/inbox', section: 'Core', label: 'Inbox', hint: 'Review transactions and bills that need attention.', keywords: 'uncategorized overdue reminders', icon: Inbox },
  { route: '/app/transactions', section: 'Core', label: 'Transactions', hint: 'Record income and expenses, import statements or save documents.', keywords: 'salary rent payments transfers ledger vault receipts csv', icon: Receipt },
  { route: '/app/accounts', section: 'Core', label: 'Accounts', hint: 'Add bank accounts, cards and loans or check balances against statements.', keywords: 'wallet UPI reconcile brokerage', icon: Wallet },
  { route: '/app/money-plan', section: 'Planning', label: 'Money plan', hint: 'Divide your income between bills, savings and everyday spending.', keywords: 'salary buckets envelopes allocation', icon: PieChart },
  { route: '/app/budgets', section: 'Planning', label: 'Budgets', hint: 'Set spending limits and manage subscriptions.', keywords: 'monthly categories recurring', icon: PieChart },
  { route: '/app/goals', section: 'Planning', label: 'Savings goals', hint: 'Set a target and compare ways to reach it.', keywords: 'scenario simulator', icon: Target },
  { route: '/app/planner', section: 'Planning', label: 'Calendar', hint: 'Check due dates and see your projected balance.', keywords: 'planner forecast cash flow rent bills EMI SIP', icon: CalendarDays },
  { route: '/app/investments', section: 'Wealth & Insights', label: 'Investments', hint: 'Track holdings, record trades and set price alerts.', keywords: 'wealth stocks equity ETF mutual funds SIP dividends XIRR portfolio buy sell', icon: Briefcase },
  { route: '/app/reports', section: 'Wealth & Insights', label: 'Reports', hint: 'Review spending trends and balance history.', keywords: 'analytics charts', icon: BarChart3 },
  { route: '/app/automations', section: 'System', label: 'Automations', hint: 'Create rules to organize transactions automatically.', keywords: 'merchant categories', icon: Zap },
  { route: '/app/settings', section: 'System', label: 'Settings', hint: 'Manage security, notifications and data exports.', keywords: 'password MFA privacy theme profile delete backup workspace', icon: Settings },
];



function applyTxBalanceDelta(
  accounts: FinancialAccount[],
  tx: Pick<Transaction, 'accountId' | 'toAccountId' | 'amount' | 'type'>,
  direction: 1 | -1
): FinancialAccount[] {
  const delta = roundMoney(tx.amount * direction);
  const now = Date.now();

  return accounts.map((acc) => {
    const isLiability = acc.type === 'credit_card' || acc.type === 'loan';
    if (tx.type === 'income' && acc.id === tx.accountId) {
      const next = isLiability ? subMoney(acc.balance, delta) : addMoney(acc.balance, delta);
      return {
        ...acc,
        balance: Math.max(0, next),
        version: (acc.version ?? 1) + 1,
        updatedAt: now,
      };
    }
    if (tx.type === 'expense' && acc.id === tx.accountId) {
      const next = isLiability ? addMoney(acc.balance, delta) : subMoney(acc.balance, delta);
      return {
        ...acc,
        balance: Math.max(0, next),
        version: (acc.version ?? 1) + 1,
        updatedAt: now,
      };
    }
    if (tx.type === 'transfer') {
      if (acc.id === tx.accountId) {
        const next = isLiability ? addMoney(acc.balance, delta) : subMoney(acc.balance, delta);
        return {
          ...acc,
          balance: Math.max(0, next),
          version: (acc.version ?? 1) + 1,
          updatedAt: now,
        };
      }
      if (tx.toAccountId && acc.id === tx.toAccountId) {
        const next = isLiability ? subMoney(acc.balance, delta) : addMoney(acc.balance, delta);
        return {
          ...acc,
          balance: Math.max(0, next),
          version: (acc.version ?? 1) + 1,
          updatedAt: now,
        };
      }
    }
    return acc;
  });
}

export const App: React.FC = () => {
  const { route, navigate } = useAppRouter();
  const isMobile = useIsMobile();
  const [sessionChecked, setSessionChecked] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<PersistedLedgerState | null>(null);
  const [stateOwnerKey, setStateOwnerKey] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Record<string, StockQuote>>({});
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 920px)').matches);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [publicTheme, setPublicTheme] = useState<'light' | 'dark'>('light');

  // Modals & Overlays
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [incomeEntry, setIncomeEntry] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [reconcileAccount, setReconcileAccount] = useState<FinancialAccount | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);
  const executedRuleKeysRef = useRef<Set<string>>(new Set());
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [sipModalOpen, setSipModalOpen] = useState(false);
  const [corpActionModalOpen, setCorpActionModalOpen] = useState(false);
  const [tradeModalState, setTradeModalState] = useState<{
    open: boolean;
    symbol?: string;
    side: 'buy' | 'sell';
  }>({ open: false, side: 'buy' });
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [alertModalSymbol, setAlertModalSymbol] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  const [undoTx, setUndoTx] = useState<Transaction | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const notifWrapRef = useRef<HTMLDivElement>(null);

  const { currentMonthKey, prevMonthKey, recentMonthKeys } = useMemo(
    () => buildRecentMonths(6),
    []
  );

  const hydrateForSession = useCallback(async (activeSession: AuthSession) => {
    setState(null);
    setStateOwnerKey(null);
    setSession(activeSession);
    const ownerKey = `${activeSession.accountMode}:${activeSession.userId}`;
    try {
      const loaded = await loadPersistedState(
        activeSession.userId,
        activeSession.accountMode
      );
      let hydrated = loaded;
      if (activeSession.accountMode === 'real' && loaded.syncQueue.length === 0) {
        const remote = await pullRemoteLedgerState(activeSession.userId);
        if (remote && (remote.accounts.length > 0 || remote.transactions.length > 0)) {
          hydrated = {
            ...loaded,
            accounts: remote.accounts,
            transactions: remote.transactions,
          };
        }
      }
      setStateOwnerKey(ownerKey);
      setState(hydrated);
      if (!loaded.profile?.onboardingCompleted && localStorage.getItem(`meridian_ob_${activeSession.userId}`) !== '1') {
        setOnboardingOpen(true);
      }

      const initialQuotes: Record<string, StockQuote> = {};
      const syms = new Set([...loaded.holdings.map((h) => h.symbol), ...loaded.watchlist]);
      syms.forEach((sym) => {
        const holding = loaded.holdings.find((h) => h.symbol === sym);
        initialQuotes[sym] = buildUnavailableQuote(
          sym,
          undefined,
          holding?.name,
          loaded.settings.marketProvider === 'auto' ? 'server-proxy' : loaded.settings.marketProvider
        );
      });
      setQuotes(initialQuotes);
    } catch (err) {
      captureAppError('hydrateForSession', err);
    }
  }, []);

  useEffect(() => {
    void restoreSession()
      .then((restored) => {
        if (restored) {
          return hydrateForSession(restored);
        }
        return undefined;
      })
      .finally(() => {
        setSessionChecked(true);
      });
  }, [hydrateForSession]);

  // Redirect unauthenticated visits on /app/* to /login after session check
  useEffect(() => {
    if (!sessionChecked) return;
    if (!session && route.startsWith('/app')) {
      navigate('/login');
    } else if (session && route === '/login') {
      navigate('/app/overview');
    }
  }, [sessionChecked, session, route, navigate]);

  // Save state & apply theme
  useEffect(() => {
    if (!state || !session) {
      document.documentElement.setAttribute('data-theme', publicTheme);
      return;
    }
    const ownerKey = `${session.accountMode}:${session.userId}`;
    if (stateOwnerKey !== ownerKey) return;

    void savePersistedState(session.userId, session.accountMode, state).catch((err) =>
      captureAppError('savePersistedState', err)
    );

    document.documentElement.setAttribute('data-theme', state.settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        state.settings.theme === 'dark' ? '#0d0e11' : '#f6f7f9'
      );
    }
  }, [state, session, stateOwnerKey, publicTheme]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 920px)');
    const resize = () => {
      setCompact(media.matches);
      setMobileNavOpen(false);
    };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const trigger = menuTrigger.current;
    drawer.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('keydown', close);
      trigger?.focus();
    };
  }, [mobileNavOpen]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (session && route.startsWith('/app')) {
          e.preventDefault();
          if (document.querySelector('.overlay-scrim.open') && !cmdkOpen) return;
          setMobileNavOpen(false);
          setCmdkOpen((o) => !o);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, route, cmdkOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setNotifOpen(false);
      notifWrapRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', dismiss);
    };
  }, [notifOpen]);

  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;

  const refreshAllQuotes = useCallback(async () => {
    if (!state || !session) return;
    setIsRefreshingQuotes(true);
    const symbols = Array.from(
      new Set([
        ...state.holdings.map((h) => h.symbol),
        ...state.sips.map((s) => s.symbol),
        ...state.watchlist,
      ])
    );

    try {
      const results = await Promise.all(
        symbols.map((sym) => {
          const h = state.holdings.find((item) => item.symbol === sym);
          const s = state.sips.find((item) => item.symbol === sym);
          return fetchQuote(sym, {
            provider: state.settings.marketProvider,
            accountMode: session.accountMode,
            schemeCode: h?.schemeCode ?? s?.schemeCode,
            previousQuote: quotesRef.current[sym],
          });
        })
      );

      const nextQuotes: Record<string, StockQuote> = { ...quotesRef.current };
      results.forEach((q) => {
        nextQuotes[q.symbol] = q;
      });
      setQuotes(nextQuotes);

      const billNotifs = evaluateBillAlerts(
        state.bills,
        currentMonthKey,
        state.notifications,
        state.settings.billReminderDays,
        state.notificationPrefs
      );

      const { triggeredAlerts, newNotifications: marketNotifs } = evaluatePriceAlerts(
        state.priceAlerts,
        nextQuotes,
        state.settings.volatilityAlertPct,
        state.notifications,
        state.notificationPrefs
      );

      if (billNotifs.length > 0 || marketNotifs.length > 0 || triggeredAlerts.length > 0) {
        const now = Date.now();
        setState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            priceAlerts: prev.priceAlerts.map((a) =>
              triggeredAlerts.includes(a.id) ? { ...a, lastTriggeredAt: now } : a
            ),
            notifications: [...marketNotifs, ...billNotifs, ...prev.notifications].slice(0, 60),
          };
        });
      }
    } catch (err) {
      captureAppError('refreshAllQuotes', err);
    } finally {
      setIsRefreshingQuotes(false);
    }
  }, [state, session, currentMonthKey]);

  const syncedOwnerRef = useRef<string>('');
  useEffect(() => {
    if (!state || !session) return;
    const key = `${session.accountMode}:${session.userId}`;
    if (syncedOwnerRef.current !== key) {
      syncedOwnerRef.current = key;
      void refreshAllQuotes();
    }
    if (state.settings.tickIntervalSec === 0) return;
    const id = window.setInterval(() => {
      void refreshAllQuotes();
    }, state.settings.tickIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [
    session,
    state?.settings.tickIntervalSec,
    state?.settings.marketProvider,
    refreshAllQuotes,
  ]);

  const handleFlushSync = useCallback(async () => {
    if (!state || !session) return;
    setIsSyncing(true);
    try {
      const res = await flushOfflineSyncQueue(session.userId, session.accountMode, state);
      setState((prev) =>
        prev
          ? {
              ...prev,
              syncQueue: res.remainingQueue,
              lastSyncedAt: res.lastSyncedAt,
            }
          : prev
      );
    } catch (err) {
      captureAppError('handleFlushSync', err);
    } finally {
      setIsSyncing(false);
    }
  }, [state, session]);

  useEffect(() => {
    const onOnline = () => void handleFlushSync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [handleFlushSync]);

  const portfolio = useMemo(
    () => computePortfolioSummary(state?.holdings ?? [], quotes),
    [state?.holdings, quotes]
  );

  const portfolioXirr = useMemo(
    () => computePortfolioXIRR(state?.trades ?? [], portfolio.totalMarketValue),
    [state?.trades, portfolio.totalMarketValue]
  );

  const accSummary = useMemo(
    () => computeAccountBalances(state?.accounts ?? []),
    [state?.accounts]
  );

  const handleAuthenticated = (nextSession: AuthSession) => {
    void hydrateForSession(nextSession).then(() => {
      navigate('/app/overview');
    });
  };

  const handleSignOut = async () => {
    await signOutAll();
    setSession(null);
    setState(null);
    setStateOwnerKey(null);
    syncedOwnerRef.current = '';
    navigate('/');
  };

  // Public / Unauthenticated routes rendered outside app shell
  if (!sessionChecked) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--text-2)',
          fontSize: 14,
        }}
      >
        Initializing Meridian…
      </div>
    );
  }

  if (route === '/') {
    return (
      <MarketingView
        session={session}
        theme={state?.settings.theme ?? publicTheme}
        onToggleTheme={() => {
          if (state) {
            setState((prev) =>
              prev
                ? {
                    ...prev,
                    settings: {
                      ...prev.settings,
                      theme: prev.settings.theme === 'light' ? 'dark' : 'light',
                    },
                  }
                : prev
            );
          } else {
            setPublicTheme((t) => (t === 'light' ? 'dark' : 'light'));
          }
        }}
        onNavigate={navigate}
      />
    );
  }

  if (route === '/privacy' || route === '/terms') {
    return (
      <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-2)' }}>Loading…</div>}>
        <LegalView
          doc={route === '/privacy' ? 'privacy' : 'terms'}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  if (route === '/admin') {
    return (
      <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-2)' }}>Loading…</div>}>
        <AdminView session={session} onNavigate={navigate} />
      </Suspense>
    );
  }

  if (route === '/login' || route === '/reset-password' || !session) {
    return (
      <AuthScreen
        mode={route === '/reset-password' ? 'reset-password' : 'login'}
        onNavigate={navigate}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (!state) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--text-2)',
          fontSize: 14,
        }}
      >
        Loading isolated financial workspace…
      </div>
    );
  }

  // ── Ledger Mutation Handlers ──
  const handleSaveTransaction = (
    txInput: Omit<Transaction, 'id' | 'version' | 'updatedAt'>,
    existingId?: string
  ) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      let nextAccounts = [...prev.accounts];
      let nextBuckets = [...(prev.virtualBuckets ?? [])];
      let nextTransactions: Transaction[];
      const txId = existingId ?? `tx-${now}`;
      let nextVersion = 1;
      let savedTx: Transaction;

      if (existingId) {
        const old = prev.transactions.find((t) => t.id === existingId);
        if (old) {
          nextAccounts = applyTxBalanceDelta(nextAccounts, old, -1);
          nextBuckets = applyTransactionToBuckets(nextBuckets, old, -1);
          nextVersion = (old.version ?? 1) + 1;
        }
        savedTx = { ...txInput, id: existingId, version: nextVersion, updatedAt: now };
        nextTransactions = prev.transactions.map((t) =>
          t.id === existingId ? savedTx : t
        );
      } else {
        savedTx = {
          ...txInput,
          id: txId,
          version: 1,
          updatedAt: now,
          idempotencyKey: txInput.idempotencyKey ?? `tx-${crypto.randomUUID()}`,
        };
        const autoRes = evaluateAutomationRules(
          savedTx,
          automationRules,
          executedRuleKeysRef.current,
          savedTx.type === 'income' ? 'income_received' : 'expense_recorded'
        );
        savedTx = autoRes.updatedTransaction;
        nextTransactions = [savedTx, ...prev.transactions];
      }

      nextAccounts = applyTxBalanceDelta(nextAccounts, txInput, 1);
      nextBuckets = applyTransactionToBuckets(nextBuckets, savedTx, 1);
      const summary = computeAccountBalances(nextAccounts);

      const nextState: PersistedLedgerState = {
        ...prev,
        accounts: nextAccounts,
        virtualBuckets: nextBuckets,
        transactions: nextTransactions,
        syncQueue: enqueueSync(
          prev.syncQueue,
          'transaction',
          txId,
          'upsert',
          nextVersion
        ),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
      const original = existingId && prev.transactions.find(t => t.id === existingId);
      return recordUnallocatedIncome(original ? recordUnallocatedIncome(nextState, original, -1) : nextState, savedTx);
    });
  };

  const handleDeleteTransaction = (id: string) => {
    const target = state.transactions.find((t) => t.id === id);
    if (!target) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextAccounts = applyTxBalanceDelta(prev.accounts, target, -1);
      const nextBuckets = applyTransactionToBuckets(prev.virtualBuckets ?? [], target, -1);
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...recordUnallocatedIncome(prev, target, -1),
        accounts: nextAccounts,
        virtualBuckets: nextBuckets,
        transactions: prev.transactions.filter((t) => t.id !== id),
        syncQueue: enqueueSync(
          prev.syncQueue,
          'transaction',
          id,
          'delete',
          (target.version ?? 1) + 1
        ),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });

    setUndoTx(target);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoTx(null), 6000);
  };

  const handleUndoDelete = () => {
    if (!undoTx) return;
    const restored = undoTx;
    setUndoTx(null);
    setState((prev) => {
      if (!prev) return prev;
      const nextAccounts = applyTxBalanceDelta(prev.accounts, restored, 1);
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...recordUnallocatedIncome(prev, restored),
        virtualBuckets: applyTransactionToBuckets(prev.virtualBuckets ?? [], restored, 1),
        accounts: nextAccounts,
        transactions: [restored, ...prev.transactions],
        syncQueue: enqueueSync(
          prev.syncQueue,
          'transaction',
          restored.id,
          'upsert',
          restored.version ?? 1
        ),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleImportCsvRows = (accountId: string, rows: ImportPreviewRow[]) => {
    const acc = state.accounts.find((a) => a.id === accountId) ?? state.accounts[0];
    if (!acc || rows.length === 0) return;

    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      let nextAccounts = [...prev.accounts];
      const importedTxs: Transaction[] = rows.map((r, i) => {
        const tx: Transaction = {
          id: `tx-csv-${now}-${i}`,
          title: r.title,
          amount: roundMoney(r.amount),
          type: r.type,
          category: r.category,
          date: r.date,
          accountId: acc.id,
          account: `${acc.name} •${acc.mask}`,
          externalHash: r.externalHash,
          idempotencyKey: `csv-${r.externalHash ?? now}-${i}`,
          notes: 'Imported via CSV statement',
          version: 1,
          updatedAt: now,
        };
        nextAccounts = applyTxBalanceDelta(nextAccounts, tx, 1);
        return tx;
      });

      const summary = computeAccountBalances(nextAccounts);
      return {
        ...importedTxs.reduce((ledger, tx) => recordUnallocatedIncome(ledger, tx), prev),
        virtualBuckets: importedTxs.reduce((buckets, tx) => applyTransactionToBuckets(buckets, tx, 1), prev.virtualBuckets ?? []),
        accounts: nextAccounts,
        transactions: [...importedTxs, ...prev.transactions],
        syncQueue: enqueueSync(prev.syncQueue, 'transaction', importedTxs[0].id, 'upsert', 1),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleSaveAccount = (
    accInput: Omit<FinancialAccount, 'id' | 'updatedAt' | 'version' | 'openingBalance'>,
    existingId?: string
  ) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const id = existingId ?? `acc-${now}`;
      let nextVersion = 1;
      const nextAccounts = existingId
        ? prev.accounts.map((a) => {
            if (a.id !== existingId) return a;
            nextVersion = (a.version ?? 1) + 1;
            return {
              ...accInput,
              id,
              openingBalance: a.openingBalance,
              lastReconciledAt: a.lastReconciledAt,
              lastReconciledBalance: a.lastReconciledBalance,
              version: nextVersion,
              updatedAt: now,
            };
          })
        : [
            ...prev.accounts,
            {
              ...accInput,
              id,
              openingBalance: roundMoney(accInput.balance),
              version: 1,
              updatedAt: now,
            },
          ];
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        syncQueue: enqueueSync(
          prev.syncQueue,
          'account',
          id,
          'upsert',
          nextVersion
        ),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleReconcileAccount = (
    accountId: string,
    statementBalanceINR: number,
    discrepancyINR: number,
    createAdjustment: boolean
  ) => {
    setState((prev) => {
      if (!prev) return prev;
      const acc = prev.accounts.find((a) => a.id === accountId);
      if (!acc) return prev;
      const now = Date.now();
      let nextAccounts = [...prev.accounts];
      const nextTransactions = [...prev.transactions];
      let adjustmentTxId: string | undefined;

      if (createAdjustment && Math.abs(discrepancyINR) >= 0.01) {
        const isIncrease = discrepancyINR > 0;
        const txType =
          acc.type === 'credit_card' || acc.type === 'loan'
            ? isIncrease
              ? 'expense'
              : 'income'
            : isIncrease
            ? 'income'
            : 'expense';

        adjustmentTxId = `tx-rec-${now}`;
        const adjTx: Transaction = {
          id: adjustmentTxId,
          title: `Reconciliation adjustment — ${acc.name}`,
          amount: Math.abs(roundMoney(discrepancyINR)),
          type: txType,
          category: 'Other',
          date: new Date().toISOString().slice(0, 10),
          accountId: acc.id,
          account: `${acc.name} •${acc.mask}`,
          notes: 'Statement balance reconciliation entry',
          idempotencyKey: `rec-${accountId}-${now}`,
          version: 1,
          updatedAt: now,
        };
        nextTransactions.unshift(adjTx);
      }

      nextAccounts = nextAccounts.map((a) =>
        a.id === accountId
          ? {
              ...a,
              balance: roundMoney(statementBalanceINR),
              lastReconciledAt: now,
              lastReconciledBalance: roundMoney(statementBalanceINR),
              version: (a.version ?? 1) + 1,
              updatedAt: now,
            }
          : a
      );

      const recRecord: ReconciliationRecord = {
        id: `rec-${now}`,
        accountId,
        computedBalance: acc.balance,
        statementBalance: roundMoney(statementBalanceINR),
        discrepancy: roundMoney(discrepancyINR),
        adjustmentTxId,
        reconciledAt: now,
      };

      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: nextTransactions,
        reconciliations: [recRecord, ...prev.reconciliations],
        syncQueue: enqueueSync(prev.syncQueue, 'account', accountId, 'upsert'),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleAddGoal = (goalInput: Omit<FinancialGoal, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `goal-${Date.now()}`;
      return {
        ...prev,
        goals: [...prev.goals, { ...goalInput, id }],
        syncQueue: enqueueSync(prev.syncQueue, 'goal', id),
      };
    });
  };

  const handleContributeGoal = (goal: FinancialGoal, amountINR: number) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const sourceAcc =
        prev.accounts.find((a) => a.id === goal.linkedAccountId) ??
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];

      let nextAccounts = prev.accounts;
      const nextTransactions = [...prev.transactions];

      if (sourceAcc) {
        const tx: Transaction = {
          id: `tx-goal-${now}`,
          title: `Goal contribution — ${goal.title}`,
          amount: roundMoney(amountINR),
          type: 'expense',
          category: 'Goals',
          date: new Date().toISOString().slice(0, 10),
          accountId: sourceAcc.id,
          account: `${sourceAcc.name} •${sourceAcc.mask}`,
          goalId: goal.id,
          idempotencyKey: `goal-${goal.id}-${now}`,
          version: 1,
          updatedAt: now,
        };
        nextAccounts = applyTxBalanceDelta(prev.accounts, tx, 1);
        nextTransactions.unshift(tx);
      }

      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: nextTransactions,
        goals: prev.goals.map((g) =>
          g.id === goal.id ? { ...g, currentAmount: addMoney(g.currentAmount, amountINR) } : g
        ),
        syncQueue: enqueueSync(prev.syncQueue, 'goal', goal.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handlePayLiability = (liabilityAcc: FinancialAccount, amountINR: number) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const bankAcc =
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];
      if (!bankAcc || bankAcc.id === liabilityAcc.id) return prev;

      const payAmt = roundMoney(Math.min(amountINR, liabilityAcc.balance));
      if (payAmt <= 0) return prev;

      const tx: Transaction = {
        id: `tx-liab-${now}`,
        title: `${liabilityAcc.type === 'loan' ? 'EMI Payment' : 'Card Repayment'} — ${liabilityAcc.name}`,
        amount: payAmt,
        type: 'transfer',
        category: liabilityAcc.type === 'loan' ? 'Loan EMI' : 'Card Repayment',
        date: new Date().toISOString().slice(0, 10),
        accountId: bankAcc.id,
        toAccountId: liabilityAcc.id,
        account: `${bankAcc.name} •${bankAcc.mask}`,
        idempotencyKey: `liab-${liabilityAcc.id}-${now}`,
        version: 1,
        updatedAt: now,
      };

      const nextAccounts = applyTxBalanceDelta(prev.accounts, tx, 1).map((a) =>
        a.id === liabilityAcc.id && a.type === 'loan' && a.remainingEmis
          ? { ...a, remainingEmis: Math.max(0, a.remainingEmis - 1) }
          : a
      );

      const nextBills =
        liabilityAcc.type === 'credit_card'
          ? prev.bills.map((b) =>
              b.lastPaidMonth !== currentMonthKey &&
              (b.title.toLowerCase().includes('card') ||
                b.title.toLowerCase().includes(liabilityAcc.name.split(' ')[0].toLowerCase()))
                ? {
                    ...b,
                    lastPaidMonth: currentMonthKey,
                    dueDate: advanceBillDueDate(b.dueDate, b.cadence),
                  }
                : b
            )
          : prev.bills;

      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        bills: nextBills,
        transactions: [tx, ...prev.transactions],
        syncQueue: enqueueSync(prev.syncQueue, 'account', liabilityAcc.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleExecuteTrade = (trade: {
    symbol: string;
    schemeCode?: string;
    name: string;
    sector: string;
    assetClass: AssetClass;
    accountId?: string;
    side: 'buy' | 'sell';
    shares: number;
    priceINR: number;
    fee?: number;
    notes?: string;
  }) => {
    const grossTotal = computeTradeValue(trade.shares, trade.priceINR);
    const fee = roundMoney(trade.fee ?? 0);
    const netSettlement =
      trade.side === 'buy' ? addMoney(grossTotal, fee) : Math.max(0, subMoney(grossTotal, fee));

    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const existing = prev.holdings.find((h) => h.symbol === trade.symbol);
      let nextHoldings = [...prev.holdings];

      if (trade.side === 'buy') {
        if (existing) {
          const totalShares = existing.shares + trade.shares;
          const weightedAvg =
            (existing.shares * existing.avgCost + netSettlement) / totalShares;
          nextHoldings = nextHoldings.map((h) =>
            h.symbol === trade.symbol
              ? {
                  ...h,
                  shares: Number(totalShares.toFixed(6)),
                  avgCost: Number(weightedAvg.toFixed(4)),
                }
              : h
          );
        } else {
          nextHoldings.push({
            id: `h-${trade.symbol}-${now}`,
            accountId: trade.accountId,
            symbol: trade.symbol,
            schemeCode: trade.schemeCode,
            name: trade.name,
            sector: trade.sector,
            assetClass: trade.assetClass,
            shares: trade.shares,
            avgCost: Number(((grossTotal + fee) / trade.shares).toFixed(4)),
          });
        }
      } else if (existing) {
        const remaining = existing.shares - trade.shares;
        if (remaining <= 0.0001) {
          nextHoldings = nextHoldings.filter((h) => h.symbol !== trade.symbol);
        } else {
          nextHoldings = nextHoldings.map((h) =>
            h.symbol === trade.symbol
              ? { ...h, shares: Number(remaining.toFixed(6)) }
              : h
          );
        }
      }

      const targetAccId =
        trade.accountId ??
        prev.accounts.find((a) => a.type === 'brokerage')?.id ??
        prev.accounts[0]?.id;

      const nextAccounts = prev.accounts.map((a) => {
        if (a.id !== targetAccId) return a;
        const nextBal =
          trade.side === 'buy'
            ? Math.max(0, subMoney(a.balance, netSettlement))
            : addMoney(a.balance, netSettlement);
        return {
          ...a,
          balance: nextBal,
          version: (a.version ?? 1) + 1,
          updatedAt: now,
        };
      });
      const summary = computeAccountBalances(nextAccounts);

      const newTrade = {
        id: `tr-${now}`,
        accountId: targetAccId,
        symbol: trade.symbol,
        name: trade.name,
        side: trade.side,
        shares: trade.shares,
        price: roundMoney(trade.priceINR),
        fee,
        date: new Date().toISOString().slice(0, 10),
        notes: trade.notes,
      };

      return {
        ...prev,
        accounts: nextAccounts,
        holdings: nextHoldings,
        trades: [newTrade, ...prev.trades],
        syncQueue: enqueueSync(prev.syncQueue, 'holding', trade.symbol),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });

    if (!quotes[trade.symbol]) {
      const nextQuote = buildUnavailableQuote(trade.symbol, undefined, trade.name);
      setQuotes((prev) => ({ ...prev, [trade.symbol]: nextQuote }));
      void fetchQuote(trade.symbol, {
        provider: state.settings.marketProvider,
        accountMode: session.accountMode,
        schemeCode: trade.schemeCode,
        previousQuote: nextQuote,
      }).then((q) => setQuotes((prev) => ({ ...prev, [trade.symbol]: q })));
    }
  };

  const handleAddSip = (sipInput: Omit<SipPlan, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `sip-${Date.now()}`;
      return {
        ...prev,
        sips: [...prev.sips, { ...sipInput, id }],
        syncQueue: enqueueSync(prev.syncQueue, 'sip', id),
      };
    });
  };

  const handleExecuteSip = (sip: SipPlan) => {
    const liveNav = quotes[sip.symbol]?.price;
    const existingHolding = state.holdings.find((h) => h.symbol === sip.symbol);
    const nav = liveNav && liveNav > 0 ? liveNav : existingHolding?.avgCost ?? 100;
    const units = Number((sip.monthlyAmount / nav).toFixed(4));
    const todayISO = new Date().toISOString().slice(0, 10);

    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      let nextHoldings = [...prev.holdings];
      if (existingHolding) {
        const totalUnits = existingHolding.shares + units;
        const avg =
          (existingHolding.shares * existingHolding.avgCost + sip.monthlyAmount) / totalUnits;
        nextHoldings = nextHoldings.map((h) =>
          h.symbol === sip.symbol
            ? { ...h, shares: Number(totalUnits.toFixed(6)), avgCost: Number(avg.toFixed(4)) }
            : h
        );
      } else {
        nextHoldings.push({
          id: `h-${sip.symbol}-${now}`,
          symbol: sip.symbol,
          schemeCode: sip.schemeCode,
          name: sip.fundName,
          sector: 'Mutual Fund',
          assetClass: 'Mutual Fund',
          shares: units,
          avgCost: nav,
        });
      }

      const fundingAcc =
        prev.accounts.find((a) => a.id === sip.accountId) ??
        prev.accounts.find((a) => a.type === 'savings') ??
        prev.accounts[0];

      const nextAccounts = prev.accounts.map((a) =>
        a.id === fundingAcc?.id
          ? {
              ...a,
              balance: Math.max(0, subMoney(a.balance, sip.monthlyAmount)),
              version: (a.version ?? 1) + 1,
              updatedAt: now,
            }
          : a
      );
      const summary = computeAccountBalances(nextAccounts);

      return {
        ...prev,
        accounts: nextAccounts,
        holdings: nextHoldings,
        trades: [
          {
            id: `tr-sip-${now}`,
            accountId: fundingAcc?.id,
            symbol: sip.symbol,
            name: sip.fundName,
            side: 'sip',
            shares: units,
            price: nav,
            date: todayISO,
            notes: 'Monthly SIP installment',
          },
          ...prev.trades,
        ],
        sips: prev.sips.map((s) =>
          s.id === sip.id ? { ...s, lastExecutedMonth: currentMonthKey } : s
        ),
        syncQueue: enqueueSync(prev.syncQueue, 'sip', sip.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleToggleSip = (sipId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            sips: prev.sips.map((s) => (s.id === sipId ? { ...s, active: !s.active } : s)),
          }
        : prev
    );
  };

  const handleApplyCorporateAction = (caInput: Omit<CorporateAction, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const target = prev.holdings.find((h) => h.symbol === caInput.symbol);
      if (!target) return prev;

      let nextHoldings = [...prev.holdings];
      let nextAccounts = [...prev.accounts];
      const nextTransactions = [...prev.transactions];
      const nextTrades = [...prev.trades];

      if (caInput.actionType === 'split') {
        const multiplier = caInput.ratioNum / Math.max(0.01, caInput.ratioDen);
        nextHoldings = nextHoldings.map((h) =>
          h.symbol === caInput.symbol
            ? {
                ...h,
                shares: Number((h.shares * multiplier).toFixed(6)),
                avgCost: Number((h.avgCost / multiplier).toFixed(4)),
              }
            : h
        );
      } else if (caInput.actionType === 'bonus') {
        const multiplier = 1 + caInput.ratioNum / Math.max(0.01, caInput.ratioDen);
        nextHoldings = nextHoldings.map((h) =>
          h.symbol === caInput.symbol
            ? {
                ...h,
                shares: Number((h.shares * multiplier).toFixed(6)),
                avgCost: Number((h.avgCost / multiplier).toFixed(4)),
              }
            : h
        );
      } else if (caInput.actionType === 'dividend' && caInput.cashPerShare > 0) {
        const totalDividend = roundMoney(target.shares * caInput.cashPerShare);
        const bankAcc =
          prev.accounts.find((a) => a.type === 'savings' || a.type === 'brokerage') ??
          prev.accounts[0];
        if (bankAcc) {
          const tx: Transaction = {
            id: `tx-div-${now}`,
            title: `Dividend — ${target.symbol} (₹${caInput.cashPerShare}/sh)`,
            amount: totalDividend,
            type: 'income',
            category: 'Dividends',
            date: caInput.date,
            accountId: bankAcc.id,
            account: `${bankAcc.name} •${bankAcc.mask}`,
            notes: caInput.notes,
            idempotencyKey: `div-${target.symbol}-${caInput.date}-${now}`,
            version: 1,
            updatedAt: now,
          };
          nextAccounts = applyTxBalanceDelta(nextAccounts, tx, 1);
          nextTransactions.unshift(tx);
        }
        nextTrades.unshift({
          id: `tr-div-${now}`,
          symbol: target.symbol,
          name: target.name,
          side: 'dividend',
          shares: target.shares,
          price: caInput.cashPerShare,
          date: caInput.date,
          notes: caInput.notes ?? 'Cash dividend credited',
        });
      }

      const caId = `ca-${now}`;
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        holdings: nextHoldings,
        transactions: nextTransactions,
        trades: nextTrades,
        corporateActions: [{ ...caInput, id: caId }, ...prev.corporateActions],
        syncQueue: enqueueSync(prev.syncQueue, 'corporate_action', caId),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleUpdateBudgetLimit = (budgetId: string, newLimitINR: number) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            budgets: prev.budgets.map((b) =>
              b.id === budgetId ? { ...b, monthlyLimit: roundMoney(newLimitINR) } : b
            ),
            syncQueue: enqueueSync(prev.syncQueue, 'budget', budgetId),
          }
        : prev
    );
  };

  const handleAddBudgetCategory = (name: string, limitINR: number) => {
    const palette = ['#0f52ba', '#15803d', '#b45309', '#5e5ce6', '#0284c7'];
    setState((prev) => {
      if (!prev) return prev;
      if (prev.budgets.some((b) => b.name.toLowerCase() === name.toLowerCase())) return prev;
      const id = `b-${Date.now()}`;
      return {
        ...prev,
        budgets: [
          ...prev.budgets,
          {
            id,
            name,
            monthlyLimit: roundMoney(limitINR),
            accentHex: palette[prev.budgets.length % palette.length],
          },
        ],
        syncQueue: enqueueSync(prev.syncQueue, 'budget', id),
      };
    });
  };

  const handleAddSubscription = (subInput: Omit<SubscriptionItem, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `sub-${Date.now()}`;
      return {
        ...prev,
        subscriptions: [{ ...subInput, id }, ...prev.subscriptions],
        syncQueue: enqueueSync(prev.syncQueue, 'subscription', id),
      };
    });
  };

  const handleToggleSubscriptionStatus = (subId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            subscriptions: prev.subscriptions.map((s) =>
              s.id === subId
                ? {
                    ...s,
                    status: s.status === 'active' ? 'paused' : 'active',
                  }
                : s
            ),
            syncQueue: enqueueSync(prev.syncQueue, 'subscription', subId, 'upsert'),
          }
        : prev
    );
  };

  const handleDeleteSubscription = (subId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            subscriptions: prev.subscriptions.filter((s) => s.id !== subId),
            syncQueue: enqueueSync(prev.syncQueue, 'subscription', subId, 'delete'),
          }
        : prev
    );
  };

  const handleAddDocument = (docInput: Omit<FinancialDocument, 'id' | 'createdAt'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `doc-${Date.now()}`;
      return {
        ...prev,
        documents: [{ ...docInput, id, createdAt: Date.now() }, ...prev.documents],
        syncQueue: enqueueSync(prev.syncQueue, 'document', id),
      };
    });
  };

  const handleDeleteDocument = (docId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            documents: prev.documents.filter((d) => d.id !== docId),
            syncQueue: enqueueSync(prev.syncQueue, 'document', docId, 'delete'),
          }
        : prev
    );
  };

  const handleAddBill = (billInput: Omit<RecurringBill, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `bill-${Date.now()}`;
      return {
        ...prev,
        bills: [...prev.bills, { ...billInput, id }],
        syncQueue: enqueueSync(prev.syncQueue, 'bill', id),
      };
    });
  };

  const handleMarkBillPaid = (bill: RecurringBill) => {
    const todayISO = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const acc =
        prev.accounts.find((a) => a.id === bill.accountId) ??
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];
      const expenseTx: Transaction = {
        id: `tx-bill-${now}`,
        title: bill.title,
        amount: roundMoney(bill.amount),
        type: 'expense',
        category: bill.category,
        date: todayISO,
        accountId: acc?.id ?? 'acc-hdfc',
        account: acc ? `${acc.name} •${acc.mask}` : 'Primary Account',
        notes: 'Paid recurring bill',
        billId: bill.id,
        idempotencyKey: `bill-${bill.id}-${currentMonthKey}`,
        version: 1,
        updatedAt: now,
      };
      const nextAccounts = applyTxBalanceDelta(prev.accounts, expenseTx, 1);
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: [expenseTx, ...prev.transactions],
        bills: prev.bills.map((b) =>
          b.id === bill.id
            ? {
                ...b,
                lastPaidMonth: currentMonthKey,
                dueDate: advanceBillDueDate(b.dueDate, b.cadence),
              }
            : b
        ),
        syncQueue: enqueueSync(prev.syncQueue, 'bill', bill.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleDeleteBill = (billId: string) => {
    setState((prev) =>
      prev ? { ...prev, bills: prev.bills.filter((b) => b.id !== billId) } : prev
    );
  };

  const handleAddWatchlistSymbol = (sym: string) => {
    const upper = sym.trim().toUpperCase();
    if (!upper) return;
    setState((prev) => {
      if (!prev || prev.watchlist.includes(upper)) return prev;
      return { ...prev, watchlist: [upper, ...prev.watchlist] };
    });
    if (!quotes[upper]) {
      const placeholder = buildUnavailableQuote(upper);
      setQuotes((prev) => ({ ...prev, [upper]: placeholder }));
      void fetchQuote(upper, {
        provider: state.settings.marketProvider,
        accountMode: session.accountMode,
        previousQuote: placeholder,
      }).then((q) => setQuotes((prev) => ({ ...prev, [upper]: q })));
    }
  };

  const handleRemoveWatchlistSymbol = (sym: string) => {
    setState((prev) =>
      prev ? { ...prev, watchlist: prev.watchlist.filter((s) => s !== sym) } : prev
    );
  };

  const handleAddPriceAlert = (alertInput: Omit<PriceAlert, 'id'>) => {
    setState((prev) => {
      if (!prev) return prev;
      const id = `al-${Date.now()}`;
      return {
        ...prev,
        priceAlerts: [{ ...alertInput, id }, ...prev.priceAlerts],
        syncQueue: enqueueSync(prev.syncQueue, 'alert', id),
      };
    });
  };

  const handleToggleAlert = (alertId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            priceAlerts: prev.priceAlerts.map((a) =>
              a.id === alertId ? { ...a, active: !a.active } : a
            ),
          }
        : prev
    );
  };

  const handleDeleteAlert = (alertId: string) => {
    setState((prev) =>
      prev
        ? { ...prev, priceAlerts: prev.priceAlerts.filter((a) => a.id !== alertId) }
        : prev
    );
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            syncQueue: enqueueSync(prev.syncQueue, 'profile', session.userId),
            settings: { ...prev.settings, ...patch },
          }
        : prev
    );
  };

  const handleUpdateNotificationPrefs = (patch: Partial<NotificationPreferences>) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            notificationPrefs: { ...prev.notificationPrefs, ...patch },
            syncQueue: enqueueSync(prev.syncQueue, 'profile', session.userId),
          }
        : prev
    );
  };

  const handleUpdateWidgets = (nextWidgets: DashboardWidgetConfig[]) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            settings: { ...prev.settings, dashboardWidgets: nextWidgets },
          }
        : prev
    );
  };

  const handleSendTestNotification = () => {
    const title = 'Meridian price & bill alerts active';
    const body = 'Reminders and threshold notifications are active for your workspace.';
    const pushed = state.notificationPrefs.browserPushEnabled
      ? fireBrowserNotification(title, body)
      : false;
    const notif: NotificationDeliveryRecord = {
      id: `notif-test-${Date.now()}`,
      channel: pushed ? 'web_push' : 'in_app',
      title,
      body,
      kind: 'system',
      deliveredAt: Date.now(),
      read: false,
    };
    setState((prev) =>
      prev ? { ...prev, notifications: [notif, ...prev.notifications].slice(0, 60) } : prev
    );
  };

  const handleMarkAllRead = () => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            notifications: prev.notifications.map((n) => ({ ...n, read: true })),
          }
        : prev
    );
  };

  const handleResetWorkspace = () => {
    void resetPersistedState(session.userId, session.accountMode).then((fresh) => {
      setState(fresh);
    });
  };

  const handleDeleteAccountData = () => {
    void deleteAllUserData(session.userId, session.accountMode).then(() => handleSignOut());
  };

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const currentAppRoute: AppRoute = route === '/app/calendar' ? '/app/planner' : route.startsWith('/app') ? route : '/app/overview';
  const page = APP_NAV_ITEMS.find(item => item.route === currentAppRoute) ?? APP_NAV_ITEMS[0];
  const dialogOpen = cmdkOpen || authModalOpen || txModalOpen || accountModalOpen ||
    reconcileAccount !== null || docModalOpen || goalModalOpen || onboardingOpen ||
    csvImportOpen || sipModalOpen || corpActionModalOpen || tradeModalState.open ||
    billModalOpen || alertModalSymbol !== null;
  const collapsed = !compact && state.settings.sidebarCollapsed;

  const displayControls = (
    <>
      <button
        type="button"
        className={compact ? 'nav-item' : 'icon-btn icon-btn-surface'}
        onClick={() =>
          handleUpdateSettings({ privacyMode: !state.settings.privacyMode })
        }
        title={state.settings.privacyMode ? 'Show amounts' : 'Hide amounts'}
        aria-label={
          state.settings.privacyMode ? 'Show amounts' : 'Hide amounts'
        }
      >
        {state.settings.privacyMode ? <EyeOff size={16} /> : <Eye size={16} />}
        {compact && (state.settings.privacyMode ? "Show amounts" : "Hide amounts")}
      </button>

      <button
        type="button"
        className={compact ? 'nav-item' : 'icon-btn icon-btn-surface'}
        onClick={() =>
          handleUpdateSettings({
            theme: state.settings.theme === 'light' ? 'dark' : 'light',
          })
        }
        title={`Switch to ${state.settings.theme === 'light' ? 'dark' : 'light'} theme`}
        aria-label={`Switch to ${state.settings.theme === 'light' ? 'dark' : 'light'} theme`}
      >
        {state.settings.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        {compact && (state.settings.theme === "light" ? "Switch to dark theme" : "Switch to light theme")}
      </button>
    </>
  );

  return (
    <div className="app-shell">
      {/* Collapsible Desktop Sidebar & Mobile Drawer */}
      <a inert={dialogOpen || mobileNavOpen} className="skip-main" href="#workspace-main">Skip to content</a>
      {mobileNavOpen && <div className="drawer-shade" onClick={() => setMobileNavOpen(false)} />}
      <aside
        ref={drawer}
        id="workspace-menu"
        inert={dialogOpen || (compact && !mobileNavOpen)}
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileNavOpen ? 'mobile-open' : ''
        }`}
        aria-label="Primary workspace navigation"
      >
        <div className="brand-row">
          <div className="brand-identity">
            <img className="brand-mark" src="/meridian.svg" alt="" />
            <div className="brand-copy">
              <div className="brand-name">Meridian</div>
              <div className="brand-sub">
                {session.accountMode === 'demo' ? 'Demo Sandbox' : 'Personal finance'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            onClick={() => compact ? setMobileNavOpen(false) :
              handleUpdateSettings({ sidebarCollapsed: !state.settings.sidebarCollapsed })
            }
            title={compact ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={compact ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {compact ? <X size={18} /> : collapsed ? (
              <ChevronRight size={15} />
            ) : (
              <ChevronLeft size={15} />
            )}
          </button>
        </div>

        <div className="sidebar-section-label">Workspace</div>
        {!collapsed && (
          <div style={{ padding: '0 12px 8px' }}>
            <select
              className="select"
              style={{ fontSize: 12.5, minHeight: 32 }}
              value={state.activeWorkspaceId ?? 'ws-personal'}
              aria-label="Active financial workspace"
              onChange={(e) =>
                setState((prev) =>
                  prev ? { ...prev, activeWorkspaceId: e.target.value } : prev
                )
              }
            >
              <option value="ws-personal">Personal Finances</option>
              <option value="ws-business">Business Finances</option>
              <option value="ws-freelance">Freelance Studio</option>
              <option value="ws-household">Household Shared</option>
            </select>
          </div>
        )}
        <nav className="nav-list">
          {APP_NAV_ITEMS.map((item, idx) => {
            const prevSection = idx > 0 ? APP_NAV_ITEMS[idx - 1].section : null;
            const showHeader = item.section !== prevSection;
            const Icon = item.icon;
            const active = currentAppRoute === item.route;
            let badge: number | null = null;
            if (item.route === '/app/transactions') badge = state.transactions.length;
            if (item.route === '/app/accounts') badge = state.accounts.length;
            if (item.route === '/app/investments') badge = state.holdings.length;
            if (item.route === '/app/goals') badge = state.goals.length;

            return (
              <React.Fragment key={item.route}>
                {showHeader && (
                  <div className="sidebar-section-label" style={{ marginTop: idx === 0 ? 0 : 8 }}>
                    {item.section}
                  </div>
                )}
                <button
                  type="button"
                  className={`nav-item ${active ? 'active' : ''}`}
                  title={item.hint}
                  aria-label={item.label}
                  onClick={() => {
                    navigate(item.route);
                    setMobileNavOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                  <span className="nav-label">{item.label}</span>
                  {badge !== null && badge > 0 && <span className="nav-badge tabular">{badge}</span>}
                </button>
              </React.Fragment>
            );
          })}
          {compact && displayControls}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => setAuthModalOpen(true)}
          >
            <UserCheck size={15} aria-hidden="true" />
            <span className="sidebar-footer-text" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {session.accountMode === 'demo' ? 'Sign in (Real Auth)' : session.fullName}
            </span>
          </button>

          <button
            type="button"
            className="live-pill"
            onClick={() => void refreshAllQuotes()}
            title="Refresh portfolio quotes"
          >
            <span
              className={`live-dot ${isRefreshingQuotes ? '' : 'paused'}`}
              aria-hidden="true"
            />
            <span className="sidebar-footer-text">
              {session.accountMode === 'demo'
                ? 'Sandbox quotes'
                : isRefreshingQuotes
                ? 'Syncing quotes…'
                : `${state.holdings.length} positions tracked`}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area" inert={dialogOpen || mobileNavOpen}>
        {session.accountMode === 'demo' && (
          <div className="demo-banner">
            <span>
              <strong>Demo Sandbox active</strong> — sample INR balances &amp; sandbox market quotes are
              isolated locally.
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'inherit', padding: '2px 8px' }}
              onClick={() => setAuthModalOpen(true)}
            >
              Sign in
            </button>
          </div>
        )}

        <header className="mobile-only-shell mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {['/app/accounts', '/app/budgets', '/app/goals', '/app/planner', '/app/inbox', '/app/automations', '/app/reports'].includes(currentAppRoute) ? (
              <button
                type="button"
                className="icon-btn icon-btn-surface"
                onClick={() => navigate('/app/settings')}
                aria-label="Back to You"
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <img src="/meridian.svg" alt="Meridian" width={30} height={30} style={{ borderRadius: 8, flexShrink: 0 }} />
            )}
            <span className="mobile-topbar-title">{page.label}</span>
          </div>
          <div className="mobile-topbar-actions">
            <button
              type="button"
              className="icon-btn icon-btn-surface"
              onClick={() => handleUpdateSettings({ privacyMode: !state.settings.privacyMode })}
              aria-label={state.settings.privacyMode ? 'Disable privacy mask' : 'Hide monetary amounts'}
            >
              {state.settings.privacyMode ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              aria-label="Add transaction"
            >
              <Plus size={15} aria-hidden="true" />
            </button>
          </div>
        </header>

        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn icon-btn-surface mobile-only"
              onClick={() => setMobileNavOpen((o) => !o)}
              ref={menuTrigger}
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-menu"
              aria-label="Open menu"
            >
              {mobileNavOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
            <h1 className="page-title">{page.label}</h1>

            <button
              type="button"
              className="cmdk-trigger"
              onClick={() => setCmdkOpen(true)}
              aria-label="Search pages, actions and records"
            >
              <Search size={14} aria-hidden="true" />
              <span style={{ flex: 1, textAlign: 'left' }}>
                Search pages, actions and records
              </span>
              <span className="keycap">{/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</span>
            </button>
          </div>

          <div className="topbar-actions">
            {!compact && displayControls}
            <div className="popover-wrap" ref={notifWrapRef}>
              <button
                type="button"
                className="icon-btn icon-btn-surface"
                onClick={() => setNotifOpen((o) => !o)}
                title="Notifications"
                aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                aria-expanded={notifOpen}
                aria-controls="notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="notif-count-badge tabular">{unreadCount}</span>
                )}
              </button>

              <div className={`notif-popover ${notifOpen ? 'open' : ''}`} role="dialog" id="notifications" aria-label="Notifications" inert={!notifOpen}>
                <div
                  style={{
                    padding: '12px 14px',
                    borderBottom: '1px solid var(--hairline)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>Notifications</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleMarkAllRead}
                  >
                    Mark all read
                  </button>
                </div>
                <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                  {state.notifications.length === 0 ? (
                    <div
                      style={{
                        padding: 20,
                        textAlign: 'center',
                        color: 'var(--text-3)',
                        fontSize: 13,
                      }}
                    >
                      No notifications delivered yet.
                    </div>
                  ) : (
                    state.notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--hairline)',
                          background: n.read ? 'transparent' : 'var(--accent-tint)',
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>
                          {n.body}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm quick-transaction"
              aria-label="Add transaction"
              title="Add transaction"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add transaction</span>
            </button>
          </div>
        </header>

        <main className="content-container" id="workspace-main" tabIndex={-1}>
          {currentAppRoute === '/app/overview' && !state.accounts.length ? (
            <div className="first-account">
              <div><strong>Start with an account</strong>
                <p>Add a bank account, wallet or card and enter its balance. Then record your first transaction.</p>
              </div>
              <button className="btn btn-primary" onClick={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}>Add account</button>
            </div>
          ) : <p className="page-hint" role="status">{page.hint}</p>}
          <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-2)' }}>Loading workspace view…</div>}>
          {currentAppRoute === '/app/overview' && (
            isMobile ? (
              <MobileOverviewView
                accounts={state.accounts}
                transactions={state.transactions}
                buckets={state.virtualBuckets ?? []}
                bills={state.bills}
                portfolio={portfolio}
                currency={state.settings.currency}
                privacyMode={state.settings.privacyMode}
                currentMonthKey={currentMonthKey}
                onNavigate={navigate}
                onOpenAddTransaction={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
                onOpenImportCsv={() => setCsvImportOpen(true)}
                onEditTransaction={(tx) => {
                  setEditingTx(tx);
                  setTxModalOpen(true);
                }}
              />
            ) : (
            <OverviewView
              accounts={state.accounts}
              transactions={state.transactions}
              budgets={state.budgets}
              goals={state.goals}
              bills={state.bills}
              subscriptions={state.subscriptions}
              sips={state.sips}
              portfolio={portfolio}
              portfolioXirr={portfolioXirr}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              widgets={state.settings.dashboardWidgets}
              currentMonthKey={currentMonthKey}
              prevMonthKey={prevMonthKey}
              recentMonthKeys={recentMonthKeys}
              onNavigate={navigate}
              onUpdateWidgets={handleUpdateWidgets}
              onOpenAddTransaction={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              onOpenImportCsv={() => setCsvImportOpen(true)}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onOpenTrade={() => setTradeModalState({ open: true, side: 'buy' })}
              onMarkBillPaid={handleMarkBillPaid}
            />
            )
          )}

          {currentAppRoute === '/app/inbox' && (
            <InboxView
              transactions={state.transactions}
              bills={state.bills}
              budgets={state.budgets}
              syncQueue={state.syncQueue}
              unallocatedIncome={state.allocationPlan?.unallocatedIncome ?? 0}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              currentMonthKey={currentMonthKey}
              onNavigate={navigate}
              onApproveTransactionCategory={(txId, category, shouldCreateRule) => {
                setState((prev) => {
                  if (!prev) return prev;
                  const target = prev.transactions.find((t) => t.id === txId);
                  const nextRules =
                    shouldCreateRule && target
                      ? [
                          createRuleFromCorrection({
                            title: target.title,
                            category,
                            workspaceId: prev.activeWorkspaceId,
                          }),
                          ...(prev.categorizationRules ?? []),
                        ]
                      : prev.categorizationRules;
                  return {
                    ...prev,
                    categorizationRules: nextRules,
                    transactions: prev.transactions.map((t) =>
                      t.id === txId ? { ...t, category, needsReview: false } : t
                    ),
                  };
                });
              }}
            />
          )}

          {currentAppRoute === '/app/automations' && (
            <AutomationsView
              rules={automationRules}
              onAddRule={(r) =>
                setAutomationRules((prev) => [
                  { ...r, id: `auto-${Date.now()}`, executionCount: 0 },
                  ...prev,
                ])
              }
              onToggleRule={(id) =>
                setAutomationRules((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
                )
              }
              onDeleteRule={(id) =>
                setAutomationRules((prev) => prev.filter((r) => r.id !== id))
              }
            />
          )}

          {currentAppRoute === '/app/transactions' && (
            isMobile ? (
              <MobileTransactionsView
                transactions={state.transactions}
                currency={state.settings.currency}
                privacyMode={state.settings.privacyMode}
                onOpenAddTransaction={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
                onEditTransaction={(tx) => {
                  setEditingTx(tx);
                  setTxModalOpen(true);
                }}
              />
            ) : (
            <TransactionsView
              transactions={state.transactions}
              accounts={state.accounts}
              bills={state.bills}
              documents={state.documents}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              currentMonthKey={currentMonthKey}
              recentMonthKeys={recentMonthKeys}
              onOpenAddTransaction={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              onOpenImportCsv={() => setCsvImportOpen(true)}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onDeleteTransaction={handleDeleteTransaction}
              onOpenAddBill={() => setBillModalOpen(true)}
              onMarkBillPaid={handleMarkBillPaid}
              onDeleteBill={handleDeleteBill}
              onOpenAddDocument={() => setDocModalOpen(true)}
              onDeleteDocument={handleDeleteDocument}
            />
            )
          )}

          {currentAppRoute === '/app/accounts' && (
            <AccountsView
              accounts={state.accounts}
              transactions={state.transactions}
              reconciliations={state.reconciliations}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              onOpenAddAccount={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onEditAccount={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onOpenReconcile={(acc) => setReconcileAccount(acc)}
              onPayLiability={handlePayLiability}
            />
          )}

          {currentAppRoute === '/app/budgets' && (
            <BudgetsView
              budgets={state.budgets}
              transactions={state.transactions}
              subscriptions={state.subscriptions}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              currentMonthKey={currentMonthKey}
              onUpdateBudgetLimit={handleUpdateBudgetLimit}
              onAddBudgetCategory={handleAddBudgetCategory}
              onAddSubscription={handleAddSubscription}
              onToggleSubscriptionStatus={handleToggleSubscriptionStatus}
              onDeleteSubscription={handleDeleteSubscription}
            />
          )}

          {currentAppRoute === '/app/investments' && (
            isMobile ? (
              <MobilePortfolioView
                portfolio={portfolio}
                portfolioXirr={portfolioXirr}
                quotes={quotes}
                currency={state.settings.currency}
                privacyMode={state.settings.privacyMode}
                isRefreshing={isRefreshingQuotes}
                onRefreshQuotes={() => void refreshAllQuotes()}
                onOpenTrade={(symbol) => setTradeModalState({ open: true, symbol, side: 'buy' })}
              />
            ) : (
            <PortfolioView
              portfolio={portfolio}
              portfolioXirr={portfolioXirr}
              quotes={quotes}
              watchlist={state.watchlist}
              trades={state.trades}
              sips={state.sips}
              corporateActions={state.corporateActions}
              priceAlerts={state.priceAlerts}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              marketProvider={state.settings.marketProvider}
              accountMode={session.accountMode}
              currentMonthKey={currentMonthKey}
              isRefreshing={isRefreshingQuotes}
              onRefreshQuotes={() => void refreshAllQuotes()}
              onOpenTrade={(symbol, side = 'buy') =>
                setTradeModalState({ open: true, symbol, side })
              }
              onOpenAddAlert={(symbol) => setAlertModalSymbol(symbol ?? '')}
              onToggleAlert={handleToggleAlert}
              onDeleteAlert={handleDeleteAlert}
              onAddWatchlistSymbol={handleAddWatchlistSymbol}
              onRemoveWatchlistSymbol={handleRemoveWatchlistSymbol}
              onOpenAddSip={() => setSipModalOpen(true)}
              onExecuteSip={handleExecuteSip}
              onToggleSip={handleToggleSip}
              onOpenCorporateAction={() => setCorpActionModalOpen(true)}
            />
            )
          )}

          {currentAppRoute === '/app/goals' && (
            <GoalsView
              goals={state.goals}
              startingWealth={subMoney(
                addMoney(accSummary.totalAssetsCash, portfolio.totalMarketValue),
                accSummary.totalLiabilities
              )}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              onOpenAddGoal={() => setGoalModalOpen(true)}
              onContributeGoal={handleContributeGoal}
            />
          )}

          {currentAppRoute === '/app/planner' && (
            <CalendarView
              accounts={state.accounts}
              transactions={state.transactions}
              bills={state.bills}
              subscriptions={state.subscriptions}
              sips={state.sips}
              goals={state.goals}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              currentMonthKey={currentMonthKey}
            />
          )}

          {currentAppRoute === '/app/money-plan' && (
            isMobile ? (
              <MobileMoneyPlanView
                buckets={state.virtualBuckets ?? []}
                unallocatedIncome={state.allocationPlan?.unallocatedIncome ?? 0}
                currency={state.settings.currency}
                privacyMode={state.settings.privacyMode}
                onAutoAllocate={() => navigate('/app/money-plan')}
              />
            ) : (
            <MoneyPlanView
              buckets={state.virtualBuckets ?? []}
              unallocatedIncome={state.allocationPlan?.unallocatedIncome ?? 0}
              hasAccounts={state.accounts.length > 0}
              onRecordIncome={() => {
                if (!state.accounts.length) {
                  setEditingAccount(null);
                  setAccountModalOpen(true);
                  return;
                }
                setEditingTx(null);
                setIncomeEntry(true);
                setTxModalOpen(true);
              }}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              onOpenOnboarding={() => setOnboardingOpen(true)}
              onAddBucket={(name, targetAmount) => {
                const id = crypto.randomUUID();
                setState(prev => {
                  const buckets = prev?.virtualBuckets ?? [];
                  if (!prev || buckets.some(b => b.name.toLowerCase() === name.toLowerCase())) return prev;
                  return {
                    ...prev,
                    virtualBuckets: [...buckets, {
                      id, name, category: name, targetAmount,
                      workspaceId: prev.activeWorkspaceId ?? 'ws-personal',
                      allocatedAmount: 0, spentAmount: 0, rolloverBalance: 0,
                      priority: buckets.length + 1, resetPolicy: 'rollover', accentHex: '#0f52ba',
                    }],
                  };
                });
              }}
              onRedistribute={(fromId, toId, amt) =>
                setState((prev) =>
                  prev
                    ? {
                        ...prev,
                        virtualBuckets: redistributeBuckets(
                          prev.virtualBuckets ?? [],
                          fromId,
                          toId,
                          amt
                        ),
                      }
                    : prev
                )
              }
              onApplyAllocation={(mode, assignments) =>
                setState(prev => prev ? applyAllocation(prev, mode, assignments) : prev)
              }
              onClosePeriod={() =>
                setState((prev) => (prev ? closeFinancialPeriod(prev) : prev))
              }
            />
            )
          )}

          {currentAppRoute === '/app/reports' && (
            <ReportsView
              transactions={state.transactions}
              budgets={state.budgets}
              portfolio={portfolio}
              portfolioXirr={portfolioXirr}
              cashBalance={accSummary.liquidCash}
              currency={state.settings.currency}
              privacyMode={state.settings.privacyMode}
              currentMonthKey={currentMonthKey}
              recentMonthKeys={recentMonthKeys}
            />
          )}

          {currentAppRoute === '/app/settings' && (
            isMobile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <MobileYouView
                  session={session}
                  activeWorkspaceId={state.activeWorkspaceId ?? 'ws-personal'}
                  onChangeWorkspace={(wsId) =>
                    setState((prev) => (prev ? { ...prev, activeWorkspaceId: wsId } : prev))
                  }
                  onNavigate={navigate}
                />
                <SettingsView
                  session={session}
                  settings={state.settings}
                  notificationPrefs={state.notificationPrefs}
                  notifications={state.notifications}
                  fullState={state}
                  isSyncing={isSyncing}
                  onNavigate={navigate}
                  onUpdateSettings={handleUpdateSettings}
                  onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
                  onSendTestNotification={handleSendTestNotification}
                  onFlushSync={() => void handleFlushSync()}
                  onResetWorkspace={handleResetWorkspace}
                  onDeleteAccountData={handleDeleteAccountData}
                  onSignOut={() => void handleSignOut()}
                />
              </div>
            ) : (
            <SettingsView
              session={session}
              settings={state.settings}
              notificationPrefs={state.notificationPrefs}
              notifications={state.notifications}
              fullState={state}
              isSyncing={isSyncing}
              onNavigate={navigate}
              onUpdateSettings={handleUpdateSettings}
              onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
              onSendTestNotification={handleSendTestNotification}
              onFlushSync={() => void handleFlushSync()}
              onResetWorkspace={handleResetWorkspace}
              onDeleteAccountData={handleDeleteAccountData}
              onSignOut={() => void handleSignOut()}
            />
            )
          )}
          </Suspense>
        </main>
      </div>

      {/* Undo snackbar */}
      {undoTx && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 110,
            background: 'var(--text)',
            color: 'var(--surface)',
            padding: '10px 16px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            boxShadow: 'var(--sh-overlay)',
            fontSize: 13,
          }}
        >
          <span>Deleted &ldquo;{undoTx.title}&rdquo;</span>
          <button
            type="button"
            className="btn btn-sm"
            style={{ background: 'var(--accent)', color: '#fff', padding: '4px 10px' }}
            onClick={handleUndoDelete}
          >
            Undo
          </button>
        </div>
      )}

      <MobileTabBar currentRoute={currentAppRoute} onNavigate={navigate} />

      {/* Command Palette & Modals */}
      <CommandPalette
        pages={APP_NAV_ITEMS}
        open={cmdkOpen}
        onClose={() => setCmdkOpen(false)}
        accounts={state.accounts}
        transactions={state.transactions}
        holdings={state.holdings}
        goals={state.goals}
        currency={state.settings.currency}
        privacyMode={state.settings.privacyMode}
        onNavigate={navigate}
        onAction={(action) => {
          if (action === 'new_tx') {
            setEditingTx(null);
            setTxModalOpen(true);
          } else if (action === 'import_csv') {
            setCsvImportOpen(true);
          } else if (action === 'new_account') {
            setEditingAccount(null);
            setAccountModalOpen(true);
          } else if (action === 'toggle_privacy') {
            handleUpdateSettings({ privacyMode: !state.settings.privacyMode });
          } else if (action === 'toggle_theme') {
            handleUpdateSettings({
              theme: state.settings.theme === 'light' ? 'dark' : 'light',
            });
          }
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <TransactionModal
        startWithIncome={incomeEntry}
        bucketCategories={state.virtualBuckets?.map(b => b.category)}
        open={txModalOpen && !accountModalOpen}
        onClose={() => {
          setIncomeEntry(false);
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        budgets={state.budgets}
        accounts={state.accounts}
        currency={state.settings.currency}
        editingTransaction={editingTx}
        onSave={handleSaveTransaction}
        onRequestAddAccount={() => {
          setEditingAccount(null);
          setAccountModalOpen(true);
        }}
      />

      <AccountModal
        open={accountModalOpen}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        currency={state.settings.currency}
        editingAccount={editingAccount}
        onSave={handleSaveAccount}
      />

      <ReconcileModal
        open={reconcileAccount !== null}
        onClose={() => setReconcileAccount(null)}
        account={reconcileAccount}
        transactions={state.transactions}
        currency={state.settings.currency}
        onReconcile={handleReconcileAccount}
      />

      <DocumentModal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        accounts={state.accounts}
        onSave={handleAddDocument}
      />

      <GoalModal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        currency={state.settings.currency}
        accounts={state.accounts}
        onSave={handleAddGoal}
      />

      <OnboardingModal
        open={onboardingOpen}
        onClose={() => {
          setOnboardingOpen(false);
          try {
            localStorage.setItem(`meridian_ob_${session.userId}`, '1');
          } catch {}
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  profile: prev.profile
                    ? { ...prev.profile, onboardingCompleted: true }
                    : {
                        id: `prof-${Date.now()}`,
                        profileType: 'salaried',
                        onboardingCompleted: true,
                        primaryIncomeType: 'salary',
                        monthlyExpectedIncome: 50000,
                        incomeFrequency: 'monthly',
                        incomeStability: 'fixed',
                        existingSavings: 0,
                        essentialMonthlyExpenses: 20000,
                        dependentsCount: 0,
                        preferredCurrency: prev.settings.currency,
                        preferredCategories: [],
                        updatedAt: Date.now(),
                      },
                }
              : prev
          );
        }}
        existingProfile={state.profile}
        currency={state.settings.currency}
        onSaveProfile={(profile) => {
          try {
            localStorage.setItem(`meridian_ob_${session.userId}`, '1');
          } catch {}
          setState((prev) => (prev ? { ...prev, profile } : prev));
        }}
      />

      <CsvImportModal
        open={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        accounts={state.accounts}
        existingTransactions={state.transactions}
        currency={state.settings.currency}
        onImportRows={handleImportCsvRows}
      />

      <SipModal
        open={sipModalOpen}
        onClose={() => setSipModalOpen(false)}
        accounts={state.accounts}
        currency={state.settings.currency}
        onSave={handleAddSip}
      />

      <CorporateActionModal
        open={corpActionModalOpen}
        onClose={() => setCorpActionModalOpen(false)}
        holdings={state.holdings}
        onApply={handleApplyCorporateAction}
      />

      <TradeModal
        open={tradeModalState.open}
        onClose={() => setTradeModalState({ open: false, side: 'buy' })}
        initialSymbol={tradeModalState.symbol}
        initialSide={tradeModalState.side}
        holdings={state.holdings}
        accounts={state.accounts}
        quotes={quotes}
        currency={state.settings.currency}
        onExecuteTrade={handleExecuteTrade}
      />

      <BillModal
        open={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        budgets={state.budgets}
        currency={state.settings.currency}
        onSave={handleAddBill}
      />

      <AlertModal
        open={alertModalSymbol !== null}
        onClose={() => setAlertModalSymbol(null)}
        defaultSymbol={alertModalSymbol ?? ''}
        quotes={quotes}
        onSave={handleAddPriceAlert}
      />
    </div>
  );
};

export default App;
