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
  openingBalance: number;
  balance: number; // Positive for cash/asset accounts; positive outstanding debt for credit_card & loan
  creditLimit?: number;
  apr?: number;
  dueDay?: number;
  emiAmount?: number;
  remainingEmis?: number;
  version: number;
  lastReconciledAt?: number;
  lastReconciledBalance?: number;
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
  account: string;
  notes?: string;
  billId?: string;
  goalId?: string;
  bucketId?: string;
  merchant?: string;
  needsReview?: boolean;
  isRefund?: boolean;
  externalHash?: string;
  idempotencyKey?: string;
  version: number;
  updatedAt: number;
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

export interface SubscriptionItem {
  id: string;
  accountId?: string;
  merchantName: string;
  amount: number;
  cadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  category: string;
  nextBillingDate: string; // YYYY-MM-DD
  status: 'active' | 'paused' | 'cancelled';
  autoDetected: boolean;
}

export type DocumentCategory = 'statement' | 'tax' | 'policy' | 'receipt' | 'contract';

export interface FinancialDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  sha256Checksum: string;
  linkedAccountId?: string;
  createdAt: number;
}

export interface ReconciliationRecord {
  id: string;
  accountId: string;
  computedBalance: number;
  statementBalance: number;
  discrepancy: number;
  adjustmentTxId?: string;
  reconciledAt: number;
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
  schemeCode?: string;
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
  fee?: number; // Brokerage, STT, stamp duty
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
  ratioNum: number;
  ratioDen: number;
  cashPerShare: number;
  date: string;
  notes?: string;
}

export interface PricePoint {
  label: string;
  price: number;
  timestamp: number;
}

export type QuoteSource = 'alphavantage' | 'twelvedata' | 'amfi' | 'demo_sample' | 'unavailable';
export type QuoteLatencyState = 'live' | 'delayed' | 'eod' | 'stale' | 'unavailable';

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
  latencyState: QuoteLatencyState;
  disclaimer?: string;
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

export interface NotificationPreferences {
  billReminders: boolean;
  priceAlerts: boolean;
  budgetWarnings: boolean;
  syncAlerts: boolean;
  browserPushEnabled: boolean;
}

export interface NotificationDeliveryRecord {
  id: string;
  channel: 'in_app' | 'web_push';
  kind: 'bill' | 'market' | 'budget' | 'system' | 'sync';
  title: string;
  body: string;
  deliveredAt: number;
  read: boolean;
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR';
export type ThemeMode = 'light' | 'dark';
export type MarketProviderMode = 'auto' | 'alphavantage' | 'twelvedata' | 'amfi';
export type AccountMode = 'real' | 'demo';

export type DashboardWidgetId =
  | 'networth'
  | 'safetospend'
  | 'forecast'
  | 'budgets'
  | 'commitments'
  | 'investments'
  | 'goals';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  label: string;
  visible: boolean;
}

export interface AppSettings {
  currency: CurrencyCode;
  theme: ThemeMode;
  privacyMode: boolean;
  sidebarCollapsed: boolean;
  marketProvider: MarketProviderMode;
  tickIntervalSec: 15 | 30 | 60 | 0;
  billReminderDays: number;
  volatilityAlertPct: number;
  accountMode: AccountMode;
  cashBalance: number;
  dashboardWidgets: DashboardWidgetConfig[];
}

export interface SyncQueueItem {
  id: string;
  idempotencyKey: string;
  entityType:
    | 'account'
    | 'transaction'
    | 'budget'
    | 'goal'
    | 'subscription'
    | 'document'
    | 'reconciliation'
    | 'holding'
    | 'trade'
    | 'sip'
    | 'corporate_action'
    | 'bill'
    | 'alert'
    | 'profile';
  entityId: string;
  operation: 'upsert' | 'delete';
  version: number;
  queuedAt: number;
  attempts: number;
  nextRetryAt: number;
  lastError?: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  provider: 'supabase' | 'demo';
  accountMode: AccountMode;
  emailVerified: boolean;
  mfaEnabled: boolean;
  isAdmin: boolean;
  authenticatedAt: number;
}

export type FinancialProfileType =
  | 'student'
  | 'salaried'
  | 'freelancer'
  | 'business_owner'
  | 'custom';

export type IncomeSourceType =
  | 'pocket_money'
  | 'salary'
  | 'freelance'
  | 'business_revenue'
  | 'pension'
  | 'bonus'
  | 'rental'
  | 'gift'
  | 'dividend'
  | 'other';

export type IncomeStability = 'fixed' | 'variable' | 'irregular';
export type WorkspaceKind = 'personal' | 'business' | 'freelance' | 'household' | 'custom';

export interface FinancialWorkspace {
  id: string;
  name: string;
  kind: WorkspaceKind;
  currency: CurrencyCode;
  createdAt: number;
}

export interface FinancialProfile {
  id: string;
  profileType: FinancialProfileType;
  onboardingCompleted: boolean;
  primaryIncomeType: IncomeSourceType;
  monthlyExpectedIncome: number;
  incomeFrequency: 'weekly' | 'biweekly' | 'monthly' | 'irregular';
  incomeStability: IncomeStability;
  existingSavings: number;
  essentialMonthlyExpenses: number;
  dependentsCount: number;
  preferredCurrency: CurrencyCode;
  preferredCategories: string[];
  updatedAt: number;
}

export interface TransactionSplit {
  id: string;
  category: string;
  subcategory?: string;
  amount: number;
  notes?: string;
}

export interface CategorizationRule {
  id: string;
  name: string;
  pattern: string;
  matchField: 'title' | 'merchant' | 'notes';
  category: string;
  subcategory?: string;
  workspaceId?: string;
  priority: number;
  enabled: boolean;
  createdAt: number;
}

export type AllocationMode =
  | 'recommended'
  | 'percentage'
  | 'fixed'
  | 'zero_based'
  | 'envelope'
  | 'hybrid';

export interface VirtualBucket {
  id: string;
  workspaceId: string;
  name: string;
  category: string;
  allocatedAmount: number;
  spentAmount: number;
  rolloverBalance: number;
  targetAmount?: number;
  priority: number;
  resetPolicy: 'rollover' | 'reset_monthly';
  accentHex: string;
}

export interface AllocationPlanItem {
  bucketId: string;
  bucketName: string;
  percentage?: number;
  fixedAmount?: number;
  priority: number;
}

export interface AllocationPlan {
  id: string;
  workspaceId: string;
  mode: AllocationMode;
  unallocatedIncome: number;
  items: AllocationPlanItem[];
  updatedAt: number;
}

export interface FinancialInsight {
  id: string;
  kind: 'warning' | 'info' | 'opportunity';
  title: string;
  detail: string;
  metric?: string;
  actionRoute?: AppRoute;
  actionLabel?: string;
}

export interface PersistedLedgerState {
  schemaVersion: 4;
  profile?: FinancialProfile;
  workspaces?: FinancialWorkspace[];
  activeWorkspaceId?: string;
  categorizationRules?: CategorizationRule[];
  virtualBuckets?: VirtualBucket[];
  allocationPlan?: AllocationPlan;
  accounts: FinancialAccount[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  subscriptions: SubscriptionItem[];
  documents: FinancialDocument[];
  reconciliations: ReconciliationRecord[];
  holdings: Holding[];
  trades: TradeRecord[];
  sips: SipPlan[];
  corporateActions: CorporateAction[];
  bills: RecurringBill[];
  priceAlerts: PriceAlert[];
  watchlist: string[];
  notificationPrefs: NotificationPreferences;
  notifications: NotificationDeliveryRecord[];
  syncQueue: SyncQueueItem[];
  lastSyncedAt?: number;
  settings: AppSettings;
}

export type AppRoute =
  | '/'
  | '/login'
  | '/reset-password'
  | '/privacy'
  | '/terms'
  | '/admin'
  | '/app/overview'
  | '/app/inbox'
  | '/app/transactions'
  | '/app/accounts'
  | '/app/money-plan'
  | '/app/budgets'
  | '/app/investments'
  | '/app/goals'
  | '/app/planner'
  | '/app/calendar'
  | '/app/reports'
  | '/app/automations'
  | '/app/settings';
