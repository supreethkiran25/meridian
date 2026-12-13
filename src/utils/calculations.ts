import type {
  BudgetCategory,
  FinancialAccount,
  FinancialGoal,
  Holding,
  RecurringBill,
  SipPlan,
  StockQuote,
  SubscriptionItem,
  TradeRecord,
  Transaction,
} from '../types/finance.ts';
import { daysUntilDate, getMonthKey } from './formatters.ts';
import {
  addMoney,
  computeTradeValue,
  fromPaise,
  roundMoney,
  subMoney,
  toPaise,
} from './money.ts';

export interface MonthlyTotals {
  income: number;
  expenses: number;
  refunds: number;
  netCashflow: number;
  savingsRate: number;
}

/**
 * Computes monthly income, expenses (net of refunds), and savings rate using integer-paise math.
 */
export function computeMonthlyTotals(transactions: Transaction[], monthKey: string): MonthlyTotals {
  let incomePaise = 0;
  let expensePaise = 0;
  let refundPaise = 0;

  for (const tx of transactions) {
    if (getMonthKey(tx.date) !== monthKey) continue;
    const amt = toPaise(tx.amount);
    if (tx.type === 'transfer') continue;
    if (tx.type === 'income') {
      if (tx.isRefund) {
        refundPaise += amt;
        expensePaise -= amt;
      } else {
        incomePaise += amt;
      }
    } else if (tx.type === 'expense') {
      expensePaise += amt;
    }
  }

  const cleanExpenses = Math.max(0, expensePaise);
  const netPaise = incomePaise - cleanExpenses;
  const income = fromPaise(incomePaise);
  const expenses = fromPaise(cleanExpenses);
  const netCashflow = fromPaise(netPaise);
  const savingsRate = income > 0 ? Number(((netCashflow / income) * 100).toFixed(2)) : 0;

  return {
    income,
    expenses,
    refunds: fromPaise(refundPaise),
    netCashflow,
    savingsRate,
  };
}

export interface AccountBalancesSummary {
  liquidCash: number;
  brokerageCash: number;
  creditCardDebt: number;
  loanDebt: number;
  totalAssetsCash: number;
  totalLiabilities: number;
}

export function computeAccountBalances(accounts: FinancialAccount[]): AccountBalancesSummary {
  let liquidPaise = 0;
  let brokeragePaise = 0;
  let cardPaise = 0;
  let loanPaise = 0;

  for (const acc of accounts) {
    const bal = toPaise(acc.balance);
    if (
      acc.type === 'checking' ||
      acc.type === 'savings' ||
      acc.type === 'upi_wallet' ||
      acc.type === 'cash'
    ) {
      liquidPaise += bal;
    } else if (acc.type === 'brokerage') {
      brokeragePaise += bal;
    } else if (acc.type === 'credit_card') {
      cardPaise += bal;
    } else if (acc.type === 'loan') {
      loanPaise += bal;
    }
  }

  return {
    liquidCash: fromPaise(liquidPaise),
    brokerageCash: fromPaise(brokeragePaise),
    creditCardDebt: fromPaise(cardPaise),
    loanDebt: fromPaise(loanPaise),
    totalAssetsCash: fromPaise(liquidPaise + brokeragePaise),
    totalLiabilities: fromPaise(cardPaise + loanPaise),
  };
}

/**
 * Reconciles an account's stored balance against openingBalance + ledger transactions.
 */
export function computeExpectedAccountBalance(
  account: FinancialAccount,
  transactions: Transaction[]
): number {
  let balPaise = toPaise(account.openingBalance ?? 0);
  const isLiability = account.type === 'credit_card' || account.type === 'loan';

  for (const tx of transactions) {
    const amt = toPaise(tx.amount);
    if (tx.type === 'income' && tx.accountId === account.id) {
      balPaise += isLiability ? -amt : amt;
    } else if (tx.type === 'expense' && tx.accountId === account.id) {
      balPaise += isLiability ? amt : -amt;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) {
        balPaise += isLiability ? amt : -amt;
      }
      if (tx.toAccountId === account.id) {
        balPaise += isLiability ? -amt : amt;
      }
    }
  }

  return Math.max(0, fromPaise(balPaise));
}

export interface BudgetUtilization {
  category: BudgetCategory;
  spent: number;
  remaining: number;
  percentUsed: number;
  isOver: boolean;
  isWarning: boolean;
}

export function computeBudgetUtilization(
  budgets: BudgetCategory[],
  transactions: Transaction[],
  monthKey: string
): BudgetUtilization[] {
  const spendByCat = new Map<string, number>();

  for (const tx of transactions) {
    if (getMonthKey(tx.date) !== monthKey) continue;
    if (tx.type === 'expense') {
      spendByCat.set(tx.category, (spendByCat.get(tx.category) ?? 0) + toPaise(tx.amount));
    } else if (tx.type === 'income' && tx.isRefund) {
      spendByCat.set(tx.category, (spendByCat.get(tx.category) ?? 0) - toPaise(tx.amount));
    }
  }

  return budgets
    .map((category) => {
      const spent = Math.max(0, fromPaise(spendByCat.get(category.name) ?? 0));
      const remaining = subMoney(category.monthlyLimit, spent);
      const percentUsed =
        category.monthlyLimit > 0 ? (spent / category.monthlyLimit) * 100 : 0;
      return {
        category,
        spent,
        remaining,
        percentUsed,
        isOver: spent > category.monthlyLimit,
        isWarning: percentUsed >= 85 && spent <= category.monthlyLimit,
      };
    })
    .sort((a, b) => b.percentUsed - a.percentUsed);
}

export interface HoldingValuation {
  holding: Holding;
  quote: StockQuote;
  marketValue: number;
  costBasis: number;
  unrealizedPL: number;
  unrealizedPLPct: number;
  dayChangeValue: number;
  weightPct: number;
}

export interface PortfolioSummary {
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedPL: number;
  totalUnrealizedPLPct: number;
  totalDayChange: number;
  totalDayChangePct: number;
  totalFeesPaid: number;
  totalDividendsEarned: number;
  unavailableCount: number;
  holdings: HoldingValuation[];
}

export function computePortfolioSummary(
  holdings: Holding[],
  quotes: Record<string, StockQuote>,
  trades: TradeRecord[] = []
): PortfolioSummary {
  let totalMarketPaise = 0;
  let totalCostPaise = 0;
  let totalDayPaise = 0;
  let unavailableCount = 0;

  const provisional = holdings.map((holding) => {
    const quote = quotes[holding.symbol] ?? {
      symbol: holding.symbol,
      name: holding.name,
      price: 0,
      previousClose: 0,
      change: 0,
      changePercent: 0,
      open: 0,
      high: 0,
      low: 0,
      volume: 0,
      source: 'unavailable' as const,
      latencyState: 'unavailable' as const,
      updatedAt: Date.now(),
      sparkline: [],
    };

    const isUnavailable = quote.source === 'unavailable' || quote.price <= 0;
    if (isUnavailable) unavailableCount += 1;

    const effectivePrice = isUnavailable ? holding.avgCost : quote.price;
    const marketValue = computeTradeValue(holding.shares, effectivePrice);
    const costBasis = computeTradeValue(holding.shares, holding.avgCost);
    const unrealizedPL = subMoney(marketValue, costBasis);
    const unrealizedPLPct = costBasis > 0 ? (unrealizedPL / costBasis) * 100 : 0;
    const dayChangeValue = isUnavailable ? 0 : computeTradeValue(holding.shares, quote.change);

    totalMarketPaise += toPaise(marketValue);
    totalCostPaise += toPaise(costBasis);
    totalDayPaise += toPaise(dayChangeValue);

    return {
      holding,
      quote,
      marketValue,
      costBasis,
      unrealizedPL,
      unrealizedPLPct,
      dayChangeValue,
      weightPct: 0,
    };
  });

  const totalMarketValue = fromPaise(totalMarketPaise);
  const totalCostBasis = fromPaise(totalCostPaise);
  const totalDayChange = fromPaise(totalDayPaise);
  const totalUnrealizedPL = subMoney(totalMarketValue, totalCostBasis);
  const totalUnrealizedPLPct =
    totalCostBasis > 0 ? (totalUnrealizedPL / totalCostBasis) * 100 : 0;
  const prevValue = subMoney(totalMarketValue, totalDayChange);
  const totalDayChangePct = prevValue > 0 ? (totalDayChange / prevValue) * 100 : 0;

  let totalFeesPaise = 0;
  let totalDivPaise = 0;
  for (const tr of trades) {
    if (tr.fee) totalFeesPaise += toPaise(tr.fee);
    if (tr.side === 'dividend') totalDivPaise += toPaise(computeTradeValue(tr.shares, tr.price));
  }

  const enriched = provisional
    .map((item) => ({
      ...item,
      weightPct: totalMarketValue > 0 ? (item.marketValue / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  return {
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedPL,
    totalUnrealizedPLPct,
    totalDayChange,
    totalDayChangePct,
    totalFeesPaid: fromPaise(totalFeesPaise),
    totalDividendsEarned: fromPaise(totalDivPaise),
    unavailableCount,
    holdings: enriched,
  };
}

export interface MonthlySeriesPoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export function computeMonthlySeries(
  transactions: Transaction[],
  monthKeys: string[]
): MonthlySeriesPoint[] {
  return monthKeys.map((monthKey) => {
    const totals = computeMonthlyTotals(transactions, monthKey);
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return {
      monthKey,
      label: d.toLocaleDateString('en-IN', { month: 'short' }),
      income: totals.income,
      expenses: totals.expenses,
      net: totals.netCashflow,
    };
  });
}

export interface BillStatusItem {
  bill: RecurringBill;
  isPaidThisMonth: boolean;
  daysLeft: number;
  urgency: 'paid' | 'overdue' | 'soon' | 'upcoming';
}

export function computeBillStatuses(
  bills: RecurringBill[],
  currentMonthKey: string,
  referenceDate = new Date()
): BillStatusItem[] {
  return bills
    .map((bill) => {
      const isPaidThisMonth = bill.lastPaidMonth === currentMonthKey;
      const daysLeft = daysUntilDate(bill.dueDate, referenceDate);
      let urgency: BillStatusItem['urgency'] = 'upcoming';
      if (isPaidThisMonth) urgency = 'paid';
      else if (daysLeft < 0) urgency = 'overdue';
      else if (daysLeft <= bill.notifyDaysBefore) urgency = 'soon';
      return { bill, isPaidThisMonth, daysLeft, urgency };
    })
    .sort((a, b) => {
      if (a.isPaidThisMonth !== b.isPaidThisMonth) return a.isPaidThisMonth ? 1 : -1;
      return a.daysLeft - b.daysLeft;
    });
}

export function advanceBillDueDate(isoDate: string, cadence: RecurringBill['cadence']): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (cadence === 'monthly') dt.setMonth(dt.getMonth() + 1);
  else if (cadence === 'quarterly') dt.setMonth(dt.getMonth() + 3);
  else dt.setFullYear(dt.getFullYear() + 1);

  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface SafeToSpendBreakdown {
  liquidCash: number;
  unpaidBillsThisCycle: number;
  creditCardBalances: number;
  reservedGoalsMonthly: number;
  safeToSpend: number;
}

export function computeSafeToSpend(
  accounts: FinancialAccount[],
  bills: RecurringBill[],
  goals: FinancialGoal[],
  currentMonthKey: string
): SafeToSpendBreakdown {
  const accSummary = computeAccountBalances(accounts);
  let unpaidBillsPaise = 0;
  for (const b of bills) {
    if (b.lastPaidMonth !== currentMonthKey) {
      unpaidBillsPaise += toPaise(b.amount);
    }
  }
  let reservedGoalsPaise = 0;
  for (const g of goals) {
    if (g.currentAmount < g.targetAmount) {
      reservedGoalsPaise += toPaise(g.monthlyContribution);
    }
  }

  const unpaidBillsThisCycle = fromPaise(unpaidBillsPaise);
  const reservedGoalsMonthly = fromPaise(reservedGoalsPaise);
  const safeToSpend = Math.max(
    0,
    fromPaise(
      toPaise(accSummary.liquidCash) -
        unpaidBillsPaise -
        toPaise(accSummary.creditCardDebt) -
        reservedGoalsPaise
    )
  );

  return {
    liquidCash: accSummary.liquidCash,
    unpaidBillsThisCycle,
    creditCardBalances: accSummary.creditCardDebt,
    reservedGoalsMonthly,
    safeToSpend,
  };
}

export interface MoneyTimelineEvent {
  id: string;
  date: string;
  title: string;
  amount: number;
  direction: 'in' | 'out';
  kind: 'bill' | 'sip' | 'emi' | 'goal' | 'tx' | 'subscription';
  projected: boolean;
  runningBalance: number;
}

export function buildMoneyTimeline(
  startingLiquidCash: number,
  transactions: Transaction[],
  bills: RecurringBill[],
  sips: SipPlan[],
  accounts: FinancialAccount[],
  goals: FinancialGoal[],
  currentMonthKey: string,
  subscriptions: SubscriptionItem[] = [],
  referenceDate = new Date()
): MoneyTimelineEvent[] {
  const todayISO = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;

  const events: Array<Omit<MoneyTimelineEvent, 'runningBalance'>> = [];

  const recentTxs = [...transactions]
    .filter((t) => t.type !== 'transfer')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  for (const tx of recentTxs) {
    events.push({
      id: `tl-${tx.id}`,
      date: tx.date,
      title: tx.title,
      amount: tx.amount,
      direction: tx.type === 'income' ? 'in' : 'out',
      kind: 'tx',
      projected: false,
    });
  }

  for (const bill of bills) {
    if (bill.lastPaidMonth === currentMonthKey) continue;
    events.push({
      id: `tl-${bill.id}`,
      date: bill.dueDate >= todayISO ? bill.dueDate : todayISO,
      title: `${bill.title} (Bill)`,
      amount: bill.amount,
      direction: 'out',
      kind: 'bill',
      projected: true,
    });
  }

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    events.push({
      id: `tl-${sub.id}`,
      date: sub.nextBillingDate >= todayISO ? sub.nextBillingDate : todayISO,
      title: `${sub.merchantName} (Subscription)`,
      amount: sub.amount,
      direction: 'out',
      kind: 'subscription',
      projected: true,
    });
  }

  for (const sip of sips) {
    if (!sip.active || sip.lastExecutedMonth === currentMonthKey) continue;
    const nextDt = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), sip.dayOfMonth);
    if (nextDt < referenceDate) nextDt.setMonth(nextDt.getMonth() + 1);
    const iso = `${nextDt.getFullYear()}-${String(nextDt.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(nextDt.getDate()).padStart(2, '0')}`;
    events.push({
      id: `tl-${sip.id}`,
      date: iso,
      title: `${sip.fundName} SIP`,
      amount: sip.monthlyAmount,
      direction: 'out',
      kind: 'sip',
      projected: true,
    });
  }

  for (const acc of accounts) {
    if (acc.type === 'loan' && acc.emiAmount && acc.emiAmount > 0 && acc.balance > 0) {
      const dueDay = acc.dueDay ?? 5;
      const nextDt = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), dueDay);
      if (nextDt < referenceDate) nextDt.setMonth(nextDt.getMonth() + 1);
      const iso = `${nextDt.getFullYear()}-${String(nextDt.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(nextDt.getDate()).padStart(2, '0')}`;
      events.push({
        id: `tl-emi-${acc.id}`,
        date: iso,
        title: `${acc.name} EMI`,
        amount: acc.emiAmount,
        direction: 'out',
        kind: 'emi',
        projected: true,
      });
    }
  }

  const monthlyGoalSum = goals
    .filter((g) => g.currentAmount < g.targetAmount)
    .reduce((sum, g) => addMoney(sum, g.monthlyContribution), 0);
  if (monthlyGoalSum > 0) {
    const endMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1);
    const iso = `${endMonth.getFullYear()}-${String(endMonth.getMonth() + 1).padStart(2, '0')}-01`;
    events.push({
      id: 'tl-goals-monthly',
      date: iso,
      title: 'Monthly goal reserves',
      amount: monthlyGoalSum,
      direction: 'out',
      kind: 'goal',
      projected: true,
    });
  }

  events.sort((a, b) => a.date.localeCompare(b.date));

  let running = startingLiquidCash;
  return events.map((ev) => {
    if (ev.projected) {
      running = ev.direction === 'in' ? addMoney(running, ev.amount) : subMoney(running, ev.amount);
    }
    return { ...ev, runningBalance: running };
  });
}

export interface ForecastPoint {
  dayOffset: number;
  label: string;
  projectedCash: number;
}

/**
 * Deterministic 30 / 60 / 90-day cashflow forecast based on current liquid cash,
 * trailing average monthly non-bill discretionary spend, recurring bills, subscriptions, SIPs, and EMIs.
 */
export function computeCashflowForecast(
  startingLiquidCash: number,
  transactions: Transaction[],
  bills: RecurringBill[],
  subscriptions: SubscriptionItem[],
  sips: SipPlan[],
  accounts: FinancialAccount[],
  horizonDays: 30 | 60 | 90,
  referenceDate = new Date()
): {
  points: ForecastPoint[];
  endingCash: number;
  minCash: number;
  projectedMonthlyInflow: number;
  projectedMonthlyOutflow: number;
} {
  // Estimate recurring monthly inflow from trailing 90 days of non-refund income
  const cutoffMs = referenceDate.getTime() - 90 * 86400_000;
  let recentIncome = 0;
  let recentSpend = 0;
  for (const tx of transactions) {
    const ts = new Date(tx.date).getTime();
    if (Number.isNaN(ts) || ts < cutoffMs) continue;
    if (tx.type === 'income' && !tx.isRefund) recentIncome = addMoney(recentIncome, tx.amount);
    if (tx.type === 'expense') recentSpend = addMoney(recentSpend, tx.amount);
  }
  const monthlyInflow = roundMoney(recentIncome / 3);
  const monthlyRecurringCommitments = roundMoney(
    bills.reduce((s, b) => addMoney(s, b.amount), 0) +
      subscriptions.filter((s) => s.status === 'active').reduce((s, x) => addMoney(s, x.amount), 0) +
      sips.filter((s) => s.active).reduce((s, x) => addMoney(s, x.monthlyAmount), 0) +
      accounts
        .filter((a) => a.type === 'loan' && a.balance > 0 && a.emiAmount)
        .reduce((s, a) => addMoney(s, a.emiAmount ?? 0), 0)
  );
  const monthlyOutflow = Math.max(monthlyRecurringCommitments, roundMoney(recentSpend / 3));

  const dailyNet = (monthlyInflow - monthlyOutflow) / 30;
  const step = horizonDays === 30 ? 3 : horizonDays === 60 ? 5 : 9;

  const points: ForecastPoint[] = [];
  let minCash = startingLiquidCash;
  for (let d = 0; d <= horizonDays; d += step) {
    const dt = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() + d);
    const val = roundMoney(startingLiquidCash + dailyNet * d);
    if (val < minCash) minCash = val;
    points.push({
      dayOffset: d,
      label: d === 0 ? 'Today' : dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      projectedCash: val,
    });
  }

  return {
    points,
    endingCash: points[points.length - 1]?.projectedCash ?? startingLiquidCash,
    minCash,
    projectedMonthlyInflow: monthlyInflow,
    projectedMonthlyOutflow: monthlyOutflow,
  };
}

export interface DetectedRecurringMerchant {
  merchantKey: string;
  displayTitle: string;
  typicalAmount: number;
  occurrences: number;
  lastDate: string;
  category: string;
}

/**
 * Scans transaction history to detect recurring merchants not yet tracked as active subscriptions.
 */
export function detectRecurringMerchants(
  transactions: Transaction[],
  existingSubscriptions: SubscriptionItem[]
): DetectedRecurringMerchant[] {
  const existingNames = new Set(
    existingSubscriptions.map((s) => s.merchantName.toLowerCase())
  );
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const key = tx.title.trim().toLowerCase().replace(/\s+#?\d+$/, '');
    if (existingNames.has(key)) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const detected: DetectedRecurringMerchant[] = [];
  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    const avg = roundMoney(list.reduce((s, t) => addMoney(s, t.amount), 0) / list.length);
    const consistentAmount = list.every((t) => Math.abs(t.amount - avg) <= avg * 0.15);
    if (!consistentAmount) continue;

    detected.push({
      merchantKey: key,
      displayTitle: sorted[0].title,
      typicalAmount: avg,
      occurrences: list.length,
      lastDate: sorted[0].date,
      category: sorted[0].category,
    });
  }

  return detected.sort((a, b) => b.occurrences - a.occurrences);
}

export interface ScenarioProjection {
  years: number;
  baselineCorpus: number;
  simulatedCorpus: number;
  deltaCorpus: number;
  points: Array<{ label: string; baseline: number; simulated: number }>;
}

/**
 * Financial Scenario Simulator (Phase 4 #4): models savings boost, expected return, and inflation.
 */
export function simulateWealthScenario(params: {
  startingWealth: number;
  monthlyContribution: number;
  extraMonthlySaving: number;
  annualReturnPct: number;
  inflationPct: number;
  years: number;
}): ScenarioProjection {
  const { startingWealth, monthlyContribution, extraMonthlySaving, annualReturnPct, inflationPct, years } =
    params;

  const realAnnualRate = (1 + annualReturnPct / 100) / (1 + inflationPct / 100) - 1;
  const monthlyRate = realAnnualRate / 12;

  let base = startingWealth;
  let sim = startingWealth;
  const points: Array<{ label: string; baseline: number; simulated: number }> = [
    { label: 'Now', baseline: roundMoney(base), simulated: roundMoney(sim) },
  ];

  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      base = base * (1 + monthlyRate) + monthlyContribution;
      sim = sim * (1 + monthlyRate) + monthlyContribution + extraMonthlySaving;
    }
    points.push({
      label: `Y${y}`,
      baseline: roundMoney(base),
      simulated: roundMoney(sim),
    });
  }

  return {
    years,
    baselineCorpus: roundMoney(base),
    simulatedCorpus: roundMoney(sim),
    deltaCorpus: subMoney(roundMoney(sim), roundMoney(base)),
    points,
  };
}

export interface CashflowItem {
  date: string;
  amount: number;
}

export function computeXIRR(cashflows: CashflowItem[]): number | null {
  if (cashflows.length < 2) return null;
  const hasPos = cashflows.some((c) => c.amount > 0);
  const hasNeg = cashflows.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const sorted = [...cashflows].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = new Date(sorted[0].date).getTime();
  if (Number.isNaN(t0)) return null;

  const years = sorted.map((c) => (new Date(c.date).getTime() - t0) / (365 * 24 * 60 * 60 * 1000));

  let rate = 0.12;
  for (let iter = 0; iter < 60; iter++) {
    let npv = 0;
    let dNpv = 0;
    for (let i = 0; i < sorted.length; i++) {
      const t = years[i];
      const base = Math.max(0.0001, 1 + rate);
      const factor = Math.pow(base, t);
      npv += sorted[i].amount / factor;
      dNpv -= (t * sorted[i].amount) / (factor * base);
    }

    if (Math.abs(npv) < 1e-4) return Number((rate * 100).toFixed(2));
    if (Math.abs(dNpv) < 1e-8) break;

    const nextRate = rate - npv / dNpv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.99 || nextRate > 10) break;
    if (Math.abs(nextRate - rate) < 1e-6) return Number((nextRate * 100).toFixed(2));
    rate = nextRate;
  }

  return Number((rate * 100).toFixed(2));
}

export function computePortfolioXIRR(
  trades: TradeRecord[],
  totalMarketValue: number,
  asOfDateISO = new Date().toISOString().slice(0, 10)
): number | null {
  if (totalMarketValue <= 0 || trades.length === 0) return null;
  const flows: CashflowItem[] = trades.map((tr) => ({
    date: tr.date,
    amount:
      tr.side === 'buy' || tr.side === 'sip'
        ? -addMoney(computeTradeValue(tr.shares, tr.price), tr.fee ?? 0)
        : subMoney(computeTradeValue(tr.shares, tr.price), tr.fee ?? 0),
  }));
  flows.push({ date: asOfDateISO, amount: totalMarketValue });
  return computeXIRR(flows);
}
