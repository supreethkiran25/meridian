import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Compass,
  Landmark,
  Moon,
  Plus,
  Receipt,
  Settings,
  Sun,
  UserCheck,
} from 'lucide-react';
import { AccountModal } from './components/modals/AccountModal';
import { AlertModal } from './components/modals/AlertModal';
import { AuthModal } from './components/modals/AuthModal';
import { BillModal } from './components/modals/BillModal';
import { CorporateActionModal } from './components/modals/CorporateActionModal';
import { CsvImportModal } from './components/modals/CsvImportModal';
import { GoalModal } from './components/modals/GoalModal';
import { SipModal } from './components/modals/SipModal';
import { TradeModal } from './components/modals/TradeModal';
import { TransactionModal } from './components/modals/TransactionModal';
import {
  restoreSession,
  signOutSession,
} from './services/auth';
import {
  buildUnavailableQuote,
  fetchQuote,
} from './services/marketApi';
import {
  evaluateBillAlerts,
  evaluatePriceAlerts,
  fireBrowserNotification,
} from './services/notifications';
import {
  enqueueSync,
  flushOfflineSyncQueue,
  loadPersistedState,
  resetPersistedState,
  savePersistedState,
} from './services/storage';
import type {
  AppNotification,
  AppSettings,
  AssetClass,
  AuthSession,
  CorporateAction,
  FinancialAccount,
  FinancialGoal,
  NavTab,
  PersistedLedgerState,
  PriceAlert,
  RecurringBill,
  SipPlan,
  StockQuote,
  Transaction,
} from './types/finance';
import {
  advanceBillDueDate,
  computeAccountBalances,
  computePortfolioSummary,
  computePortfolioXIRR,
} from './utils/calculations';
import type { ImportPreviewRow } from './utils/csvImport';
import { OverviewView } from './views/OverviewView';
import { PlanningView } from './views/PlanningView';
import { PortfolioView } from './views/PortfolioView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { TransactionsView } from './views/TransactionsView';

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

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: Landmark },
  { id: 'transactions', label: 'Ledger & Budgets', shortLabel: 'Ledger', icon: Receipt },
  { id: 'planning', label: 'Accounts & Goals', shortLabel: 'Planning', icon: Compass },
  { id: 'portfolio', label: 'Wealth', shortLabel: 'Wealth', icon: Briefcase },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

function applyTxBalanceDelta(
  accounts: FinancialAccount[],
  tx: Pick<Transaction, 'accountId' | 'toAccountId' | 'amount' | 'type'>,
  direction: 1 | -1
): FinancialAccount[] {
  const delta = tx.amount * direction;
  return accounts.map((acc) => {
    if (tx.type === 'income' && acc.id === tx.accountId) {
      const next =
        acc.type === 'credit_card' || acc.type === 'loan'
          ? Math.max(0, acc.balance - delta)
          : Math.max(0, acc.balance + delta);
      return { ...acc, balance: Number(next.toFixed(2)), updatedAt: Date.now() };
    }
    if (tx.type === 'expense' && acc.id === tx.accountId) {
      const next =
        acc.type === 'credit_card' || acc.type === 'loan'
          ? Math.max(0, acc.balance + delta)
          : Math.max(0, acc.balance - delta);
      return { ...acc, balance: Number(next.toFixed(2)), updatedAt: Date.now() };
    }
    if (tx.type === 'transfer') {
      if (acc.id === tx.accountId) {
        const next =
          acc.type === 'credit_card' || acc.type === 'loan'
            ? Math.max(0, acc.balance + delta)
            : Math.max(0, acc.balance - delta);
        return { ...acc, balance: Number(next.toFixed(2)), updatedAt: Date.now() };
      }
      if (tx.toAccountId && acc.id === tx.toAccountId) {
        const next =
          acc.type === 'credit_card' || acc.type === 'loan'
            ? Math.max(0, acc.balance - delta)
            : Math.max(0, acc.balance + delta);
        return { ...acc, balance: Number(next.toFixed(2)), updatedAt: Date.now() };
      }
    }
    return acc;
  });
}

export const App: React.FC = () => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<PersistedLedgerState | null>(null);
  const [stateOwnerUserId, setStateOwnerUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [quotes, setQuotes] = useState<Record<string, StockQuote>>({});
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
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
    setStateOwnerUserId(null);
    setSession(activeSession);
    const loaded = await loadPersistedState(activeSession.userId);
    setStateOwnerUserId(activeSession.userId);
    setState(loaded);

    const initialQuotes: Record<string, StockQuote> = {};
    const syms = new Set([...loaded.holdings.map((h) => h.symbol), ...loaded.watchlist]);
    syms.forEach((sym) => {
      const holding = loaded.holdings.find((h) => h.symbol === sym);
      initialQuotes[sym] = buildUnavailableQuote(sym, undefined, holding?.name);
    });
    setQuotes(initialQuotes);
  }, []);

  useEffect(() => {
    restoreSession().then((active) => {
      void hydrateForSession(active);
    });
  }, [hydrateForSession]);

  useEffect(() => {
    if (!state || !session || stateOwnerUserId !== session.userId) return;
    void savePersistedState(session.userId, state);
    document.documentElement.setAttribute('data-theme', state.settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        state.settings.theme === 'dark' ? '#0f0f10' : '#f5f5f7'
      );
    }
  }, [state, session, stateOwnerUserId]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [notifOpen]);

  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;

  const refreshAllQuotes = useCallback(async () => {
    if (!state) return;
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
            alphaVantageKey: state.settings.alphaVantageKey,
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
        state.settings.notificationsEnabled
      );

      const { triggeredAlerts, newNotifications: marketNotifs } = evaluatePriceAlerts(
        state.priceAlerts,
        nextQuotes,
        state.settings.volatilityAlertPct,
        state.notifications,
        state.settings.notificationsEnabled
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
            notifications: [...marketNotifs, ...billNotifs, ...prev.notifications].slice(0, 40),
          };
        });
      }
    } finally {
      setIsRefreshingQuotes(false);
    }
  }, [state, currentMonthKey]);

  const syncedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!state || !session) return;
    if (syncedKeyRef.current !== session.userId) {
      syncedKeyRef.current = session.userId;
      void refreshAllQuotes();
    }
    if (state.settings.tickIntervalSec === 0) return;
    const id = window.setInterval(() => {
      void refreshAllQuotes();
    }, state.settings.tickIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [
    session?.userId,
    state?.settings.tickIntervalSec,
    state?.settings.marketProvider,
    state?.settings.accountMode,
    refreshAllQuotes,
  ]);

  const handleFlushSync = useCallback(async () => {
    if (!state || !session) return;
    setIsSyncing(true);
    try {
      const res = await flushOfflineSyncQueue(session.userId, state);
      setState((prev) =>
        prev
          ? {
              ...prev,
              syncQueue: res.remainingQueue,
              lastSyncedAt: res.lastSyncedAt,
            }
          : prev
      );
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

  if (!state || !session) {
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
        Loading Meridian workspace…
      </div>
    );
  }

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  // ── Mutation Handlers ──
  const handleSaveTransaction = (txInput: Omit<Transaction, 'id'>, existingId?: string) => {
    setState((prev) => {
      if (!prev) return prev;
      let nextAccounts = [...prev.accounts];
      let nextTransactions: Transaction[];
      let txId = existingId ?? `tx-${Date.now()}`;

      if (existingId) {
        const old = prev.transactions.find((t) => t.id === existingId);
        if (old) {
          nextAccounts = applyTxBalanceDelta(nextAccounts, old, -1);
        }
        nextTransactions = prev.transactions.map((t) =>
          t.id === existingId ? { ...txInput, id: existingId } : t
        );
      } else {
        const created: Transaction = { ...txInput, id: txId };
        nextTransactions = [created, ...prev.transactions];
      }

      nextAccounts = applyTxBalanceDelta(nextAccounts, txInput, 1);
      const summary = computeAccountBalances(nextAccounts);

      return {
        ...prev,
        accounts: nextAccounts,
        transactions: nextTransactions,
        syncQueue: enqueueSync(prev.syncQueue, 'transaction', txId),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleDeleteTransaction = (id: string) => {
    const target = state.transactions.find((t) => t.id === id);
    if (!target) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextAccounts = applyTxBalanceDelta(prev.accounts, target, -1);
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: prev.transactions.filter((t) => t.id !== id),
        syncQueue: enqueueSync(prev.syncQueue, 'transaction', id, 'delete'),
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
        ...prev,
        accounts: nextAccounts,
        transactions: [restored, ...prev.transactions],
        syncQueue: enqueueSync(prev.syncQueue, 'transaction', restored.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleImportCsvRows = (accountId: string, rows: ImportPreviewRow[]) => {
    const acc = state.accounts.find((a) => a.id === accountId) ?? state.accounts[0];
    if (!acc || rows.length === 0) return;

    setState((prev) => {
      if (!prev) return prev;
      let nextAccounts = [...prev.accounts];
      const importedTxs: Transaction[] = rows.map((r, i) => {
        const tx: Transaction = {
          id: `tx-csv-${Date.now()}-${i}`,
          title: r.title,
          amount: r.amount,
          type: r.type,
          category: r.category,
          date: r.date,
          accountId: acc.id,
          account: `${acc.name} •${acc.mask}`,
          externalHash: r.externalHash,
          notes: 'Imported via CSV statement',
        };
        nextAccounts = applyTxBalanceDelta(nextAccounts, tx, 1);
        return tx;
      });

      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: [...importedTxs, ...prev.transactions],
        syncQueue: enqueueSync(prev.syncQueue, 'transaction', importedTxs[0].id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handleSaveAccount = (
    accInput: Omit<FinancialAccount, 'id' | 'updatedAt'>,
    existingId?: string
  ) => {
    setState((prev) => {
      if (!prev) return prev;
      const now = Date.now();
      const id = existingId ?? `acc-${now}`;
      const nextAccounts = existingId
        ? prev.accounts.map((a) =>
            a.id === existingId ? { ...accInput, id, updatedAt: now } : a
          )
        : [...prev.accounts, { ...accInput, id, updatedAt: now }];
      const summary = computeAccountBalances(nextAccounts);
      return {
        ...prev,
        accounts: nextAccounts,
        syncQueue: enqueueSync(prev.syncQueue, 'account', id),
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
      const sourceAcc =
        prev.accounts.find((a) => a.id === goal.linkedAccountId) ??
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];

      let nextAccounts = prev.accounts;
      const nextTransactions = [...prev.transactions];

      if (sourceAcc) {
        const tx: Transaction = {
          id: `tx-goal-${Date.now()}`,
          title: `Goal contribution — ${goal.title}`,
          amount: amountINR,
          type: 'expense',
          category: 'Goals',
          date: new Date().toISOString().slice(0, 10),
          accountId: sourceAcc.id,
          account: `${sourceAcc.name} •${sourceAcc.mask}`,
          goalId: goal.id,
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
          g.id === goal.id
            ? { ...g, currentAmount: Number((g.currentAmount + amountINR).toFixed(2)) }
            : g
        ),
        syncQueue: enqueueSync(prev.syncQueue, 'goal', goal.id),
        settings: { ...prev.settings, cashBalance: summary.liquidCash },
      };
    });
  };

  const handlePayLiability = (liabilityAcc: FinancialAccount, amountINR: number) => {
    setState((prev) => {
      if (!prev) return prev;
      const bankAcc =
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];
      if (!bankAcc || bankAcc.id === liabilityAcc.id) return prev;

      const payAmt = Math.min(amountINR, liabilityAcc.balance);
      if (payAmt <= 0) return prev;

      const tx: Transaction = {
        id: `tx-liab-${Date.now()}`,
        title: `${liabilityAcc.type === 'loan' ? 'EMI Payment' : 'Card Repayment'} — ${liabilityAcc.name}`,
        amount: payAmt,
        type: 'transfer',
        category: liabilityAcc.type === 'loan' ? 'Loan EMI' : 'Card Repayment',
        date: new Date().toISOString().slice(0, 10),
        accountId: bankAcc.id,
        toAccountId: liabilityAcc.id,
        account: `${bankAcc.name} •${bankAcc.mask}`,
      };

      const nextAccounts = applyTxBalanceDelta(prev.accounts, tx, 1).map((a) =>
        a.id === liabilityAcc.id && a.type === 'loan' && a.remainingEmis
          ? { ...a, remainingEmis: Math.max(0, a.remainingEmis - 1) }
          : a
      );

      // Mark matching credit card bill paid for this month so Safe-to-Spend does not double-count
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
    notes?: string;
  }) => {
    const tradeTotal = trade.shares * trade.priceINR;

    setState((prev) => {
      if (!prev) return prev;
      const existing = prev.holdings.find((h) => h.symbol === trade.symbol);
      let nextHoldings = [...prev.holdings];

      if (trade.side === 'buy') {
        if (existing) {
          const totalShares = existing.shares + trade.shares;
          const weightedAvg =
            (existing.shares * existing.avgCost + tradeTotal) / totalShares;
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
            id: `h-${trade.symbol}-${Date.now()}`,
            accountId: trade.accountId,
            symbol: trade.symbol,
            schemeCode: trade.schemeCode,
            name: trade.name,
            sector: trade.sector,
            assetClass: trade.assetClass,
            shares: trade.shares,
            avgCost: trade.priceINR,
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
        const delta = trade.side === 'buy' ? -tradeTotal : tradeTotal;
        return {
          ...a,
          balance: Math.max(0, Number((a.balance + delta).toFixed(2))),
          updatedAt: Date.now(),
        };
      });
      const summary = computeAccountBalances(nextAccounts);

      const newTrade = {
        id: `tr-${Date.now()}`,
        accountId: targetAccId,
        symbol: trade.symbol,
        name: trade.name,
        side: trade.side,
        shares: trade.shares,
        price: trade.priceINR,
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
        alphaVantageKey: state.settings.alphaVantageKey,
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
          id: `h-${sip.symbol}-${Date.now()}`,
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
          ? { ...a, balance: Math.max(0, Number((a.balance - sip.monthlyAmount).toFixed(2))) }
          : a
      );
      const summary = computeAccountBalances(nextAccounts);

      return {
        ...prev,
        accounts: nextAccounts,
        holdings: nextHoldings,
        trades: [
          {
            id: `tr-sip-${Date.now()}`,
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
        const totalDividend = Number((target.shares * caInput.cashPerShare).toFixed(2));
        const bankAcc =
          prev.accounts.find((a) => a.type === 'savings' || a.type === 'brokerage') ??
          prev.accounts[0];
        if (bankAcc) {
          const tx: Transaction = {
            id: `tx-div-${Date.now()}`,
            title: `Dividend — ${target.symbol} (₹${caInput.cashPerShare}/sh)`,
            amount: totalDividend,
            type: 'income',
            category: 'Dividends',
            date: caInput.date,
            accountId: bankAcc.id,
            account: `${bankAcc.name} •${bankAcc.mask}`,
            notes: caInput.notes,
          };
          nextAccounts = applyTxBalanceDelta(nextAccounts, tx, 1);
          nextTransactions.unshift(tx);
        }
        nextTrades.unshift({
          id: `tr-div-${Date.now()}`,
          symbol: target.symbol,
          name: target.name,
          side: 'dividend',
          shares: target.shares,
          price: caInput.cashPerShare,
          date: caInput.date,
          notes: caInput.notes ?? 'Cash dividend credited',
        });
      }

      const caId = `ca-${Date.now()}`;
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
              b.id === budgetId ? { ...b, monthlyLimit: newLimitINR } : b
            ),
            syncQueue: enqueueSync(prev.syncQueue, 'budget', budgetId),
          }
        : prev
    );
  };

  const handleAddBudgetCategory = (name: string, limitINR: number) => {
    const palette = ['#0071e3', '#16a34a', '#d97706', '#5e5ce6', '#0284c7'];
    setState((prev) => {
      if (!prev) return prev;
      if (prev.budgets.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
        return prev;
      }
      const id = `b-${Date.now()}`;
      return {
        ...prev,
        budgets: [
          ...prev.budgets,
          {
            id,
            name,
            monthlyLimit: limitINR,
            accentHex: palette[prev.budgets.length % palette.length],
          },
        ],
        syncQueue: enqueueSync(prev.syncQueue, 'budget', id),
      };
    });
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
      const acc =
        prev.accounts.find((a) => a.id === bill.accountId) ??
        prev.accounts.find((a) => a.type === 'savings' || a.type === 'checking') ??
        prev.accounts[0];
      const expenseTx: Transaction = {
        id: `tx-bill-${Date.now()}`,
        title: bill.title,
        amount: bill.amount,
        type: 'expense',
        category: bill.category,
        date: todayISO,
        accountId: acc?.id ?? 'acc-hdfc',
        account: acc ? `${acc.name} •${acc.mask}` : 'Primary Account',
        notes: 'Paid recurring bill',
        billId: bill.id,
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
        alphaVantageKey: state.settings.alphaVantageKey,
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
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        syncQueue: enqueueSync(prev.syncQueue, 'profile', session.userId),
        settings: { ...prev.settings, ...patch },
      };
    });
  };

  const handleSendTestNotification = () => {
    const title = 'Meridian price & bill alerts active';
    const body = 'You will receive alerts for upcoming bills and stock moves.';
    fireBrowserNotification(title, body);
    const notif: AppNotification = {
      id: `notif-test-${Date.now()}`,
      title,
      body,
      kind: 'system',
      createdAt: Date.now(),
      read: false,
    };
    setState((prev) =>
      prev ? { ...prev, notifications: [notif, ...prev.notifications].slice(0, 40) } : prev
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

  const handleResetAccount = () => {
    void resetPersistedState(session.userId).then((fresh) => {
      setState(fresh);
    });
  };

  const pageTitles: Record<NavTab, string> = {
    overview: 'Overview',
    transactions: 'Ledger & Budgets',
    planning: 'Accounts, Goals & Timeline',
    portfolio: 'Wealth & SIPs',
    reports: 'Financial Reports',
    settings: 'Settings & Sync',
  };

  const mobileTabs = NAV_ITEMS.slice(0, 5); // <= 5 items per UX guidelines; Settings accessible via topbar button on mobile

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">
            <Landmark size={17} strokeWidth={1.9} />
          </div>
          <div>
            <div className="brand-name">Meridian</div>
            <div className="brand-sub">Personal Finance &amp; Wealth</div>
          </div>
        </div>

        <div className="sidebar-section-label">Workspace</div>
        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === 'transactions' && (
                  <span className="nav-badge">{state.transactions.length}</span>
                )}
                {item.id === 'planning' && (
                  <span className="nav-badge">{state.accounts.length}</span>
                )}
                {item.id === 'portfolio' && (
                  <span className="nav-badge">{state.holdings.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => setAuthModalOpen(true)}
          >
            <UserCheck size={15} aria-hidden="true" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {session.userId === 'workspace-local' ? 'Sign in / Create account' : session.fullName}
            </span>
          </button>

          <button
            type="button"
            className="live-pill"
            onClick={() => void handleFlushSync()}
            title="Click to sync offline queue"
          >
            <span
              className={`live-dot ${state.syncQueue.length > 0 ? 'paused' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isSyncing
                ? 'Syncing…'
                : state.syncQueue.length > 0
                ? `${state.syncQueue.length} pending sync`
                : 'Synced · Offline ready'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-area">
        <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
          <div className="topbar-left">
            <h1 className="page-title">{pageTitles[activeTab]}</h1>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              aria-label="Add transaction"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
            >
              <Plus size={15} strokeWidth={2} aria-hidden="true" />
              <span className="hide-sm">Add entry</span>
            </button>

            <button
              type="button"
              className="icon-btn icon-btn-surface mobile-only"
              onClick={() => setActiveTab('settings')}
              aria-label="Open settings"
            >
              <Settings size={17} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="icon-btn icon-btn-surface"
              onClick={() =>
                handleUpdateSettings({
                  theme: state.settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={
                state.settings.theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
            >
              {state.settings.theme === 'dark' ? (
                <Sun size={17} strokeWidth={1.75} />
              ) : (
                <Moon size={17} strokeWidth={1.75} />
              )}
            </button>

            <div className="popover-wrap" ref={notifWrapRef}>
              <button
                type="button"
                className="icon-btn icon-btn-surface"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                aria-expanded={notifOpen}
              >
                <Bell size={17} strokeWidth={1.75} />
                {unreadCount > 0 && <span className="notif-count-badge">{unreadCount}</span>}
              </button>

              <div
                className={`notif-popover ${notifOpen ? 'open' : ''}`}
                role="region"
                aria-label="Notifications"
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 16px',
                    borderBottom: '1px solid var(--hairline)',
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Alerts &amp; reminders</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 28, fontSize: 12 }}
                      onClick={handleMarkAllRead}
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {state.notifications.length === 0 ? (
                  <div
                    style={{
                      padding: '24px 16px',
                      textAlign: 'center',
                      fontSize: 13,
                      color: 'var(--text-3)',
                    }}
                  >
                    No alerts yet.
                  </div>
                ) : (
                  <div className="hairline-list">
                    {state.notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className="hairline-row"
                        style={{
                          padding: '12px 16px',
                          alignItems: 'flex-start',
                          flexDirection: 'column',
                          gap: 4,
                          background: n.read ? undefined : 'var(--accent-tint)',
                        }}
                      >
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{n.title}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{n.body}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="content-container">
          {undoTx && (
            <div
              className="panel"
              style={{
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
              role="status"
            >
              <span style={{ fontSize: 13.5 }}>
                Deleted <strong>{undoTx.title}</strong>
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleUndoDelete}>
                Undo
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              accounts={state.accounts}
              transactions={state.transactions}
              budgets={state.budgets}
              goals={state.goals}
              bills={state.bills}
              portfolio={portfolio}
              portfolioXirr={portfolioXirr}
              currency={state.settings.currency}
              currentMonthKey={currentMonthKey}
              prevMonthKey={prevMonthKey}
              recentMonthKeys={recentMonthKeys}
              onNavigate={setActiveTab}
              onOpenAddTransaction={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              onOpenImportCsv={() => setCsvImportOpen(true)}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onOpenTrade={(symbol) =>
                setTradeModalState({ open: true, symbol, side: 'buy' })
              }
              onMarkBillPaid={handleMarkBillPaid}
              onOpenAddBill={() => setBillModalOpen(true)}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={state.transactions}
              budgets={state.budgets}
              accounts={state.accounts}
              bills={state.bills}
              currency={state.settings.currency}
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
              onUpdateBudgetLimit={handleUpdateBudgetLimit}
              onAddBudgetCategory={handleAddBudgetCategory}
              onOpenAddBill={() => setBillModalOpen(true)}
              onMarkBillPaid={handleMarkBillPaid}
              onDeleteBill={handleDeleteBill}
            />
          )}

          {activeTab === 'planning' && (
            <PlanningView
              accounts={state.accounts}
              goals={state.goals}
              bills={state.bills}
              sips={state.sips}
              transactions={state.transactions}
              currency={state.settings.currency}
              currentMonthKey={currentMonthKey}
              onOpenAddAccount={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onEditAccount={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onOpenAddGoal={() => setGoalModalOpen(true)}
              onContributeGoal={handleContributeGoal}
              onPayLiability={handlePayLiability}
            />
          )}

          {activeTab === 'portfolio' && (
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
              marketProvider={state.settings.marketProvider}
              accountMode={state.settings.accountMode}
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
          )}

          {activeTab === 'reports' && (
            <ReportsView
              transactions={state.transactions}
              budgets={state.budgets}
              portfolio={portfolio}
              portfolioXirr={portfolioXirr}
              cashBalance={accSummary.liquidCash}
              currency={state.settings.currency}
              currentMonthKey={currentMonthKey}
              recentMonthKeys={recentMonthKeys}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              session={session}
              settings={state.settings}
              fullState={state}
              isSyncing={isSyncing}
              onUpdateSettings={handleUpdateSettings}
              onSendTestNotification={handleSendTestNotification}
              onImportState={(next) => setState(next)}
              onResetDemoData={handleResetAccount}
              onFlushSync={() => void handleFlushSync()}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={() => {
                void signOutSession().then((localSession) => {
                  syncedKeyRef.current = '';
                  void hydrateForSession(localSession);
                });
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Liquid Glass Tab Bar (5 tabs) */}
      <nav className="mobile-tabbar" aria-label="Mobile navigation">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-tab ${active ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={22} strokeWidth={active ? 2.1 : 1.75} aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals / Edge-Anchored Bottom Sheets */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(nextSession) => {
          syncedKeyRef.current = '';
          void hydrateForSession(nextSession);
        }}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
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

      <GoalModal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        currency={state.settings.currency}
        accounts={state.accounts}
        onSave={handleAddGoal}
      />

      <CsvImportModal
        open={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        accounts={state.accounts}
        existingTransactions={state.transactions}
        currency={state.settings.currency}
        onImportRows={handleImportCsvRows}
      />

      <TradeModal
        open={tradeModalState.open}
        onClose={() => setTradeModalState((s) => ({ ...s, open: false }))}
        initialSymbol={tradeModalState.symbol}
        initialSide={tradeModalState.side}
        holdings={state.holdings}
        accounts={state.accounts}
        quotes={quotes}
        currency={state.settings.currency}
        onExecuteTrade={handleExecuteTrade}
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
