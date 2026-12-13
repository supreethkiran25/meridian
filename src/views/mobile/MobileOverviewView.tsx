import React from 'react';
import { ArrowDownLeft, ArrowUpRight, PieChart, Plus, TrendingUp, Upload } from 'lucide-react';
import type {
  AppRoute,
  CurrencyCode,
  FinancialAccount,
  RecurringBill,
  Transaction,
  VirtualBucket,
} from '../../types/finance';
import {
  computeAccountBalances,
  computeMonthlyTotals,
  computeSafeToSpend,
  type PortfolioSummary,
} from '../../utils/calculations';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../../utils/formatters';
import { addMoney, subMoney } from '../../utils/money';

interface MobileOverviewViewProps {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  buckets: VirtualBucket[];
  bills: RecurringBill[];
  portfolio: PortfolioSummary;
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
  onNavigate: (route: AppRoute) => void;
  onOpenAddTransaction: () => void;
  onOpenImportCsv: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export const MobileOverviewView: React.FC<MobileOverviewViewProps> = ({
  accounts,
  transactions,
  buckets,
  bills,
  portfolio,
  currency,
  privacyMode,
  currentMonthKey,
  onNavigate,
  onOpenAddTransaction,
  onOpenImportCsv,
  onEditTransaction,
}) => {
  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const accSummary = computeAccountBalances(accounts);
  const netWorth = subMoney(
    addMoney(accSummary.totalAssetsCash, portfolio.totalMarketValue),
    accSummary.totalLiabilities
  );
  const monthTotals = computeMonthlyTotals(transactions, currentMonthKey);
  const safe = computeSafeToSpend(accounts, bills, [], currentMonthKey);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Prominent Balance Header */}
      <section className="networth-summary-bar" style={{ padding: '18px 16px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, opacity: 0.8 }}>Net worth</span>
          <div className="hero-value tabular" style={{ fontSize: 30, fontWeight: 700 }}>
            {fmt(netWorth)}
          </div>
          <span style={{ fontSize: 12.5, opacity: 0.85 }}>
            Safe to spend: <strong>{fmt(safe.safeToSpend, { decimals: 0 })}</strong>
          </span>
        </div>
      </section>

      {/* 4 One-Handed Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        <button type="button" className="btn btn-secondary btn-sm" style={{ flexDirection: 'column', gap: 4, padding: '10px 4px', height: 'auto' }} onClick={onOpenAddTransaction}>
          <Plus size={16} />
          <span style={{ fontSize: 11 }}>Add</span>
        </button>
        <button type="button" className="btn btn-secondary btn-sm" style={{ flexDirection: 'column', gap: 4, padding: '10px 4px', height: 'auto' }} onClick={() => onNavigate('/app/money-plan')}>
          <PieChart size={16} />
          <span style={{ fontSize: 11 }}>Plan</span>
        </button>
        <button type="button" className="btn btn-secondary btn-sm" style={{ flexDirection: 'column', gap: 4, padding: '10px 4px', height: 'auto' }} onClick={onOpenImportCsv}>
          <Upload size={16} />
          <span style={{ fontSize: 11 }}>Import</span>
        </button>
        <button type="button" className="btn btn-secondary btn-sm" style={{ flexDirection: 'column', gap: 4, padding: '10px 4px', height: 'auto' }} onClick={() => onNavigate('/app/investments')}>
          <TrendingUp size={16} />
          <span style={{ fontSize: 11 }}>Wealth</span>
        </button>
      </div>

      {/* Compact Income / Expense Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="stat-card" style={{ padding: 12 }}>
          <span className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowDownLeft size={13} color="var(--positive)" /> Income
          </span>
          <span className="tabular" style={{ fontSize: 16, fontWeight: 700 }}>
            {fmt(monthTotals.income, { decimals: 0 })}
          </span>
        </div>
        <div className="stat-card" style={{ padding: 12 }}>
          <span className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <ArrowUpRight size={13} color="var(--negative)" /> Spent
          </span>
          <span className="tabular" style={{ fontSize: 16, fontWeight: 700 }}>
            {fmt(monthTotals.expenses, { decimals: 0 })}
          </span>
        </div>
      </div>

      {/* Money Buckets Summary */}
      {buckets.length > 0 && (
        <section className="panel">
          <div className="panel-header" style={{ padding: '12px 14px' }}>
            <h3 className="panel-title" style={{ fontSize: 14 }}>Money buckets</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('/app/money-plan')}>
              Manage
            </button>
          </div>
          <div className="hairline-list">
            {buckets.slice(0, 3).map((b) => {
              const rem = subMoney(addMoney(b.allocatedAmount, b.rolloverBalance), b.spentAmount);
              return (
                <div key={b.id} className="hairline-row" style={{ padding: '10px 14px' }}>
                  <span style={{ fontSize: 13.5, fontWeight: 500 }}>{b.name}</span>
                  <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {fmt(rem, { decimals: 0 })} left
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Activity */}
      <section className="panel">
        <div className="panel-header" style={{ padding: '12px 14px' }}>
          <h3 className="panel-title" style={{ fontSize: 14 }}>Recent activity</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('/app/transactions')}>
            See all
          </button>
        </div>
        <div className="hairline-list">
          {transactions.slice(0, 5).map((tx) => (
            <button
              key={tx.id}
              type="button"
              className="hairline-row interactive"
              style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0, padding: '11px 14px' }}
              onClick={() => onEditTransaction(tx)}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{tx.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                  {tx.category} · {formatDateShort(tx.date)}
                </div>
              </div>
              <span
                className="tabular"
                style={{
                  fontWeight: 600,
                  fontSize: 14,
                  color: tx.type === 'income' ? 'var(--positive)' : 'var(--text)',
                }}
              >
                {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                {fmt(tx.amount)}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
