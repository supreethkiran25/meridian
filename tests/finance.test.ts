import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceBillDueDate,
  buildMoneyTimeline,
  computeAccountBalances,
  computeBillStatuses,
  computeBudgetUtilization,
  computeMonthlyTotals,
  computePortfolioSummary,
  computeSafeToSpend,
  computeXIRR,
} from '../src/utils/calculations.ts';
import { formatMoney } from '../src/utils/formatters.ts';
import {
  buildImportPreview,
  inferColumnMapping,
  parseCsvText,
} from '../src/utils/csvImport.ts';
import { hashPasswordLocal, sanitizeCsvCell } from '../src/utils/security.ts';
import { migrateLegacyState } from '../src/services/storage.ts';
import { fetchQuote } from '../src/services/marketApi.ts';
import type {
  BudgetCategory,
  FinancialAccount,
  FinancialGoal,
  Holding,
  RecurringBill,
  SipPlan,
  StockQuote,
  Transaction,
} from '../src/types/finance.ts';

test('computeMonthlyTotals ignores transfers and computes net cashflow & savings rate', () => {
  const txs: Transaction[] = [
    { id: '1', title: 'Salary', amount: 185000, type: 'income', category: 'Salary', date: '2026-12-01', accountId: 'acc-1', account: 'HDFC' },
    { id: '2', title: 'Rent', amount: 32000, type: 'expense', category: 'Housing & Rent', date: '2026-12-02', accountId: 'acc-1', account: 'HDFC' },
    { id: '3', title: 'Groceries', amount: 14250, type: 'expense', category: 'Groceries & Blinkit', date: '2026-12-05', accountId: 'acc-1', account: 'UPI' },
    { id: '4', title: 'Card Payoff', amount: 18000, type: 'transfer', category: 'Card Repayment', date: '2026-12-06', accountId: 'acc-1', toAccountId: 'acc-card', account: 'HDFC' },
  ];

  const res = computeMonthlyTotals(txs, '2026-12');
  assert.equal(res.income, 185000);
  assert.equal(res.expenses, 46250);
  assert.equal(res.netCashflow, 138750);
  assert.equal(res.savingsRate, 75);
});

test('computeBudgetUtilization flags over-budget and near-limit categories', () => {
  const budgets: BudgetCategory[] = [
    { id: 'b1', name: 'Groceries & Blinkit', monthlyLimit: 10000, accentHex: '#16a34a' },
    { id: 'b2', name: 'Dining & Swiggy', monthlyLimit: 5000, accentHex: '#d97706' },
  ];
  const txs: Transaction[] = [
    { id: '1', title: 'BigBasket', amount: 11200, type: 'expense', category: 'Groceries & Blinkit', date: '2026-12-04', accountId: 'acc-1', account: 'ICICI' },
    { id: '2', title: 'Swiggy', amount: 4500, type: 'expense', category: 'Dining & Swiggy', date: '2026-12-06', accountId: 'acc-1', account: 'UPI' },
  ];

  const util = computeBudgetUtilization(budgets, txs, '2026-12');
  assert.equal(util[0].isOver, true);
  assert.equal(util[0].remaining, -1200);
  assert.equal(util[1].isWarning, true);
});

test('computeAccountBalances, SafeToSpend, and MoneyTimeline reconcile assets & liabilities', () => {
  const accounts: FinancialAccount[] = [
    { id: 'a1', name: 'HDFC', institution: 'HDFC', type: 'savings', mask: '4812', balance: 200000, updatedAt: 0 },
    { id: 'a2', name: 'UPI', institution: 'BHIM', type: 'upi_wallet', mask: '2041', balance: 10000, updatedAt: 0 },
    { id: 'a3', name: 'Zerodha', institution: 'Zerodha', type: 'brokerage', mask: '9104', balance: 50000, updatedAt: 0 },
    { id: 'a4', name: 'ICICI Card', institution: 'ICICI', type: 'credit_card', mask: '3309', balance: 25000, creditLimit: 300000, updatedAt: 0 },
    { id: 'a5', name: 'Home Loan', institution: 'HDFC', type: 'loan', mask: '7710', balance: 1500000, emiAmount: 20000, dueDay: 5, updatedAt: 0 },
  ];

  const accSummary = computeAccountBalances(accounts);
  assert.equal(accSummary.liquidCash, 210000);
  assert.equal(accSummary.brokerageCash, 50000);
  assert.equal(accSummary.creditCardDebt, 25000);
  assert.equal(accSummary.totalLiabilities, 1525000);

  const bills: RecurringBill[] = [
    { id: 'bill-1', title: 'JioFiber', amount: 1000, category: 'Utilities', dueDate: '2026-12-16', cadence: 'monthly', autopay: false, notifyDaysBefore: 5 },
  ];
  const goals: FinancialGoal[] = [
    { id: 'g1', title: 'Emergency', targetAmount: 500000, currentAmount: 200000, monthlyContribution: 15000, targetDate: '2027-06-01', accentHex: '#16a34a' },
  ];
  const sips: SipPlan[] = [
    { id: 's1', symbol: 'PPFCF.MF', fundName: 'PPFCF', monthlyAmount: 10000, dayOfMonth: 18, active: true },
  ];

  const safe = computeSafeToSpend(accounts, bills, goals, '2026-12');
  assert.equal(safe.safeToSpend, 210000 - 1000 - 25000 - 15000);

  const timeline = buildMoneyTimeline(210000, [], bills, sips, accounts, goals, '2026-12', new Date(2026, 11, 14));
  assert.ok(timeline.some((e) => e.kind === 'bill'));
  assert.ok(timeline.some((e) => e.kind === 'sip'));
  assert.ok(timeline.some((e) => e.kind === 'emi'));
});

test('computePortfolioSummary and Newton-Raphson computeXIRR compute accurate returns', () => {
  const holdings: Holding[] = [
    { id: 'h1', symbol: 'RELIANCE.NS', name: 'Reliance', sector: 'Energy', assetClass: 'Equity', shares: 10, avgCost: 1200 },
    { id: 'h2', symbol: 'PPFCF.MF', name: 'Parag Parikh', sector: 'MF', assetClass: 'Mutual Fund', shares: 100, avgCost: 80 },
  ];
  const quotes: Record<string, StockQuote> = {
    'RELIANCE.NS': {
      symbol: 'RELIANCE.NS', name: 'Reliance', price: 1400, previousClose: 1350, change: 50, changePercent: 3.7,
      open: 1360, high: 1410, low: 1355, volume: 1000, source: 'yahoo', updatedAt: 0, sparkline: [1350, 1400],
    },
    'PPFCF.MF': {
      symbol: 'PPFCF.MF', name: 'Parag Parikh', price: 90, previousClose: 89, change: 1, changePercent: 1.12,
      open: 89, high: 90, low: 89, volume: 0, source: 'mfapi', updatedAt: 0, sparkline: [89, 90],
    },
  };

  const summary = computePortfolioSummary(holdings, quotes);
  assert.equal(summary.totalMarketValue, 23000);
  assert.equal(summary.totalCostBasis, 20000);
  assert.equal(summary.totalUnrealizedPL, 3000);

  // Exact 1-year 15% return check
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
    },
  ];
  const preview2 = await buildImportPreview(parsed.rows, mapping, existing);
  assert.equal(preview2[0].isDuplicate, true);
  assert.equal(preview2[1].isDuplicate, false);
});

test('Security policies sanitize CSV formula injection and enforce no simulated quotes on real accounts', async () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('@HYPERLINK'), '"\'@HYPERLINK"');

  const h1 = await hashPasswordLocal('secret123', 'salt1');
  const h2 = await hashPasswordLocal('secret123', 'salt1');
  const h3 = await hashPasswordLocal('secret123', 'salt2');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);

  const realQuote = await fetchQuote('NONEXISTENT_REAL_SYMBOL_XYZ', {
    provider: 'auto',
    alphaVantageKey: '',
  });
  assert.equal(realQuote.source, 'unavailable');
});

test('Legacy v2 state migrates cleanly to v3 account-based ledger', () => {
  const legacy = {
    transactions: [
      { id: 't1', title: 'Rent', amount: 30000, type: 'expense', category: 'Housing & Rent', date: '2026-12-01', account: 'HDFC Savings •4812' },
    ],
    settings: { cashBalance: 450000, currency: 'INR', theme: 'dark', marketProvider: 'simulated' },
  };
  const migrated = migrateLegacyState(legacy);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.accounts.find((a) => a.type === 'savings')?.balance, 450000);
  assert.equal(migrated.transactions[0].accountId, migrated.accounts[0].id);
  assert.equal(migrated.settings.marketProvider, 'auto');
});

test('computeBillStatuses, advanceBillDueDate, and INR formatting work accurately', () => {
  const bills: RecurringBill[] = [
    { id: 'b1', title: 'JioFiber', amount: 1179, category: 'Utilities & JioFiber', dueDate: '2026-12-16', cadence: 'monthly', autopay: false, notifyDaysBefore: 5 },
  ];
  const statuses = computeBillStatuses(bills, '2026-12', new Date(2026, 11, 14));
  assert.equal(statuses[0].urgency, 'soon');
  assert.equal(advanceBillDueDate('2026-12-16', 'monthly'), '2027-01-16');
  assert.equal(formatMoney(1250000, 'INR', { compact: true }), '₹12.50L');
  assert.equal(formatMoney(15000000, 'INR', { compact: true }), '₹1.50Cr');
});
