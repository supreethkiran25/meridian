import React, { useMemo, useState } from 'react';
import { CheckCircle2, Inbox, Sparkles, Tag } from 'lucide-react';
import type {
  AppRoute,
  BudgetCategory,
  CurrencyCode,
  RecurringBill,
  SyncQueueItem,
  Transaction,
} from '../types/finance';
import { computeBillStatuses, computeBudgetUtilization } from '../utils/calculations';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../utils/formatters';

interface InboxViewProps {
  transactions: Transaction[];
  bills: RecurringBill[];
  budgets: BudgetCategory[];
  syncQueue: SyncQueueItem[];
  unallocatedIncome: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
  onApproveTransactionCategory: (txId: string, category: string, createRule: boolean) => void;
  onNavigate: (route: AppRoute) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  transactions,
  bills,
  budgets,
  syncQueue,
  unallocatedIncome,
  currency,
  privacyMode,
  currentMonthKey,
  onApproveTransactionCategory,
  onNavigate,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const fmt = (val: number, opts?: { decimals?: number }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const reviewTransactions = useMemo(
    () => transactions.filter((t) => t.needsReview && !dismissedIds.has(t.id)),
    [transactions, dismissedIds]
  );

  const urgentBills = useMemo(
    () =>
      computeBillStatuses(bills, currentMonthKey).filter(
        (b) => !b.isPaidThisMonth && (b.urgency === 'overdue' || b.urgency === 'soon')
      ),
    [bills, currentMonthKey]
  );

  const overBudgets = useMemo(
    () => computeBudgetUtilization(budgets, transactions, currentMonthKey).filter((u) => u.isOver),
    [budgets, transactions, currentMonthKey]
  );

  const totalItems =
    reviewTransactions.length +
    urgentBills.length +
    overBudgets.length +
    (unallocatedIncome > 0 ? 1 : 0) +
    (syncQueue.length > 0 ? 1 : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Smart Financial Inbox
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
            Actionable items requiring review, categorization, or allocation
          </p>
        </div>
        <span className={`status-pill ${totalItems > 0 ? 'status-warning' : 'status-positive'} tabular`}>
          {totalItems} pending item{totalItems === 1 ? '' : 's'}
        </span>
      </div>

      {totalItems === 0 ? (
        <section className="panel" style={{ padding: 32, textAlign: 'center' }}>
          <Inbox size={28} color="var(--positive)" style={{ margin: '0 auto 10px' }} aria-hidden="true" />
          <h3 style={{ fontSize: 16, fontWeight: 600 }}>Inbox zero</h3>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
            All transactions are categorized, bills are on track, and income is allocated.
          </p>
        </section>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {unallocatedIncome > 0 && (
            <section className="panel">
              <div className="panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={16} color="var(--accent)" aria-hidden="true" />
                  <div>
                    <h3 className="panel-title">Unallocated income ready</h3>
                    <p className="panel-subtitle">
                      {fmt(unallocatedIncome, { decimals: 0 })} waiting to be assigned to virtual buckets
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('/app/money-plan')}
                >
                  Open Money Plan
                </button>
              </div>
            </section>
          )}

          {reviewTransactions.length > 0 && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Transactions needing categorization review</h3>
                  <p className="panel-subtitle">
                    Approve suggested category or save a rule for future matches
                  </p>
                </div>
              </div>
              <div className="hairline-list">
                {reviewTransactions.map((tx) => (
                  <div key={tx.id} className="hairline-row" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{tx.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {formatDateShort(tx.date)} · Suggested: <strong>{tx.category}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {fmt(tx.amount)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onApproveTransactionCategory(tx.id, tx.category, true)}
                      >
                        <Tag size={13} aria-hidden="true" />
                        Approve &amp; create rule
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDismissedIds((s) => new Set(s).add(tx.id))}
                      >
                        <CheckCircle2 size={13} aria-hidden="true" />
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {urgentBills.length > 0 && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Upcoming &amp; overdue bills</h3>
                  <p className="panel-subtitle">Review and mark paid in Transactions</p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('/app/transactions')}>
                  Go to Bills
                </button>
              </div>
              <div className="hairline-list">
                {urgentBills.map(({ bill, urgency }) => (
                  <div key={bill.id} className="hairline-row">
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 13.5 }}>{bill.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        Due {formatDateShort(bill.dueDate)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`status-pill ${urgency === 'overdue' ? 'status-negative' : 'status-warning'}`}>
                        {urgency}
                      </span>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {fmt(bill.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {overBudgets.length > 0 && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h3 className="panel-title">Budget overruns</h3>
                  <p className="panel-subtitle">Categories exceeding their planned limit</p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('/app/budgets')}>
                  Adjust budgets
                </button>
              </div>
              <div className="hairline-list">
                {overBudgets.map((u) => (
                  <div key={u.category.id} className="hairline-row">
                    <span style={{ fontWeight: 500, fontSize: 13.5 }}>{u.category.name}</span>
                    <span className="status-pill status-negative tabular">
                      Over by {fmt(Math.abs(u.remaining), { decimals: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
