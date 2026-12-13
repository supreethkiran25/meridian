import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Plus,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { InteractiveLineChart, type LineSeriesPoint } from '../components/charts/InteractiveLineChart';
import type {
  BudgetCategory,
  CurrencyCode,
  FinancialAccount,
  FinancialGoal,
  NavTab,
  RecurringBill,
  Transaction,
} from '../types/finance';
import {
  computeAccountBalances,
  computeBillStatuses,
  computeBudgetUtilization,
  computeMonthlySeries,
  computeMonthlyTotals,
  computeSafeToSpend,
  type PortfolioSummary,
} from '../utils/calculations';
import { formatDateShort, formatMoney, formatSignedPercent } from '../utils/formatters';

interface OverviewViewProps {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  bills: RecurringBill[];
  portfolio: PortfolioSummary;
  portfolioXirr: number | null;
  currency: CurrencyCode;
  currentMonthKey: string;
  prevMonthKey: string;
  recentMonthKeys: string[];
  onNavigate: (tab: NavTab) => void;
  onOpenAddTransaction: () => void;
  onOpenImportCsv: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenTrade: (symbol?: string) => void;
  onMarkBillPaid: (bill: RecurringBill) => void;
  onOpenAddBill: () => void;
}

type NetWorthRange = '3M' | '6M' | '1Y';

export const OverviewView: React.FC<OverviewViewProps> = ({
  accounts,
  transactions,
  budgets,
  goals,
  bills,
  portfolio,
  portfolioXirr,
  currency,
  currentMonthKey,
  prevMonthKey,
  recentMonthKeys,
  onNavigate,
  onOpenAddTransaction,
  onOpenImportCsv,
  onEditTransaction,
  onOpenTrade,
  onMarkBillPaid,
  onOpenAddBill,
}) => {
  const [range, setRange] = useState<NetWorthRange>('6M');

  const accSummary = useMemo(() => computeAccountBalances(accounts), [accounts]);
  const safeBreakdown = useMemo(
    () => computeSafeToSpend(accounts, bills, goals, currentMonthKey),
    [accounts, bills, goals, currentMonthKey]
  );

  const totalAssets = accSummary.totalAssetsCash + portfolio.totalMarketValue;
  const netWorth = totalAssets - accSummary.totalLiabilities;

  const currentTotals = useMemo(
    () => computeMonthlyTotals(transactions, currentMonthKey),
    [transactions, currentMonthKey]
  );
  const prevTotals = useMemo(
    () => computeMonthlyTotals(transactions, prevMonthKey),
    [transactions, prevMonthKey]
  );

  const budgetRows = useMemo(
    () => computeBudgetUtilization(budgets, transactions, currentMonthKey).slice(0, 5),
    [budgets, transactions, currentMonthKey]
  );

  const billRows = useMemo(
    () => computeBillStatuses(bills, currentMonthKey).slice(0, 4),
    [bills, currentMonthKey]
  );

  const recentTx = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    [transactions]
  );

  const netWorthHistory: LineSeriesPoint[] = useMemo(() => {
    if (transactions.length === 0 && netWorth === 0) {
      return [];
    }
    const monthlySeries = computeMonthlySeries(transactions, recentMonthKeys);
    const slice = range === '3M' ? monthlySeries.slice(-3) : monthlySeries;
    let running = netWorth;
    const reversed: LineSeriesPoint[] = [];
    for (let i = slice.length - 1; i >= 0; i--) {
      const pt = slice[i];
      reversed.unshift({
        label: pt.label,
        value: Number(running.toFixed(2)),
        secondaryValue:
          i === slice.length - 1 ? Number(portfolio.totalMarketValue.toFixed(2)) : undefined,
      });
      running -= pt.net;
    }
    return reversed;
  }, [transactions, recentMonthKeys, range, netWorth, portfolio.totalMarketValue]);

  const incomeDeltaPct =
    prevTotals.income > 0 ? ((currentTotals.income - prevTotals.income) / prevTotals.income) * 100 : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Single Featured Liquid Glass Hero */}
      <section className="networth-hero" aria-label="Net worth summary">
        <div className="hero-orb-1" aria-hidden="true" />
        <div className="hero-orb-2" aria-hidden="true" />

        <div className="hero-main">
          <span className="hero-eyebrow">
            Net worth ({accounts.length} unified accounts)
          </span>
          <h2 className="hero-value tabular">{formatMoney(netWorth, currency)}</h2>
          <div className="hero-meta-row">
            <span className="glass-chip tabular">
              {portfolio.totalDayChange >= 0 ? (
                <TrendingUp size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <TrendingDown size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              {formatMoney(portfolio.totalDayChange, currency, { signed: true })} (
              {formatSignedPercent(portfolio.totalDayChangePct)}) today
            </span>
            <span className="glass-chip tabular">
              Safe-to-spend {formatMoney(safeBreakdown.safeToSpend, currency, { decimals: 0 })}
            </span>
          </div>
        </div>

        <div className="hero-right">
          <div className="hero-splits">
            <div className="hero-split-item">
              <span className="hero-split-label">Total assets</span>
              <span className="hero-split-val tabular">
                {formatMoney(totalAssets, currency, { decimals: 0 })}
              </span>
            </div>
            <div className="hero-split-item">
              <span className="hero-split-label">Liabilities</span>
              <span className="hero-split-val tabular">
                -{formatMoney(accSummary.totalLiabilities, currency, { decimals: 0 })}
              </span>
            </div>
          </div>

          <div className="hero-actions">
            <button type="button" className="btn-hero-glass" onClick={onOpenAddTransaction}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Add transaction
            </button>
            <button type="button" className="btn-hero-secondary" onClick={onOpenImportCsv}>
              <Upload size={14} aria-hidden="true" />
              Import CSV
            </button>
            <button
              type="button"
              className="btn-hero-secondary"
              onClick={() => onOpenTrade()}
            >
              Log trade
            </button>
          </div>
        </div>
      </section>

      {/* 3 Compact Stat Cards */}
      <section className="stat-grid" aria-label="Monthly summary metrics">
        <div className="stat-card">
          <span className="stat-label">Safe-to-spend cash</span>
          <span className="stat-figure tabular">
            {formatMoney(safeBreakdown.safeToSpend, currency)}
          </span>
          <span className="stat-delta tabular">
            From {formatMoney(safeBreakdown.liquidCash, currency, { decimals: 0 })} liquid cash
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Monthly income &amp; spend</span>
          <span className="stat-figure tabular">{formatMoney(currentTotals.income, currency)}</span>
          <span className="stat-delta tabular">
            Spent {formatMoney(currentTotals.expenses, currency, { decimals: 0 })} ·{' '}
            {formatSignedPercent(incomeDeltaPct, 1)} income vs last mo
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Wealth portfolio &amp; XIRR</span>
          <span className="stat-figure tabular">
            {formatMoney(portfolio.totalMarketValue, currency, { decimals: 0 })}
          </span>
          <span className="stat-delta tabular">
            {portfolio.totalUnrealizedPL >= 0 ? (
              <TrendingUp size={14} color="var(--positive)" aria-hidden="true" />
            ) : (
              <TrendingDown size={14} color="var(--negative)" aria-hidden="true" />
            )}
            {formatSignedPercent(portfolio.totalUnrealizedPLPct)} return
            {portfolioXirr !== null ? ` · ${portfolioXirr.toFixed(1)}% XIRR` : ''}
          </span>
        </div>
      </section>

      {/* Asymmetric Main Row */}
      <div className="grid-2-1">
        <section className="panel" aria-label="Net worth trajectory">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Net worth trajectory</h3>
              <p className="panel-subtitle">Combined assets minus liabilities over time</p>
            </div>
            <div className="segmented" role="group" aria-label="Net worth timeframe">
              {(['3M', '6M', '1Y'] as NetWorthRange[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`segmented-btn ${range === opt ? 'active' : ''}`}
                  onClick={() => setRange(opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
          <div className="panel-body">
            <InteractiveLineChart
              title="Net worth trajectory"
              points={netWorthHistory}
              currency={currency}
              primaryLabel="Net worth"
              secondaryLabel="Invested"
            />
          </div>
        </section>

        <section className="panel" aria-label="Budget health">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Budget health</h3>
              <p className="panel-subtitle">Top spending categories</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('transactions')}
            >
              Manage
            </button>
          </div>
          <div className="hairline-list">
            {budgetRows.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No budget categories set yet. Create categories in Ledger &amp; Budgets.
              </div>
            ) : (
              budgetRows.map((row) => {
              const barColor = row.isOver
                ? 'var(--negative)'
                : row.isWarning
                ? 'var(--warning)'
                : 'var(--accent)';
              return (
                <div
                  key={row.category.id}
                  className="hairline-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 500 }}>{row.category.name}</span>
                    <span className="tabular" style={{ fontSize: 13, color: 'var(--text-2)' }}>
                      {formatMoney(row.spent, currency, { decimals: 0 })} /{' '}
                      {formatMoney(row.category.monthlyLimit, currency, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, row.percentUsed)}%`,
                        background: barColor,
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                    <span style={{ color: row.isOver ? 'var(--negative)' : 'var(--text-3)' }}>
                      {row.isOver
                        ? `${formatMoney(Math.abs(row.remaining), currency, { decimals: 0 })} over limit`
                        : `${formatMoney(row.remaining, currency, { decimals: 0 })} remaining`}
                    </span>
                    <span className="mono" style={{ color: 'var(--text-3)' }}>
                      {row.percentUsed.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            }))}
          </div>
        </section>
      </div>

      {/* Bottom Row */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Upcoming bills">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Upcoming bills</h3>
              <p className="panel-subtitle">Reminders trigger automatically before due dates</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAddBill}>
              <Plus size={14} aria-hidden="true" />
              Add bill
            </button>
          </div>
          <div className="hairline-list">
            {billRows.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No scheduled bills yet. Add recurring rent, utilities, or subscriptions.
              </div>
            ) : (
              billRows.map(({ bill, isPaidThisMonth, daysLeft, urgency }) => (
                <div key={bill.id} className="hairline-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{bill.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 2 }}>
                      Due {formatDateShort(bill.dueDate)} · {bill.autopay ? 'Autopay on' : 'Manual pay'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div className="tabular" style={{ fontSize: 14, fontWeight: 600 }}>
                        {formatMoney(bill.amount, currency)}
                      </div>
                      <span
                        className={`status-pill ${
                          urgency === 'paid'
                            ? 'status-positive'
                            : urgency === 'overdue'
                            ? 'status-negative'
                            : urgency === 'soon'
                            ? 'status-warning'
                            : 'status-neutral'
                        }`}
                        style={{ marginTop: 3 }}
                      >
                        {urgency === 'paid' && <CheckCircle2 size={11} aria-hidden="true" />}
                        {urgency === 'soon' && <Bell size={11} aria-hidden="true" />}
                        {isPaidThisMonth
                          ? 'Paid'
                          : daysLeft < 0
                          ? `Overdue ${Math.abs(daysLeft)}d`
                          : daysLeft === 0
                          ? 'Due today'
                          : `In ${daysLeft}d`}
                      </span>
                    </div>
                    {!isPaidThisMonth && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onMarkBillPaid(bill)}
                      >
                        Mark paid
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel" aria-label="Recent transactions">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent activity</h3>
              <p className="panel-subtitle">Account-linked income, expenses &amp; transfers</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('transactions')}
            >
              View all
            </button>
          </div>
          <div className="hairline-list">
            {recentTx.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No transactions yet. Add an entry or import a bank statement CSV.
              </div>
            ) : (
              recentTx.map((tx) => (
                <div
                  key={tx.id}
                  className="hairline-row interactive"
                  onClick={() => onEditTransaction(tx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEditTransaction(tx);
                    }
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: tx.type === 'income' ? 'var(--positive-bg)' : 'var(--bg)',
                        color: tx.type === 'income' ? 'var(--positive)' : 'var(--text-2)',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {tx.type === 'income' ? (
                        <ArrowDownLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                      ) : tx.type === 'transfer' ? (
                        <ArrowLeftRight size={15} strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {tx.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
                        {tx.category} · {tx.account} · {formatDateShort(tx.date)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color:
                        tx.type === 'income'
                          ? 'var(--positive)'
                          : tx.type === 'transfer'
                          ? 'var(--text-2)'
                          : 'var(--text)',
                    }}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-'}
                    {formatMoney(tx.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
