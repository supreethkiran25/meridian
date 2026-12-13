import type {
  AllocationMode,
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
  const assignments: AllocationAssignment[] = [];

  if (params.mode === 'percentage') {
    for (const b of sorted) {
      const pct = Math.max(0, params.customPercentages?.[b.id] ?? 100 / sorted.length);
      const amt = roundMoney((totalIncome * pct) / 100);
      assignments.push({
        bucketId: b.id,
        bucketName: b.name,
        assignedAmount: amt,
        priority: b.priority,
      });
      remaining = subMoney(remaining, amt);
    }
  } else if (params.mode === 'fixed' || params.mode === 'envelope') {
    for (const b of sorted) {
      const desired = Math.max(0, params.customFixed?.[b.id] ?? b.targetAmount ?? 0);
      const assigned = Math.min(remaining, roundMoney(desired));
      assignments.push({
        bucketId: b.id,
        bucketName: b.name,
        assignedAmount: assigned,
        priority: b.priority,
      });
      remaining = Math.max(0, subMoney(remaining, assigned));
    }
  } else {
    // Recommended / Zero-based / Hybrid: priority-ordered allocation
    const weights = sorted.map((b) => {
      const cat = b.category.toLowerCase();
      if (cat.includes('rent') || cat.includes('essential') || cat.includes('grocer')) return 35;
      if (cat.includes('tax') || cat.includes('bill') || cat.includes('emi')) return 15;
      if (cat.includes('emergency') || cat.includes('saving')) return 20;
      if (cat.includes('invest') || cat.includes('goal')) return 20;
      return 10;
    });
    const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;
    sorted.forEach((b, idx) => {
      const amt =
        idx === sorted.length - 1 && params.mode === 'zero_based'
          ? Math.max(0, remaining)
          : roundMoney((totalIncome * weights[idx]) / totalWeight);
      assignments.push({
        bucketId: b.id,
        bucketName: b.name,
        assignedAmount: amt,
        priority: b.priority,
      });
      remaining = subMoney(remaining, amt);
    });
  }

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

export function redistributeBuckets(
  buckets: VirtualBucket[],
  fromBucketId: string,
  toBucketId: string,
  amount: number
): VirtualBucket[] {
  const move = roundMoney(Math.max(0, amount));
  if (move <= 0 || fromBucketId === toBucketId) return buckets;
  const source = buckets.find((b) => b.id === fromBucketId);
  if (!source) return buckets;
  const available = Math.max(0, subMoney(addMoney(source.allocatedAmount, source.rolloverBalance), source.spentAmount));
  const actualMove = Math.min(move, available);
  if (actualMove <= 0) return buckets;

  return buckets.map((b) => {
    if (b.id === fromBucketId) {
      return { ...b, allocatedAmount: Math.max(0, subMoney(b.allocatedAmount, actualMove)) };
    }
    if (b.id === toBucketId) {
      return { ...b, allocatedAmount: addMoney(b.allocatedAmount, actualMove) };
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
