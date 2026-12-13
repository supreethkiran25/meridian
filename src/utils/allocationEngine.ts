import type {
  AllocationMode,
  PersistedLedgerState,
  BudgetCategory,
  FinancialAccount,
  FinancialGoal,
  FinancialInsight,
  FinancialProfile,
  RecurringBill,
  Transaction,
  VirtualBucket,
} from '../types/finance.ts';
import { computeAccountBalances, computeMonthlyTotals } from './calculations.ts';
import { addMoney, roundMoney, subMoney } from './money.ts';

export interface AllocationAssignment {
  bucketId: string;
  bucketName: string;
  assignedAmount: number;
  priority: number;
}

export interface AllocationResult {
  mode: AllocationMode;
  totalIncome: number;
  totalAssigned: number;
  unallocated: number;
  shortfall: number;
  assignments: AllocationAssignment[];
}

/**
 * Assigns incoming money across virtual buckets without creating duplicate assets
 * or moving real bank balances.
 */
export function allocateIncome(params: {
  incomeAmount: number;
  mode: AllocationMode;
  buckets: VirtualBucket[];
  profile?: FinancialProfile;
  customPercentages?: Record<string, number>;
  customFixed?: Record<string, number>;
}): AllocationResult {
  const totalIncome = roundMoney(Math.max(0, params.incomeAmount));
  const sorted = [...params.buckets].sort((a, b) => a.priority - b.priority);

  if (sorted.length === 0 || totalIncome <= 0) {
    return {
      mode: params.mode,
      totalIncome,
      totalAssigned: 0,
      unallocated: totalIncome,
      shortfall: 0,
      assignments: [],
    };
  }

  let remaining = totalIncome;
  const amounts = sorted.map(() => 0);
  const take = (index: number, requested: number) => {
    const amount = Math.min(remaining, Math.max(0, roundMoney(requested)));
    amounts[index] = addMoney(amounts[index], amount);
    remaining = subMoney(remaining, amount);
  };
  const gaps = sorted.map(b => Math.max(0,
    subMoney(b.targetAmount ?? 0, addMoney(b.allocatedAmount, b.rolloverBalance))
  ));
  // Round cumulative shares, so splitting a single paise can never create two.
  const split = (weights: number[], denominator: number) => {
    const pool = remaining;
    let cumulative = 0;
    weights.forEach((weight, index) => {
      cumulative += weight;
      take(index, subMoney(roundMoney(pool * cumulative / denominator), subMoney(pool, remaining)));
    });
  };

  switch (params.mode) {
    case 'percentage':
      split(sorted.map(b => Math.max(0, params.customPercentages?.[b.id] ?? 100 / sorted.length)), 100);
      break;
    case 'fixed':
      sorted.forEach((b, i) => take(i, params.customFixed?.[b.id] ?? b.targetAmount ?? 0));
      break;
    case 'envelope':
    case 'zero_based':
    case 'hybrid':
      gaps.forEach((gap, i) => take(i, gap));
      if (params.mode === 'zero_based') take(sorted.length - 1, remaining);
      if (params.mode === 'hybrid') split(sorted.map(() => 1), sorted.length);
      break;
    case 'recommended': {
      const weights = sorted.map(b => {
        if (/rent|essential|grocer/i.test(b.category)) return 35;
        if (/tax|bill|emi|utilit/i.test(b.category)) return 15;
        if (/emergency|saving|invest|goal/i.test(b.category)) return 20;
        return 10;
      });
      split(weights, weights.reduce((total, w) => total + w, 0));
      break;
    }
  }
  const assignments = sorted.map((b, i) => ({
    bucketId: b.id, bucketName: b.name, assignedAmount: amounts[i], priority: b.priority,
  }));

  const totalAssigned = roundMoney(
    assignments.reduce((s, a) => addMoney(s, a.assignedAmount), 0)
  );
  const shortfall = totalAssigned > totalIncome ? subMoney(totalAssigned, totalIncome) : 0;
  const unallocated = totalIncome > totalAssigned ? subMoney(totalIncome, totalAssigned) : 0;

  return {
    mode: params.mode,
    totalIncome,
    totalAssigned,
    unallocated,
    shortfall,
    assignments,
  };
}

export function applyAllocation(state: PersistedLedgerState, mode: AllocationMode,
  assignments: Array<{ bucketId: string; amount: number }>): PersistedLedgerState {
  const plan = state.allocationPlan;
  const buckets = state.virtualBuckets ?? [];
  if (!plan) return state;
  const amounts = new Map<string, number>();
  let total = 0;
  for (const { bucketId, amount } of assignments) {
    if (!buckets.some(b => b.id === bucketId) || amounts.has(bucketId) ||
        amount < 0 || roundMoney(amount) !== amount) return state;
    amounts.set(bucketId, amount);
    total = addMoney(total, amount);
  }
  if (total <= 0 || total > plan.unallocatedIncome) return state;
  return {
    ...state,
    allocationPlan: { ...plan, mode, updatedAt: Date.now(), unallocatedIncome: subMoney(plan.unallocatedIncome, total) },
    virtualBuckets: buckets.map(b => ({
      ...b, allocatedAmount: addMoney(b.allocatedAmount, amounts.get(b.id) ?? 0),
    })),
  };
}

export function bucketBalance(b: VirtualBucket) {
  return subMoney(addMoney(b.allocatedAmount, b.rolloverBalance), b.spentAmount);
}

export function redistributeBuckets(
  buckets: VirtualBucket[],
  fromBucketId: string,
  toBucketId: string,
  amount: number
): VirtualBucket[] {
  const move = roundMoney(Math.max(0, amount));
  if (move <= 0 || fromBucketId === toBucketId) return buckets;
  const source = buckets.find((b) => b.id === fromBucketId);
  if (!source || !buckets.some(b => b.id === toBucketId) || move > bucketBalance(source)) return buckets;

  return buckets.map((b) => {
    if (b.id === fromBucketId) {
      const current = Math.min(move, b.allocatedAmount);
      return {
        ...b,
        allocatedAmount: subMoney(b.allocatedAmount, current),
        rolloverBalance: subMoney(b.rolloverBalance, subMoney(move, current)),
      };
    }
    if (b.id === toBucketId) {
      return { ...b, allocatedAmount: addMoney(b.allocatedAmount, move) };
    }
    return b;
  });
}

export function generateFinancialInsights(params: {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  bills: RecurringBill[];
  currentMonthKey: string;
  prevMonthKey: string;
  unallocatedIncome?: number;
}): FinancialInsight[] {
  const insights: FinancialInsight[] = [];
  const curr = computeMonthlyTotals(params.transactions, params.currentMonthKey);
  const prev = computeMonthlyTotals(params.transactions, params.prevMonthKey);
  const accSummary = computeAccountBalances(params.accounts);

  if (prev.expenses > 0 && curr.expenses > prev.expenses * 1.1) {
    const pct = Math.round(((curr.expenses - prev.expenses) / prev.expenses) * 100);
    insights.push({
      id: 'ins-spend-spike',
      kind: 'warning',
      title: `Monthly spending is ${pct}% higher than last month`,
      detail: 'Review recent discretionary transactions or adjust category limits.',
      metric: `+${pct}%`,
      actionRoute: '/app/transactions',
      actionLabel: 'Review ledger',
    });
  }

  for (const b of params.budgets) {
    const spent = params.transactions
      .filter(
        (t) =>
          t.type === 'expense' &&
          t.category === b.name &&
          t.date.startsWith(params.currentMonthKey)
      )
      .reduce((s, t) => addMoney(s, t.amount), 0);
    if (spent > b.monthlyLimit) {
      const over = subMoney(spent, b.monthlyLimit);
      insights.push({
        id: `ins-over-${b.id}`,
        kind: 'warning',
        title: `Exceeded ${b.name} allocation`,
        detail: `You are over your planned limit by ₹${over.toLocaleString('en-IN')}.`,
        metric: `₹${over.toLocaleString('en-IN')}`,
        actionRoute: '/app/money-plan',
        actionLabel: 'Rebalance buckets',
      });
    }
  }

  if ((params.unallocatedIncome ?? 0) > 0) {
    insights.push({
      id: 'ins-unallocated',
      kind: 'opportunity',
      title: 'Unallocated income available',
      detail: 'Assign incoming funds to essential buckets, emergency reserves, or goals.',
      metric: `₹${(params.unallocatedIncome ?? 0).toLocaleString('en-IN')}`,
      actionRoute: '/app/money-plan',
      actionLabel: 'Allocate now',
    });
  }

  if (curr.expenses > 0) {
    const runwayMonths = accSummary.liquidCash / curr.expenses;
    insights.push({
      id: 'ins-runway',
      kind: runwayMonths < 2 ? 'warning' : 'info',
      title: `Liquid cash covers ~${runwayMonths.toFixed(1)} months of expenses`,
      detail: 'Calculated from accessible bank & UPI balances divided by current monthly spend.',
      metric: `${runwayMonths.toFixed(1)} mo`,
      actionRoute: '/app/goals',
      actionLabel: 'View emergency goal',
    });
  }

  return insights.slice(0, 6);
}
