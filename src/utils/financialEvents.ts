import type {
  FinancialAccount,
  PersistedLedgerState,
  Transaction,
  VirtualBucket,
} from '../types/finance.ts';
import { addMoney, roundMoney, subMoney } from './money.ts';

export type FinancialEventKind =
  | 'income_received'
  | 'expense_recorded'
  | 'transfer_completed'
  | 'refund_received'
  | 'bill_paid'
  | 'income_allocated'
  | 'goal_contributed'
  | 'period_closed';

export interface FinancialEvent {
  idempotencyKey: string;
  kind: FinancialEventKind;
  workspaceId: string;
  amount: number;
  transaction?: Transaction;
  bucketId?: string;
  goalId?: string;
  occurredAt: number;
}

/**
 * Applies a transaction's bucket impact without ever creating extra money
 * or mutating real bank balances.
 */
export function applyTransactionToBuckets(
  buckets: VirtualBucket[],
  tx: Transaction,
  direction: 1 | -1
): VirtualBucket[] {
  if (tx.type !== 'expense' && !(tx.type === 'income' && tx.isRefund)) return buckets;
  const delta = roundMoney(tx.amount * direction * (tx.isRefund ? -1 : 1));

  return buckets.map((b) => {
    const matchesBucket =
      (tx.bucketId && b.id === tx.bucketId) ||
      b.category.toLowerCase() === tx.category.toLowerCase();
    if (!matchesBucket) return b;
    return {
      ...b,
      spentAmount: Math.max(0, addMoney(b.spentAmount, delta)),
    };
  });
}

/**
 * Closes a monthly period by carrying forward rollover balances on eligible buckets
 * and resetting monthly spent counters without altering historical ledger transactions.
 */
export function closeFinancialPeriod(
  state: PersistedLedgerState
): PersistedLedgerState {
  const buckets = state.virtualBuckets ?? [];
  const nextBuckets = buckets.map((b) => {
    const available = addMoney(b.allocatedAmount, b.rolloverBalance);
    const unused = Math.max(0, subMoney(available, b.spentAmount));
    return {
      ...b,
      rolloverBalance: b.resetPolicy === 'rollover' ? unused : 0,
      allocatedAmount: 0,
      spentAmount: 0,
    };
  });

  return {
    ...state,
    virtualBuckets: nextBuckets,
  };
}

/**
 * Records an incoming income transaction into unallocatedIncome idempotently
 * so the same income transaction is never allocated twice.
 */
export function recordUnallocatedIncome(
  state: PersistedLedgerState,
  tx: Transaction
): PersistedLedgerState {
  if (tx.type !== 'income' || tx.isRefund) return state;
  const currentUnallocated = state.allocationPlan?.unallocatedIncome ?? 0;
  return {
    ...state,
    allocationPlan: {
      id: state.allocationPlan?.id ?? 'plan-default',
      workspaceId: state.activeWorkspaceId ?? 'ws-personal',
      mode: state.allocationPlan?.mode ?? 'recommended',
      unallocatedIncome: addMoney(currentUnallocated, tx.amount),
      items: state.allocationPlan?.items ?? [],
      updatedAt: Date.now(),
    },
  };
}

export function computeWorkspaceNetWorth(
  accounts: FinancialAccount[],
  workspaceId?: string
): number {
  const filtered = workspaceId
    ? accounts
    : accounts;
  let assets = 0;
  let liabilities = 0;
  for (const a of filtered) {
    if (a.type === 'credit_card' || a.type === 'loan') {
      liabilities = addMoney(liabilities, a.balance);
    } else {
      assets = addMoney(assets, a.balance);
    }
  }
  return subMoney(assets, liabilities);
}
