import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react';
import { InteractiveLineChart } from '../components/charts/InteractiveLineChart';
import type {
  CurrencyCode,
  FinancialAccount,
  ReconciliationRecord,
  Transaction,
} from '../types/finance';
import {
  computeAccountBalances,
  computeExpectedAccountBalance,
} from '../utils/calculations';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../utils/formatters';
import { addMoney, subMoney } from '../utils/money';

interface AccountsViewProps {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  reconciliations: ReconciliationRecord[];
  currency: CurrencyCode;
  privacyMode: boolean;
  onOpenAddAccount: () => void;
  onEditAccount: (acc: FinancialAccount) => void;
  onOpenReconcile: (acc: FinancialAccount) => void;
  onPayLiability: (acc: FinancialAccount, amountINR: number) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  transactions,
  reconciliations,
  currency,
  privacyMode,
  onOpenAddAccount,
  onEditAccount,
  onOpenReconcile,
  onPayLiability,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id ?? '');
  const summary = useMemo(() => computeAccountBalances(accounts), [accounts]);
  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const selectedAccount =
    accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  const balanceHistoryPoints = useMemo(() => {
    if (!selectedAccount) return [];
    const relevant = transactions
      .filter(
        (t) =>
          t.accountId === selectedAccount.id || t.toAccountId === selectedAccount.id
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const isLiab =
      selectedAccount.type === 'credit_card' || selectedAccount.type === 'loan';
    let cursor = selectedAccount.openingBalance ?? 0;
    const points = [{ label: 'Opening', value: cursor }];

    for (const tx of relevant) {
      if (tx.type === 'income' && tx.accountId === selectedAccount.id) {
        cursor = isLiab ? subMoney(cursor, tx.amount) : addMoney(cursor, tx.amount);
      } else if (tx.type === 'expense' && tx.accountId === selectedAccount.id) {
        cursor = isLiab ? addMoney(cursor, tx.amount) : subMoney(cursor, tx.amount);
      } else if (tx.type === 'transfer') {
        if (tx.accountId === selectedAccount.id) {
          cursor = isLiab ? addMoney(cursor, tx.amount) : subMoney(cursor, tx.amount);
        }
        if (tx.toAccountId === selectedAccount.id) {
          cursor = isLiab ? subMoney(cursor, tx.amount) : addMoney(cursor, tx.amount);
        }
      }
      points.push({
        label: formatDateShort(tx.date),
        value: Math.max(0, cursor),
      });
    }
    return points;
  }, [selectedAccount, transactions]);

  const assetAccounts = accounts.filter(
    (a) => a.type !== 'credit_card' && a.type !== 'loan'
  );
  const liabilities = accounts.filter(
    (a) => a.type === 'credit_card' || a.type === 'loan'
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="stat-grid" aria-label="Account summary totals">
        <div className="stat-card">
          <span className="stat-label">Liquid cash &amp; wallets</span>
          <span className="stat-figure tabular">{fmt(summary.liquidCash)}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Brokerage cash</span>
          <span className="stat-figure tabular">{fmt(summary.brokerageCash)}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Credit cards &amp; loans</span>
          <span className="stat-figure tabular">{fmt(summary.totalLiabilities)}</span>
        </div>
      </section>

      <div className="grid-1-1">
        <section className="panel" aria-label="Cash and brokerage accounts">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Asset accounts ({assetAccounts.length})</h2>
              <p className="panel-subtitle">Checking, savings, UPI wallets &amp; brokerage</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddAccount}>
              <Plus size={14} aria-hidden="true" />
              Add account
            </button>
          </div>
          <div className="hairline-list">
            {assetAccounts.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No cash or brokerage accounts yet. Add your primary bank account to begin.
              </div>
            ) : (
              assetAccounts.map((acc) => {
                const expected = computeExpectedAccountBalance(acc, transactions);
                const drift = Math.abs(subMoney(acc.balance, expected)) >= 0.01;
                return (
                  <div
                    key={acc.id}
                    className="hairline-row interactive"
                    style={{
                      background:
                        selectedAccount?.id === acc.id ? 'var(--accent-tint)' : undefined,
                    }}
                    onClick={() => setSelectedAccountId(acc.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {acc.type === 'brokerage' ? (
                        <Landmark size={16} color="var(--text-2)" />
                      ) : (
                        <Wallet size={16} color="var(--text-2)" />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 500 }}>
                          {acc.name} · •{acc.mask}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                          {acc.institution}
                          {acc.lastReconciledAt
                            ? ` · Reconciled ${new Date(acc.lastReconciledAt).toLocaleDateString('en-IN')}`
                            : ''}
                          {drift ? ' · Unreconciled drift' : ''}
                        </div>
                      </div>
                    </div>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>
                        {fmt(acc.balance)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onOpenReconcile(acc)}
                        title="Reconcile statement balance"
                      >
                        <Scale size={13} aria-hidden="true" />
                        Reconcile
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onEditAccount(acc)}
                        aria-label={`Edit ${acc.name}`}
                      >
                        <Pencil size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="panel" aria-label="Credit cards and loans">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Credit cards &amp; loans ({liabilities.length})</h2>
              <p className="panel-subtitle">Utilization, EMIs &amp; repayments</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAddAccount}>
              <Plus size={14} aria-hidden="true" />
              Add card / loan
            </button>
          </div>
          <div className="hairline-list">
            {liabilities.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No credit cards or loans tracked.
              </div>
            ) : (
              liabilities.map((acc) => {
                const isCard = acc.type === 'credit_card';
                const limit = acc.creditLimit ?? 100000;
                const utilPct = isCard ? Math.min(100, (acc.balance / limit) * 100) : 0;
                return (
                  <div
                    key={acc.id}
                    className="hairline-row interactive"
                    style={{
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      gap: 8,
                      background:
                        selectedAccount?.id === acc.id ? 'var(--accent-tint)' : undefined,
                    }}
                    onClick={() => setSelectedAccountId(acc.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <CreditCard size={16} color="var(--text-2)" />
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>
                            {acc.name} · •{acc.mask}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            {isCard
                              ? `Limit ${fmt(limit, { decimals: 0 })} · ${utilPct.toFixed(1)}% used`
                              : `EMI ${fmt(acc.emiAmount ?? 0, { decimals: 0 })} · ${acc.remainingEmis ?? 0} EMIs left`}
                          </div>
                        </div>
                      </div>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="tabular" style={{ fontWeight: 600 }}>
                          {fmt(acc.balance)}
                        </span>
                        {acc.balance > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              onPayLiability(acc, isCard ? acc.balance : acc.emiAmount ?? acc.balance)
                            }
                          >
                            {isCard ? 'Pay card' : 'Pay EMI'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onOpenReconcile(acc)}
                        >
                          Reconcile
                        </button>
                      </div>
                    </div>
                    {isCard && (
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${utilPct}%`,
                            background: utilPct > 30 ? 'var(--warning)' : 'var(--accent)',
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Balance History & Reconciliation Audit Log */}
      <div className="grid-2-1">
        <section className="panel" aria-label="Account balance history">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                Balance history{selectedAccount ? ` — ${selectedAccount.name}` : ''}
              </h3>
              <p className="panel-subtitle">Reconstructed from opening balance and transactions</p>
            </div>
          </div>
          <div className="panel-body">
            {balanceHistoryPoints.length <= 1 ? (
              <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                Select an account with recorded transactions to view its balance history.
              </div>
            ) : (
              <InteractiveLineChart
                title="Account balance history"
                points={balanceHistoryPoints}
                currency={currency}
                primaryLabel={selectedAccount?.name ?? 'Balance'}
                height={220}
              />
            )}
          </div>
        </section>

        <section className="panel" aria-label="Reconciliation history">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Reconciliation log</h3>
              <p className="panel-subtitle">Statement verification checkpoints</p>
            </div>
          </div>
          <div className="hairline-list">
            {reconciliations.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No reconciliations recorded yet.
              </div>
            ) : (
              reconciliations.slice(0, 6).map((rec) => {
                const acc = accounts.find((a) => a.id === rec.accountId);
                return (
                  <div key={rec.id} className="hairline-row">
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <CheckCircle2 size={14} color="var(--positive)" />
                        {acc?.name ?? rec.accountId}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {new Date(rec.reconciledAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="tabular" style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {fmt(rec.statementBalance)}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                        Diff {fmt(rec.discrepancy, { signed: true })}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
