import type {
  BudgetCategory,
  FinancialAccount,
  FinancialGoal,
  Holding,
  RecurringBill,
  SipPlan,
  StockQuote,
  TradeRecord,
  Transaction,
} from '../types/finance.ts';
import { daysUntilDate, getMonthKey } from './formatters.ts';

export interface MonthlyTotals {
  income: number;
  expenses: number;
  netCashflow: number;
  savingsRate: number;
}

export function computeMonthlyTotals(transactions: Transaction[], monthKey: string): MonthlyTotals {
  let income = 0;
  let expenses = 0;

  for (const tx of transactions) {
    if (getMonthKey(tx.date) !== monthKey) continue;
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expenses += tx.amount;
    // 'transfer' does not distort income/expense totals
  }

  const netCashflow = income - expenses;
  const savingsRate = income > 0 ? (netCashflow / income) * 100 : 0;
  return { income, expenses, netCashflow, savingsRate };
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
  let liquidCash = 0;
  let brokerageCash = 0;
  let creditCardDebt = 0;
  let loanDebt = 0;

  for (const acc of accounts) {
    if (acc.type === 'checking' || acc.type === 'savings' || acc.type === 'upi_wallet' || acc.type === 'cash') {
      liquidCash += acc.balance;
    } else if (acc.type === 'brokerage') {
      brokerageCash += acc.balance;
    } else if (acc.type === 'credit_card') {
      creditCardDebt += acc.balance;
    } else if (acc.type === 'loan') {
      loanDebt += acc.balance;
    }
  }

  return {
    liquidCash,
    brokerageCash,
    creditCardDebt,
    loanDebt,
    totalAssetsCash: liquidCash + brokerageCash,
    totalLiabilities: creditCardDebt + loanDebt,
  };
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
    if (tx.type !== 'expense' || getMonthKey(tx.date) !== monthKey) continue;
    spendByCat.set(tx.category, (spendByCat.get(tx.category) ?? 0) + tx.amount);
  }

  return budgets
    .map((category) => {
      const spent = spendByCat.get(category.name) ?? 0;
      const remaining = category.monthlyLimit - spent;
      const percentUsed = category.monthlyLimit > 0 ? (spent / category.monthlyLimit) * 100 : 0;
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
  unavailableCount: number;
  holdings: HoldingValuation[];
}

export function computePortfolioSummary(
  holdings: Holding[],
  quotes: Record<string, StockQuote>
): PortfolioSummary {
  let totalMarketValue = 0;
  let totalCostBasis = 0;
  let totalDayChange = 0;
  let unavailableCount = 0;

  const provisional = holdings.map((holding) => {
    const quote = quotes[holding.symbol] ?? {
      symbol: holding.symbol,
      name: holding.name,
      price: holding.avgCost,
      previousClose: holding.avgCost,
      change: 0,
      changePercent: 0,
      open: holding.avgCost,
      high: holding.avgCost,
      low: holding.avgCost,
      volume: 0,
      source: 'unavailable' as const,
      stale: true,
      updatedAt: Date.now(),
      sparkline: [holding.avgCost],
    };

    if (quote.source === 'unavailable') unavailableCount += 1;

    const effectivePrice = quote.source === 'unavailable' ? holding.avgCost : quote.price;
    const marketValue = holding.shares * effectivePrice;
    const costBasis = holding.shares * holding.avgCost;
    const unrealizedPL = marketValue - costBasis;
    const unrealizedPLPct = costBasis > 0 ? (unrealizedPL / costBasis) * 100 : 0;
    const dayChangeValue = quote.source === 'unavailable' ? 0 : holding.shares * quote.change;

    totalMarketValue += marketValue;
    totalCostBasis += costBasis;
    totalDayChange += dayChangeValue;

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

  const enriched = provisional
    .map((item) => ({
      ...item,
      weightPct: totalMarketValue > 0 ? (item.marketValue / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  const totalUnrealizedPL = totalMarketValue - totalCostBasis;
  const totalUnrealizedPLPct = totalCostBasis > 0 ? (totalUnrealizedPL / totalCostBasis) * 100 : 0;
  const previousPortfolioValue = totalMarketValue - totalDayChange;
  const totalDayChangePct =
    previousPortfolioValue > 0 ? (totalDayChange / previousPortfolioValue) * 100 : 0;

  return {
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedPL,
    totalUnrealizedPLPct,
    totalDayChange,
    totalDayChangePct,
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
  const unpaidBillsThisCycle = bills
    .filter((b) => b.lastPaidMonth !== currentMonthKey)
    .reduce((sum, b) => sum + b.amount, 0);
  const reservedGoalsMonthly = goals
    .filter((g) => g.currentAmount < g.targetAmount)
    .reduce((sum, g) => sum + g.monthlyContribution, 0);

  const safeToSpend = Math.max(
    0,
    accSummary.liquidCash - unpaidBillsThisCycle - accSummary.creditCardDebt - reservedGoalsMonthly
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
  kind: 'bill' | 'sip' | 'emi' | 'goal' | 'tx';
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
  referenceDate = new Date()
): MoneyTimelineEvent[] {
  const todayISO = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;

  const events: Array<Omit<MoneyTimelineEvent, 'runningBalance'>> = [];

  // Recent actual transactions (last 10)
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

  // Upcoming unpaid bills
  for (const bill of bills) {
    if (bill.lastPaidMonth === currentMonthKey) continue;
    events.push({
      id: `tl-${bill.id}`,
      date: bill.dueDate >= todayISO ? bill.dueDate : todayISO,
      title: `${bill.title} (Bill due)`,
      amount: bill.amount,
      direction: 'out',
      kind: 'bill',
      projected: true,
    });
  }

  // Active SIP deductions in next 30 days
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

  // Loan EMIs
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

  // Monthly goal auto-allocation
  const monthlyGoalSum = goals
    .filter((g) => g.currentAmount < g.targetAmount)
    .reduce((sum, g) => sum + g.monthlyContribution, 0);
  if (monthlyGoalSum > 0) {
    const endMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1);
    const iso = `${endMonth.getFullYear()}-${String(endMonth.getMonth() + 1).padStart(2, '0')}-01`;
    events.push({
      id: 'tl-goals-monthly',
      date: iso,
      title: 'Monthly goal contributions',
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
      running = ev.direction === 'in' ? running + ev.amount : running - ev.amount;
    }
    return { ...ev, runningBalance: running };
  });
}

export interface CashflowItem {
  date: string; // YYYY-MM-DD
  amount: number; // Negative for investment outflow, positive for redemption/terminal value
}

/**
 * Newton-Raphson XIRR calculation (annualized internal rate of return for irregular cashflows).
 * Returns annualized percentage (e.g., 14.25 for 14.25%), or null if cashflows do not bracket a root.
 */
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

    if (Math.abs(npv) < 1e-4) {
      return Number((rate * 100).toFixed(2));
    }
    if (Math.abs(dNpv) < 1e-8) break;

    const nextRate = rate - npv / dNpv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.99 || nextRate > 10) break;
    if (Math.abs(nextRate - rate) < 1e-6) {
      return Number((nextRate * 100).toFixed(2));
    }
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
        ? -(tr.shares * tr.price)
        : tr.shares * tr.price,
  }));
  flows.push({ date: asOfDateISO, amount: totalMarketValue });
  return computeXIRR(flows);
}
