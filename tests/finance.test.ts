import assert from 'node:assert/strict';
import test from 'node:test';
import { FEATURE_FLAGS } from '../src/config/featureFlags.ts';
import { allocateIncome, applyAllocation, bucketBalance, generateFinancialInsights, redistributeBuckets } from '../src/utils/allocationEngine.ts';
import { evaluateAutomationRules, type AutomationRule } from '../src/utils/automationEngine.ts';
import { applyTransactionToBuckets, closeFinancialPeriod, recordUnallocatedIncome } from '../src/utils/financialEvents.ts';
import { categorizeTransaction, createRuleFromCorrection } from '../src/utils/categorization.ts';
import { fetchQuote } from '../src/services/marketApi.ts';
import { captureAppError, redactSensitiveText } from '../src/services/monitoring.ts';
import { fromDbAccount, fromDbTransaction, toDbAccount, toDbTransaction } from '../src/services/dbMappers.ts';
import { enqueueSync, normalizeLoadedState } from '../src/services/storage.ts';
import type {
  BudgetCategory,
  FinancialAccount,
  FinancialGoal,
  Holding,
  RecurringBill,
  SipPlan,
  StockQuote,
  SubscriptionItem,
  Transaction,
} from '../src/types/finance.ts';
import {
  advanceBillDueDate,
  buildMoneyTimeline,
  computeAccountBalances,
  computeBillStatuses,
  computeBudgetUtilization,
  computeCashflowForecast,
  computeExpectedAccountBalance,
  computeMonthlyTotals,
  computePortfolioSummary,
  computeSafeToSpend,
  computeXIRR,
  detectRecurringMerchants,
  simulateWealthScenario,
} from '../src/utils/calculations.ts';
import {
  buildImportPreview,
  inferColumnMapping,
  parseCsvText,
} from '../src/utils/csvImport.ts';
import { formatMoney, maskSensitiveAmount } from '../src/utils/formatters.ts';
import { addMoney, computeTradeValue, mulMoney, subMoney } from '../src/utils/money.ts';
import { sanitizeCsvCell } from '../src/utils/security.ts';

test('Fixed-precision integer paise arithmetic avoids float drift', () => {
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(subMoney(1000.1, 0.3), 999.8);
  assert.equal(mulMoney(123.45, 3), 370.35);
  assert.equal(computeTradeValue(12.345, 1450.2), 17902.72);
});

test('computeMonthlyTotals handles refunds without inflating income and ignores transfers', () => {
  const txs: Transaction[] = [
    {
      id: '1',
      title: 'Salary',
      amount: 185000,
      type: 'income',
      category: 'Salary',
      date: '2026-12-01',
      accountId: 'acc-1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
    {
      id: '2',
      title: 'Rent',
      amount: 32000,
      type: 'expense',
      category: 'Housing & Rent',
      date: '2026-12-02',
      accountId: 'acc-1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
    {
      id: '3',
      title: 'Groceries',
      amount: 14250,
      type: 'expense',
      category: 'Groceries & Blinkit',
      date: '2026-12-05',
      accountId: 'acc-1',
      account: 'UPI',
      version: 1,
      updatedAt: 0,
    },
    {
      id: '4',
      title: 'Amazon Partial Refund',
      amount: 1250,
      type: 'income',
      isRefund: true,
      category: 'Cashback / Refund',
      date: '2026-12-06',
      accountId: 'acc-1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
    {
      id: '5',
      title: 'Card Payoff',
      amount: 18000,
      type: 'transfer',
      category: 'Card Repayment',
      date: '2026-12-07',
      accountId: 'acc-1',
      toAccountId: 'acc-card',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
  ];

  const res = computeMonthlyTotals(txs, '2026-12');
  assert.equal(res.income, 185000);
  // 32000 + 14250 - 1250 refund = 45000
  assert.equal(res.expenses, 45000);
  assert.equal(res.netCashflow, 140000);
});

test('computeBudgetUtilization flags over-budget and near-limit categories', () => {
  const budgets: BudgetCategory[] = [
    { id: 'b1', name: 'Groceries & Blinkit', monthlyLimit: 10000, accentHex: '#15803d' },
    { id: 'b2', name: 'Dining & Swiggy', monthlyLimit: 5000, accentHex: '#b45309' },
  ];
  const txs: Transaction[] = [
    {
      id: '1',
      title: 'BigBasket',
      amount: 11200,
      type: 'expense',
      category: 'Groceries & Blinkit',
      date: '2026-12-04',
      accountId: 'acc-1',
      account: 'ICICI',
      version: 1,
      updatedAt: 0,
    },
    {
      id: '2',
      title: 'Swiggy',
      amount: 4500,
      type: 'expense',
      category: 'Dining & Swiggy',
      date: '2026-12-06',
      accountId: 'acc-1',
      account: 'UPI',
      version: 1,
      updatedAt: 0,
    },
  ];

  const util = computeBudgetUtilization(budgets, txs, '2026-12');
  assert.equal(util[0].isOver, true);
  assert.equal(util[0].remaining, -1200);
  assert.equal(util[1].isWarning, true);
});

test('computeAccountBalances, reconciliation, SafeToSpend, and MoneyTimeline reconcile assets & liabilities', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'a1',
      name: 'HDFC',
      institution: 'HDFC',
      type: 'savings',
      mask: '4812',
      openingBalance: 190000,
      balance: 200000,
      version: 1,
      updatedAt: 0,
    },
    {
      id: 'a2',
      name: 'UPI',
      institution: 'BHIM',
      type: 'upi_wallet',
      mask: '2041',
      openingBalance: 10000,
      balance: 10000,
      version: 1,
      updatedAt: 0,
    },
    {
      id: 'a3',
      name: 'Zerodha',
      institution: 'Zerodha',
      type: 'brokerage',
      mask: '9104',
      openingBalance: 50000,
      balance: 50000,
      version: 1,
      updatedAt: 0,
    },
    {
      id: 'a4',
      name: 'ICICI Card',
      institution: 'ICICI',
      type: 'credit_card',
      mask: '3309',
      openingBalance: 25000,
      balance: 25000,
      creditLimit: 300000,
      version: 1,
      updatedAt: 0,
    },
    {
      id: 'a5',
      name: 'Home Loan',
      institution: 'HDFC',
      type: 'loan',
      mask: '7710',
      openingBalance: 1500000,
      balance: 1500000,
      emiAmount: 20000,
      dueDay: 5,
      version: 1,
      updatedAt: 0,
    },
  ];

  const txs: Transaction[] = [
    {
      id: 't1',
      title: 'Interest',
      amount: 10000,
      type: 'income',
      category: 'Interest',
      date: '2026-12-05',
      accountId: 'a1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
  ];

  assert.equal(computeExpectedAccountBalance(accounts[0], txs), 200000);

  const accSummary = computeAccountBalances(accounts);
  assert.equal(accSummary.liquidCash, 210000);
  assert.equal(accSummary.brokerageCash, 50000);
  assert.equal(accSummary.creditCardDebt, 25000);
  assert.equal(accSummary.totalLiabilities, 1525000);

  const bills: RecurringBill[] = [
    {
      id: 'bill-1',
      title: 'JioFiber',
      amount: 1000,
      category: 'Utilities',
      dueDate: '2026-12-16',
      cadence: 'monthly',
      autopay: false,
      notifyDaysBefore: 5,
    },
  ];
  const goals: FinancialGoal[] = [
    {
      id: 'g1',
      title: 'Emergency',
      targetAmount: 500000,
      currentAmount: 200000,
      monthlyContribution: 15000,
      targetDate: '2027-06-01',
      accentHex: '#15803d',
    },
  ];
  const sips: SipPlan[] = [
    {
      id: 's1',
      symbol: 'PPFCF.MF',
      fundName: 'PPFCF',
      monthlyAmount: 10000,
      dayOfMonth: 18,
      active: true,
    },
  ];

  const safe = computeSafeToSpend(accounts, bills, goals, '2026-12');
  assert.equal(safe.safeToSpend, 210000 - 1000 - 25000 - 15000);

  const timeline = buildMoneyTimeline(
    210000,
    [],
    bills,
    sips,
    accounts,
    goals,
    '2026-12',
    [],
    new Date(2026, 11, 14)
  );
  assert.ok(timeline.some((e) => e.kind === 'bill'));
  assert.ok(timeline.some((e) => e.kind === 'sip'));
  assert.ok(timeline.some((e) => e.kind === 'emi'));

  const forecast = computeCashflowForecast(
    210000,
    txs,
    bills,
    [],
    sips,
    accounts,
    30,
    new Date(2026, 11, 14)
  );
  assert.ok(forecast.points.length >= 10);
});

test('detectRecurringMerchants and simulateWealthScenario compute accurate projections', () => {
  const txs: Transaction[] = [
    {
      id: 's1',
      title: 'Netflix India',
      amount: 649,
      type: 'expense',
      category: 'Subscriptions',
      date: '2026-10-10',
      accountId: 'a1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
    {
      id: 's2',
      title: 'Netflix India',
      amount: 649,
      type: 'expense',
      category: 'Subscriptions',
      date: '2026-11-10',
      accountId: 'a1',
      account: 'HDFC',
      version: 1,
      updatedAt: 0,
    },
  ];
  const existingSubs: SubscriptionItem[] = [];
  const detected = detectRecurringMerchants(txs, existingSubs);
  assert.equal(detected.length, 1);
  assert.equal(detected[0].typicalAmount, 649);

  const scenario = simulateWealthScenario({
    startingWealth: 100000,
    monthlyContribution: 10000,
    extraMonthlySaving: 5000,
    annualReturnPct: 12,
    inflationPct: 6,
    years: 10,
  });
  assert.equal(scenario.points.length, 11);
  assert.ok(scenario.simulatedCorpus > scenario.baselineCorpus);
  assert.ok(scenario.deltaCorpus > 0);
});

test('computePortfolioSummary and Newton-Raphson computeXIRR compute accurate returns', () => {
  const holdings: Holding[] = [
    {
      id: 'h1',
      symbol: 'RELIANCE.NS',
      name: 'Reliance',
      sector: 'Energy',
      assetClass: 'Equity',
      shares: 10,
      avgCost: 1200,
    },
    {
      id: 'h2',
      symbol: 'PPFCF.MF',
      name: 'Parag Parikh',
      sector: 'MF',
      assetClass: 'Mutual Fund',
      shares: 100,
      avgCost: 80,
    },
  ];
  const quotes: Record<string, StockQuote> = {
    'RELIANCE.NS': {
      symbol: 'RELIANCE.NS',
      name: 'Reliance',
      price: 1400,
      previousClose: 1350,
      change: 50,
      changePercent: 3.7,
      open: 1360,
      high: 1410,
      low: 1355,
      volume: 1000,
      source: 'server-proxy',
      latencyState: 'live',
      updatedAt: 0,
      sparkline: [1350, 1400],
    },
    'PPFCF.MF': {
      symbol: 'PPFCF.MF',
      name: 'Parag Parikh',
      price: 90,
      previousClose: 89,
      change: 1,
      changePercent: 1.12,
      open: 89,
      high: 90,
      low: 89,
      volume: 0,
      source: 'amfi-eod',
      latencyState: 'eod',
      updatedAt: 0,
      sparkline: [89, 90],
    },
  };

  const summary = computePortfolioSummary(holdings, quotes);
  assert.equal(summary.totalMarketValue, 23000);
  assert.equal(summary.totalCostBasis, 20000);
  assert.equal(summary.totalUnrealizedPL, 3000);

  const xirr = computeXIRR([
    { date: '2025-12-14', amount: -100000 },
    { date: '2026-12-14', amount: 115000 },
  ]);
  assert.ok(xirr !== null && Math.abs(xirr - 15) < 0.05);
});

test('CSV parser & importer detect columns, categorize, and flag duplicates', async () => {
  const csv = `Date,Narration,Debit,Credit\n12/12/2026,UPI/SWIGGY/LUNCH,485.00,\n10/12/2026,NEFT/CONSULTING,,25000.00`;
  const parsed = parseCsvText(csv);
  const mapping = inferColumnMapping(parsed.headers);
  const preview1 = await buildImportPreview(parsed.rows, mapping, []);
  assert.equal(preview1.length, 2);
  assert.equal(preview1[0].type, 'expense');
  assert.equal(preview1[0].category, 'Dining & Swiggy');
  assert.equal(preview1[1].type, 'income');

  const existing: Transaction[] = [
    {
      id: 'ex-1',
      title: preview1[0].title,
      amount: preview1[0].amount,
      type: preview1[0].type,
      category: preview1[0].category,
      date: preview1[0].date,
      accountId: 'acc-1',
      account: 'HDFC',
      externalHash: preview1[0].externalHash,
      version: 1,
      updatedAt: 0,
    },
  ];
  const preview2 = await buildImportPreview(parsed.rows, mapping, existing);
  assert.equal(preview2[0].isDuplicate, true);
  assert.equal(preview2[1].isDuplicate, false);
});

test('Security, PII redaction, offline idempotency, feature flags, and real-mode quotes hold', async () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('@HYPERLINK'), '"\'@HYPERLINK"');

  const redacted = redactSensitiveText(
    'Failed Bearer secret-jwt-token for user@example.com PAN ABCDE1234F on ₹1,25,000 card 4111222233334444'
  );
  assert.ok(!redacted.includes('user@example.com'));
  assert.ok(!redacted.includes('ABCDE1234F'));
  assert.ok(!redacted.includes('4111222233334444'));
  assert.ok(!redacted.includes('1,25,000'));
  assert.ok(redacted.includes('[REDACTED_EMAIL]'));

  const evt = captureAppError('sync', new Error('token=abc123 failed for ₹999'));
  assert.ok(!evt.message.includes('abc123'));

  // Idempotent sync queue deduplicates same entity & tracks version
  const q1 = enqueueSync([], 'transaction', 'tx-1', 'upsert', 1);
  const q2 = enqueueSync(q1, 'transaction', 'tx-1', 'upsert', 2);
  assert.equal(q2.length, 1);
  assert.equal(q2[0].version, 2);
  assert.ok(q2[0].idempotencyKey.includes('tx-1:v2'));

  // Regulated features remain disabled
  assert.equal(FEATURE_FLAGS.accountAggregator, false);
  assert.equal(FEATURE_FLAGS.brokerOrderExecution, false);

  // Real accounts never fabricate market prices when /api/quotes is unreachable in test runtime
  const realQuote = await fetchQuote('NONEXISTENT_REAL_SYMBOL_XYZ', {
    provider: 'auto',
    accountMode: 'real',
  });
  assert.equal(realQuote.source, 'unavailable');
  assert.equal(realQuote.latencyState, 'unavailable');
});

test('Loaded state normalizes cleanly to v4 schema and privacy mode masks amounts', () => {
  const normalized = normalizeLoadedState(
    {
      accounts: [
        {
          id: 'acc-1',
          name: 'HDFC Savings',
          institution: 'HDFC Bank',
          type: 'savings',
          mask: '4812',
          openingBalance: 450000,
          balance: 450000,
          version: 1,
          updatedAt: 0,
        },
      ],
      settings: {
        cashBalance: 450000,
        currency: 'INR',
        theme: 'dark',
        privacyMode: false,
        sidebarCollapsed: false,
        marketProvider: 'simulated' as unknown as 'auto',
        tickIntervalSec: 30,
        billReminderDays: 5,
        volatilityAlertPct: 3,
        accountMode: 'real',
        dashboardWidgets: [],
      },
    },
    'real'
  );
  assert.equal(normalized.schemaVersion, 4);
  assert.equal(normalized.accounts.find((a) => a.type === 'savings')?.balance, 450000);
  assert.equal(normalized.settings.marketProvider, 'auto');
  assert.ok(normalized.settings.dashboardWidgets.length >= 4);
  assert.equal(maskSensitiveAmount('₹1,25,000', true), '₹ •••••');
});

test('computeBillStatuses, advanceBillDueDate, and INR formatting work accurately', () => {
  const bills: RecurringBill[] = [
    {
      id: 'b1',
      title: 'JioFiber',
      amount: 1179,
      category: 'Utilities & JioFiber',
      dueDate: '2026-12-16',
      cadence: 'monthly',
      autopay: false,
      notifyDaysBefore: 5,
    },
  ];
  const statuses = computeBillStatuses(bills, '2026-12', new Date(2026, 11, 14));
  assert.equal(statuses[0].urgency, 'soon');
  assert.equal(advanceBillDueDate('2026-12-16', 'monthly'), '2027-01-16');
  assert.equal(formatMoney(1250000, 'INR', { compact: true }), '₹12.50L');
  assert.equal(formatMoney(15000000, 'INR', { compact: true }), '₹1.50Cr');
});

test('Meridian OS: Student ₹10,000 allocation, deterministic categorization, bucket redistribution & insights', () => {
  // 1. Student ₹10,000 allocation
  const buckets = [
    { id: 'b-ess', workspaceId: 'ws-personal', name: 'Food & Essentials', category: 'Essentials', allocatedAmount: 0, spentAmount: 0, rolloverBalance: 0, priority: 1, resetPolicy: 'rollover' as const, accentHex: '#0f52ba' },
    { id: 'b-sav', workspaceId: 'ws-personal', name: 'Emergency Savings', category: 'Savings', allocatedAmount: 0, spentAmount: 0, rolloverBalance: 0, priority: 2, resetPolicy: 'rollover' as const, accentHex: '#15803d' },
  ];
  const alloc = allocateIncome({ incomeAmount: 10000, mode: 'zero_based', buckets });
  assert.equal(alloc.totalAssigned, 10000);
  assert.equal(alloc.unallocated, 0);

  // 2. Bucket redistribution does not create extra money
  const funded = buckets.map((b, i) => ({ ...b, allocatedAmount: alloc.assignments[i].assignedAmount }));
  const moved = redistributeBuckets(funded, 'b-ess', 'b-sav', 500);
  const sumAfter = moved.reduce((s, b) => addMoney(s, b.allocatedAmount), 0);
  assert.equal(sumAfter, 10000);

  // 3. Deterministic categorization & rule learning
  const swiggy = categorizeTransaction({ title: 'SWIGGY INSTAMART', type: 'expense' });
  assert.equal(swiggy.category, 'Dining');
  assert.equal(swiggy.needsReview, false);

  const unknown = categorizeTransaction({ title: 'LOCAL XEROX SHOP', type: 'expense' });
  assert.equal(unknown.needsReview, true);

  const rule = createRuleFromCorrection({ title: 'LOCAL XEROX SHOP', category: 'Education' });
  const matched = categorizeTransaction({ title: 'LOCAL XEROX SHOP', type: 'expense', rules: [rule] });
  assert.equal(matched.category, 'Education');
  assert.equal(matched.needsReview, false);

  // 4. Explainable insights
  const insights = generateFinancialInsights({
    accounts: [],
    transactions: [],
    budgets: [],
    goals: [],
    bills: [],
    currentMonthKey: '2026-12',
    prevMonthKey: '2026-11',
    unallocatedIncome: 5000,
  });
  assert.ok(insights.some((i) => i.id === 'ins-unallocated'));
});

test('Phase G: Central financial events update buckets, unallocated income, and period rollover', () => {
  const buckets = [
    { id: 'b-food', workspaceId: 'ws-personal', name: 'Food', category: 'Dining', allocatedAmount: 4000, spentAmount: 0, rolloverBalance: 500, priority: 1, resetPolicy: 'rollover' as const, accentHex: '#0f52ba' },
  ];
  const expenseTx: Transaction = {
    id: 'tx-e1', title: 'Swiggy', amount: 1200, type: 'expense', category: 'Dining',
    date: '2026-12-14', accountId: 'acc-1', account: 'HDFC', version: 1, updatedAt: 0,
  };
  const afterExpense = applyTransactionToBuckets(buckets, expenseTx, 1);
  assert.equal(afterExpense[0].spentAmount, 1200);

  const refundTx: Transaction = {
    id: 'tx-r1', title: 'Swiggy Refund', amount: 200, type: 'income', isRefund: true, category: 'Dining',
    date: '2026-12-14', accountId: 'acc-1', account: 'HDFC', version: 1, updatedAt: 0,
  };
  const afterRefund = applyTransactionToBuckets(afterExpense, refundTx, 1);
  assert.equal(afterRefund[0].spentAmount, 1000);

  const closed = closeFinancialPeriod({
    schemaVersion: 4,
    virtualBuckets: afterRefund,
    accounts: [], transactions: [], budgets: [], goals: [], subscriptions: [],
    documents: [], reconciliations: [], holdings: [], trades: [], sips: [],
    corporateActions: [], bills: [], priceAlerts: [], watchlist: [],
    notificationPrefs: { billReminders: true, priceAlerts: true, browserPushEnabled: false, emailDigestEnabled: false },
    notifications: [], syncQueue: [],
    settings: {
      currency: 'INR', theme: 'light', privacyMode: false, sidebarCollapsed: false,
      marketProvider: 'auto', tickIntervalSec: 30, billReminderDays: 5, volatilityAlertPct: 3,
      accountMode: 'demo', cashBalance: 0, dashboardWidgets: [],
    },
  });
  assert.equal(closed.virtualBuckets?.[0].rolloverBalance, 3500);
  assert.equal(closed.virtualBuckets?.[0].spentAmount, 0);

  const incomeTx: Transaction = {
    id: 'tx-i1', title: 'Salary', amount: 50000, type: 'income', category: 'Salary',
    date: '2026-12-14', accountId: 'acc-1', account: 'HDFC', version: 1, updatedAt: 0,
  };
  const withIncome = recordUnallocatedIncome(closed, incomeTx);
  assert.equal(withIncome.allocationPlan?.unallocatedIncome, 50000);
});

test('Phase H: Automation engine executes WHEN->IF->THEN rules and prevents duplicate runs', () => {
  const rules: AutomationRule[] = [
    {
      id: 'rule-swiggy',
      name: 'Auto-tag Swiggy',
      enabled: true,
      trigger: 'expense_recorded',
      conditionField: 'merchant',
      conditionValue: 'swiggy',
      actionType: 'assign_category',
      actionValue: 'Dining',
      executionCount: 0,
    },
  ];
  const tx: Transaction = {
    id: 'tx-auto-1',
    title: 'Swiggy Order #912',
    amount: 420,
    type: 'expense',
    category: 'Other',
    date: '2026-12-14',
    accountId: 'acc-1',
    account: 'HDFC',
    needsReview: true,
    version: 1,
    updatedAt: 0,
  };
  const executed = new Set<string>();
  const first = evaluateAutomationRules(tx, rules, executed, 'expense_recorded');
  assert.equal(first.updatedTransaction.category, 'Dining');
  assert.equal(first.updatedTransaction.needsReview, false);
  assert.equal(first.matchedRuleIds.length, 1);

  // Second run on same transaction must be a no-op
  const second = evaluateAutomationRules(tx, rules, executed, 'expense_recorded');
  assert.equal(second.matchedRuleIds.length, 0);
});

test('dbMappers: toDbAccount/fromDbAccount and toDbTransaction/fromDbTransaction map schema columns cleanly', () => {
  const acc: FinancialAccount = {
    id: 'acc-map-1',
    name: 'HDFC',
    institution: 'HDFC Bank',
    type: 'savings',
    mask: '4812',
    openingBalance: 10000,
    balance: 14000,
    version: 2,
    updatedAt: 1797200000000,
  };
  const dbAcc = toDbAccount(acc, 'user-1');
  assert.equal(dbAcc.account_type, 'savings');
  assert.equal((dbAcc as Record<string, unknown>).type, undefined);
  const roundAcc = fromDbAccount({ ...dbAcc, is_archived: false, updated_at: new Date(acc.updatedAt).toISOString(), last_reconciled_at: null, last_reconciled_balance: null, credit_limit: null, apr: null, due_day: null, emi_amount: null, remaining_emis: null });
  assert.equal(roundAcc.type, 'savings');
  assert.equal(roundAcc.balance, 14000);

  const tx: Transaction = {
    id: 'tx-map-1',
    title: 'Salary',
    amount: 5000,
    type: 'income',
    category: 'Salary',
    date: '2026-12-14',
    accountId: 'acc-map-1',
    account: 'HDFC •4812',
    version: 1,
    updatedAt: 1797200000000,
  };
  const dbTx = toDbTransaction(tx, 'user-1');
  assert.equal(dbTx.tx_type, 'income');
  assert.equal(dbTx.tx_date, '2026-12-14');
  assert.equal((dbTx as Record<string, unknown>).account, undefined);
  const roundTx = fromDbTransaction({ ...dbTx, updated_at: new Date(tx.updatedAt).toISOString(), to_account_id: null, notes: null, bill_id: null, goal_id: null, is_refund: false, external_hash: null, idempotency_key: null }, 'HDFC •4812');
  assert.equal(roundTx.type, 'income');
  assert.equal(roundTx.date, '2026-12-14');
});

const planBuckets = ['Groceries', 'Savings', 'Rent'].map((name, i) => ({
  id: name, workspaceId: 'ws-personal', name, category: name, priority: i + 1,
  targetAmount: 20, allocatedAmount: 0, spentAmount: 0, rolloverBalance: 0,
  resetPolicy: 'rollover' as const, accentHex: '#0f52ba',
}));

test('Money plan splits conserve paise and distinguish targets from fixed amounts', () => {
  const buckets = planBuckets.map(b => ({ ...b, rolloverBalance: 5 }));
  for (const mode of ['percentage', 'recommended', 'zero_based', 'fixed', 'hybrid', 'envelope'] as const) {
    for (const incomeAmount of [0.01, 0.02, 12.34, 100]) {
      const result = allocateIncome({ mode, buckets, incomeAmount });
      assert.equal(addMoney(result.totalAssigned, result.unallocated), incomeAmount);
      assert.ok(result.assignments.every(a => a.assignedAmount >= 0));
      if (incomeAmount === 100) {
        assert.equal(result.unallocated, mode === 'envelope' ? 55 : mode === 'fixed' ? 40 : 0);
      }
    }
  }
  const split = allocateIncome({ mode: 'percentage', buckets, incomeAmount: 100,
    customPercentages: { Groceries: 25, Savings: 15, Rent: 10 } });
  assert.equal(split.unallocated, 50);
});

test('Moving funds uses rollover exactly once and rejects invalid transfers', () => {
  const buckets = planBuckets.map(b => ({ ...b }));
  Object.assign(buckets[0], {allocatedAmount: 10, rolloverBalance: 40, spentAmount: 15});
  for (const [target, amount] of [['Savings', 35.01], ['Groceries', 1], ['missing', 5], ['Rent', -1]] as const) {
    assert.equal(redistributeBuckets(buckets, 'Groceries', target, amount), buckets);
  }
  const moved = redistributeBuckets(buckets, 'Groceries', 'Savings', 35);
  assert.deepEqual(moved.map(bucketBalance), [0, 35, 0]);
  assert.equal(redistributeBuckets(moved, 'Groceries', 'Rent', 1), moved);
});

test('Income corrections, duplicate assignment and undo preserve the plan balance', () => {
  const state = normalizeLoadedState({virtualBuckets: planBuckets}, 'real');
  const salary: Transaction = {id:'salary', title:'Salary', type:'income', amount:100,
    account:'bank', category:'Salary', date:'2026-12-01', version:1, updatedAt:0};
  const funded = recordUnallocatedIncome(state, salary);
  const rows = [{bucketId:'Rent', amount:75}];
  const assigned = applyAllocation(funded, 'fixed', rows);
  assert.equal(assigned.allocationPlan?.unallocatedIncome, 25);
  assert.equal(assigned.virtualBuckets?.[2].allocatedAmount, 75);
  assert.equal(applyAllocation(assigned, 'fixed', rows), assigned);
  assert.equal(applyAllocation(assigned, 'fixed', [{bucketId:'missing', amount:5}]), assigned);
  assert.equal(recordUnallocatedIncome(assigned, {...salary, isRefund:true}), assigned);
  const reversed = recordUnallocatedIncome(assigned, salary, -1);
  assert.equal(reversed.allocationPlan?.unallocatedIncome, -75);
  assert.equal(recordUnallocatedIncome(reversed, salary).allocationPlan?.unallocatedIncome, 25);
  assert.equal(recordUnallocatedIncome(reversed, {...salary, amount:90}).allocationPlan?.unallocatedIncome, 15);
});
