export type TransactionType = 'income' | 'expense' | 'transfer';

export type AccountType =
  | 'checking'
  | 'savings'
  | 'upi_wallet'
  | 'credit_card'
  | 'loan'
  | 'brokerage'
  | 'cash';

export interface FinancialAccount {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  mask: string;
  balance: number; // Positive for cash/asset accounts; positive outstanding debt for credit_card & loan
  creditLimit?: number;
  apr?: number;
  dueDay?: number;
  emiAmount?: number;
  remainingEmis?: number;
  updatedAt: number;
}

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string; // YYYY-MM-DD
  accountId: string;
  toAccountId?: string;
  account: string; // Display label retained for readability & legacy compatibility
  notes?: string;
  billId?: string;
  goalId?: string;
  externalHash?: string;
}

export interface BudgetCategory {
  id: string;
  name: string;
  monthlyLimit: number;
  accentHex: string;
}

export interface FinancialGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  targetDate: string; // YYYY-MM-DD
  linkedAccountId?: string;
  accentHex: string;
}

export type AssetClass =
  | 'Equity'
  | 'ETF'
  | 'Mutual Fund'
  | 'Gold'
  | 'Fixed Income'
  | 'Crypto';

export interface Holding {
  id: string;
  accountId?: string;
  symbol: string;
  schemeCode?: string; // AMFI scheme code for Indian Mutual Funds
  name: string;
  sector: string;
  assetClass: AssetClass;
  shares: number;
  avgCost: number;
}

export type TradeSide = 'buy' | 'sell' | 'sip' | 'dividend';

export interface TradeRecord {
  id: string;
  accountId?: string;
  symbol: string;
  name: string;
  side: TradeSide;
  shares: number;
  price: number;
  date: string; // YYYY-MM-DD
  notes?: string;
}

export interface SipPlan {
  id: string;
  symbol: string;
  schemeCode?: string;
  fundName: string;
  monthlyAmount: number;
  dayOfMonth: number;
  accountId?: string;
  active: boolean;
  lastExecutedMonth?: string; // YYYY-MM
}

export interface CorporateAction {
  id: string;
  symbol: string;
  actionType: 'split' | 'bonus' | 'dividend';
  ratioNum: number; // e.g., 5 for 5:1 split, or 1 for 1:1 bonus
  ratioDen: number; // e.g., 1 for 5:1 split, or 1 for 1:1 bonus
  cashPerShare: number;
  date: string;
  notes?: string;
}

export interface PricePoint {
  label: string;
  price: number;
  timestamp: number;
}

export type QuoteSource = 'yahoo' | 'alphavantage' | 'mfapi' | 'unavailable';

export interface StockQuote {
  symbol: string;
  name: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  source: QuoteSource;
  stale?: boolean;
  updatedAt: number;
  sparkline: number[];
}

export interface RecurringBill {
  id: string;
  accountId?: string;
  title: string;
  amount: number;
  category: string;
  dueDate: string; // YYYY-MM-DD
  cadence: 'monthly' | 'quarterly' | 'yearly';
  autopay: boolean;
  lastPaidMonth?: string; // YYYY-MM
  notifyDaysBefore: number;
}

export type AlertCondition = 'above' | 'below' | 'move_pct';

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: AlertCondition;
  threshold: number;
  active: boolean;
  lastTriggeredAt?: number;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  kind: 'bill' | 'market' | 'budget' | 'system' | 'sync';
  createdAt: number;
  read: boolean;
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR';
export type ThemeMode = 'light' | 'dark';
export type MarketProviderMode = 'auto' | 'yahoo' | 'alphavantage';
export type AccountMode = 'real';

export interface AppSettings {
  currency: CurrencyCode;
  theme: ThemeMode;
  marketProvider: MarketProviderMode;
  alphaVantageKey: string;
  tickIntervalSec: 5 | 15 | 30 | 0;
  notificationsEnabled: boolean;
  billReminderDays: number;
  volatilityAlertPct: number;
  accountMode: AccountMode;
  /** Maintained as a derived summary mirror of liquid cash accounts */
  cashBalance: number;
}

export interface SyncQueueItem {
  id: string;
  entityType:
    | 'account'
    | 'transaction'
    | 'budget'
    | 'goal'
    | 'holding'
    | 'trade'
    | 'sip'
    | 'corporate_action'
    | 'bill'
    | 'alert'
    | 'profile';
  entityId: string;
  operation: 'upsert' | 'delete';
  queuedAt: number;
  attempts: number;
  lastError?: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  provider: 'supabase' | 'local';
  accountMode: AccountMode;
  authenticatedAt: number;
}

export interface PersistedLedgerState {
  schemaVersion: 3;
  accounts: FinancialAccount[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  holdings: Holding[];
  trades: TradeRecord[];
  sips: SipPlan[];
  corporateActions: CorporateAction[];
  bills: RecurringBill[];
  priceAlerts: PriceAlert[];
  watchlist: string[];
  notifications: AppNotification[];
  syncQueue: SyncQueueItem[];
  lastSyncedAt?: number;
  settings: AppSettings;
}

export type NavTab =
  | 'overview'
  | 'transactions'
  | 'planning'
  | 'portfolio'
  | 'reports'
  | 'settings';
