import type { DashboardWidgetConfig, PersistedLedgerState } from '../types/finance.ts';

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'networth', label: 'Net Worth & Assets', visible: true },
  { id: 'safetospend', label: 'Safe-to-Spend & Cashflow', visible: true },
  { id: 'forecast', label: '30/60/90-Day Forecast', visible: true },
  { id: 'budgets', label: 'Budget Health', visible: true },
  { id: 'commitments', label: 'Upcoming Commitments', visible: true },
  { id: 'investments', label: 'Investments & XIRR', visible: true },
  { id: 'goals', label: 'Financial Goals', visible: true },
];

export function createEmptyLedgerState(): PersistedLedgerState {
  return {
    schemaVersion: 4,
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
    subscriptions: [],
    documents: [],
    reconciliations: [],
    holdings: [],
    trades: [],
    sips: [],
    corporateActions: [],
    bills: [],
    priceAlerts: [],
    watchlist: [],
    notificationPrefs: {
      billReminders: true,
      priceAlerts: true,
      budgetWarnings: true,
      syncAlerts: true,
      browserPushEnabled: false,
    },
    notifications: [],
    syncQueue: [],
    settings: {
      currency: 'INR',
      theme: 'light',
      privacyMode: false,
      sidebarCollapsed: false,
      marketProvider: 'auto',
      tickIntervalSec: 30,
      billReminderDays: 5,
      volatilityAlertPct: 2.5,
      accountMode: 'real',
      cashBalance: 0,
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w })),
    },
  };
}

/**
 * Isolated password-free Demo Sandbox dataset.
 * Never loaded for real authenticated users.
 */
export function createDemoSandboxState(): PersistedLedgerState {
  const now = new Date();
  const nowMs = Date.now();
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monthsAgo = (m: number, day: number) =>
    iso(new Date(now.getFullYear(), now.getMonth() - m, day));
  const daysAhead = (d: number) =>
    iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d));

  return {
    ...createEmptyLedgerState(),
    accounts: [
      {
        id: 'demo-acc-hdfc',
        name: 'HDFC Savings',
        institution: 'HDFC Bank',
        type: 'savings',
        mask: '4812',
        openingBalance: 165000,
        balance: 285000,
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-acc-upi',
        name: 'UPI Wallet',
        institution: 'NPCI UPI',
        type: 'upi_wallet',
        mask: '2041',
        openingBalance: 12000,
        balance: 16400,
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-acc-card',
        name: 'ICICI Sapphiro Card',
        institution: 'ICICI Bank',
        type: 'credit_card',
        mask: '3309',
        openingBalance: 0,
        balance: 18450,
        creditLimit: 300000,
        apr: 39,
        dueDay: 18,
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-acc-loan',
        name: 'EV Car Loan',
        institution: 'HDFC Auto',
        type: 'loan',
        mask: '7710',
        openingBalance: 354500,
        balance: 340000,
        apr: 8.9,
        dueDay: 5,
        emiAmount: 14500,
        remainingEmis: 26,
        version: 1,
        updatedAt: nowMs,
      },
    ],
    budgets: [
      { id: 'demo-b-1', name: 'Housing & Rent', monthlyLimit: 32000, accentHex: '#0f172a' },
      { id: 'demo-b-2', name: 'Groceries', monthlyLimit: 12000, accentHex: '#0071e3' },
      { id: 'demo-b-3', name: 'Dining', monthlyLimit: 8000, accentHex: '#d97706' },
      { id: 'demo-b-4', name: 'Utilities', monthlyLimit: 4500, accentHex: '#16a34a' },
    ],
    goals: [
      {
        id: 'demo-g-1',
        title: 'Emergency Reserve (6M)',
        targetAmount: 500000,
        currentAmount: 285000,
        monthlyContribution: 15000,
        targetDate: monthsAgo(-8, 1),
        linkedAccountId: 'demo-acc-hdfc',
        accentHex: '#16a34a',
      },
    ],
    subscriptions: [
      {
        id: 'demo-sub-1',
        accountId: 'demo-acc-card',
        merchantName: 'JioFiber Broadband',
        amount: 1179,
        cadence: 'monthly',
        category: 'Utilities',
        nextBillingDate: daysAhead(3),
        status: 'active',
        autoDetected: true,
      },
      {
        id: 'demo-sub-2',
        accountId: 'demo-acc-card',
        merchantName: 'Apple iCloud+',
        amount: 219,
        cadence: 'monthly',
        category: 'Subscriptions',
        nextBillingDate: daysAhead(9),
        status: 'active',
        autoDetected: true,
      },
    ],
    transactions: [
      {
        id: 'demo-tx-1',
        title: 'Salary Credit (Sample)',
        amount: 165000,
        type: 'income',
        category: 'Salary',
        date: monthsAgo(0, 1),
        accountId: 'demo-acc-hdfc',
        account: 'HDFC Savings •4812',
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-tx-2',
        title: 'Apartment Rent',
        amount: 32000,
        type: 'expense',
        category: 'Housing & Rent',
        date: monthsAgo(0, 2),
        accountId: 'demo-acc-hdfc',
        account: 'HDFC Savings •4812',
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-tx-3',
        title: 'BigBasket Weekly',
        amount: 4650,
        type: 'expense',
        category: 'Groceries',
        date: monthsAgo(0, Math.min(now.getDate(), 6)),
        accountId: 'demo-acc-card',
        account: 'ICICI Sapphiro Card •3309',
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-tx-4',
        title: 'JioFiber Broadband',
        amount: 1179,
        type: 'expense',
        category: 'Utilities',
        date: monthsAgo(1, 3),
        accountId: 'demo-acc-card',
        account: 'ICICI Sapphiro Card •3309',
        version: 1,
        updatedAt: nowMs,
      },
      {
        id: 'demo-tx-5',
        title: 'JioFiber Broadband',
        amount: 1179,
        type: 'expense',
        category: 'Utilities',
        date: monthsAgo(2, 3),
        accountId: 'demo-acc-card',
        account: 'ICICI Sapphiro Card •3309',
        version: 1,
        updatedAt: nowMs,
      },
    ],
    holdings: [
      {
        id: 'demo-h-1',
        symbol: 'NIFTYBEES.NS',
        name: 'Nippon India ETF Nifty 50 BeES',
        sector: 'Index ETF',
        assetClass: 'ETF',
        shares: 450,
        avgCost: 248.4,
      },
      {
        id: 'demo-h-2',
        symbol: 'PPFCF.MF',
        schemeCode: '122639',
        name: 'Parag Parikh Flexi Cap Fund Direct Growth',
        sector: 'Flexi Cap MF',
        assetClass: 'Mutual Fund',
        shares: 1800,
        avgCost: 74.5,
      },
    ],
    trades: [
      {
        id: 'demo-tr-1',
        symbol: 'NIFTYBEES.NS',
        name: 'Nippon India ETF Nifty 50 BeES',
        side: 'buy',
        shares: 450,
        price: 248.4,
        fee: 112,
        date: monthsAgo(4, 10),
      },
      {
        id: 'demo-tr-2',
        symbol: 'PPFCF.MF',
        name: 'Parag Parikh Flexi Cap Fund Direct Growth',
        side: 'sip',
        shares: 1800,
        price: 74.5,
        fee: 0,
        date: monthsAgo(3, 5),
      },
    ],
    sips: [
      {
        id: 'demo-sip-1',
        symbol: 'PPFCF.MF',
        schemeCode: '122639',
        fundName: 'Parag Parikh Flexi Cap Fund Direct Growth',
        monthlyAmount: 15000,
        dayOfMonth: 5,
        accountId: 'demo-acc-hdfc',
        active: true,
      },
    ],
    bills: [
      {
        id: 'demo-bill-1',
        accountId: 'demo-acc-hdfc',
        title: 'ICICI Sapphiro Card Bill',
        amount: 18450,
        category: 'Groceries',
        dueDate: daysAhead(4),
        cadence: 'monthly',
        autopay: false,
        notifyDaysBefore: 5,
      },
    ],
    watchlist: ['RELIANCE.NS', 'TCS.NS'],
    settings: {
      ...createEmptyLedgerState().settings,
      accountMode: 'demo',
      cashBalance: 301400,
    },
  };
}

export function createSeedState(): PersistedLedgerState {
  return createEmptyLedgerState();
}
