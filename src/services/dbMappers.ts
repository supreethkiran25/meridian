import type { Database } from '../types/database.ts';
import type { FinancialAccount, Transaction } from '../types/finance.ts';

type DbAccountInsert = Database['public']['Tables']['financial_accounts']['Insert'];
type DbAccountRow = Database['public']['Tables']['financial_accounts']['Row'];
type DbTxInsert = Database['public']['Tables']['transactions']['Insert'];
type DbTxRow = Database['public']['Tables']['transactions']['Row'];

export function toDbAccount(acc: FinancialAccount, userId: string): DbAccountInsert {
  return {
    id: acc.id,
    user_id: userId,
    name: acc.name,
    institution: acc.institution,
    account_type: acc.type,
    mask: acc.mask,
    balance: acc.balance,
    credit_limit: acc.creditLimit ?? null,
    apr: acc.apr ?? null,
    due_day: acc.dueDay ?? null,
    emi_amount: acc.emiAmount ?? null,
    remaining_emis: acc.remainingEmis ?? null,
    version: acc.version ?? 1,
    last_reconciled_at: acc.lastReconciledAt
      ? new Date(acc.lastReconciledAt).toISOString()
      : null,
    last_reconciled_balance: acc.lastReconciledBalance ?? null,
    updated_at: new Date(acc.updatedAt || Date.now()).toISOString(),
  };
}

export function fromDbAccount(row: DbAccountRow): FinancialAccount {
  return {
    id: row.id,
    name: row.name,
    institution: row.institution,
    type: row.account_type as FinancialAccount['type'],
    mask: row.mask,
    openingBalance: Number(row.balance),
    balance: Number(row.balance),
    creditLimit: row.credit_limit !== null ? Number(row.credit_limit) : undefined,
    apr: row.apr !== null ? Number(row.apr) : undefined,
    dueDay: row.due_day ?? undefined,
    emiAmount: row.emi_amount !== null ? Number(row.emi_amount) : undefined,
    remainingEmis: row.remaining_emis ?? undefined,
    version: row.version,
    lastReconciledAt: row.last_reconciled_at
      ? new Date(row.last_reconciled_at).getTime()
      : undefined,
    lastReconciledBalance:
      row.last_reconciled_balance !== null ? Number(row.last_reconciled_balance) : undefined,
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

export function toDbTransaction(tx: Transaction, userId: string): DbTxInsert {
  return {
    id: tx.id,
    user_id: userId,
    title: tx.title,
    amount: tx.amount,
    tx_type: tx.type,
    category: tx.category,
    tx_date: tx.date,
    account_id: tx.accountId,
    to_account_id: tx.toAccountId ?? null,
    notes: tx.notes ?? null,
    bill_id: tx.billId ?? null,
    goal_id: tx.goalId ?? null,
    is_refund: Boolean(tx.isRefund),
    external_hash: tx.externalHash ?? null,
    idempotency_key: tx.idempotencyKey ?? null,
    version: tx.version ?? 1,
    updated_at: new Date(tx.updatedAt || Date.now()).toISOString(),
  };
}

export function fromDbTransaction(row: DbTxRow, accountLabel = ''): Transaction {
  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    type: row.tx_type as Transaction['type'],
    category: row.category,
    date: row.tx_date,
    accountId: row.account_id,
    toAccountId: row.to_account_id ?? undefined,
    account: accountLabel,
    notes: row.notes ?? undefined,
    billId: row.bill_id ?? undefined,
    goalId: row.goal_id ?? undefined,
    isRefund: row.is_refund,
    externalHash: row.external_hash ?? undefined,
    idempotencyKey: row.idempotency_key ?? undefined,
    version: row.version,
    updatedAt: new Date(row.updated_at).getTime(),
  };
}
