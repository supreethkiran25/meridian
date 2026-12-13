import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { InteractiveLineChart, type LineSeriesPoint } from '../components/charts/InteractiveLineChart';
import type {
  AppRoute,
  BudgetCategory,
  CurrencyCode,
  DashboardWidgetConfig,
  FinancialAccount,
  FinancialGoal,
  RecurringBill,
  SipPlan,
  SubscriptionItem,
  Transaction,
} from '../types/finance';
import {
  computeAccountBalances,
  computeBillStatuses,
  computeBudgetUtilization,
  computeCashflowForecast,
  computeMonthlySeries,
  computeMonthlyTotals,
  computeSafeToSpend,
  type PortfolioSummary,
} from '../utils/calculations';
import {
  formatDateShort,
  formatMoney,
  formatSignedPercent,
  maskSensitiveAmount,
} from '../utils/formatters';

interface OverviewViewProps {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  goals: FinancialGoal[];
  bills: RecurringBill[];
  subscriptions: SubscriptionItem[];
  sips: SipPlan[];
  portfolio: PortfolioSummary;
  portfolioXirr: number | null;
  currency: CurrencyCode;
  privacyMode: boolean;
  widgets: DashboardWidgetConfig[];
  currentMonthKey: string;
  prevMonthKey: string;
  recentMonthKeys: string[];
  onNavigate: (route: AppRoute) => void;
  onUpdateWidgets: (next: DashboardWidgetConfig[]) => void;
  onOpenAddTransaction: () => void;
  onOpenImportCsv: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenTrade: () => void;
  onMarkBillPaid: (bill: RecurringBill) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  accounts,
  transactions,
  budgets,
  goals,
  bills,
  subscriptions,
  sips,
  portfolio,
  portfolioXirr,
  currency,
  privacyMode,
  widgets,
  currentMonthKey,
  prevMonthKey,
  recentMonthKeys,
  onNavigate,
  onUpdateWidgets,
  onOpenAddTransaction,
  onOpenImportCsv,
  onEditTransaction,
  onOpenTrade,
  onMarkBillPaid,
}) => {
  const [customizing, setCustomizing] = useState(false);

  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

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

  const forecast30 = useMemo(
    () =>
      computeCashflowForecast(
        accSummary.liquidCash,
        transactions,
        bills,
        subscriptions,
        sips,
        accounts,
        30
      ),
    [accSummary.liquidCash, transactions, bills, subscriptions, sips, accounts]
  );

  const netWorthHistory: LineSeriesPoint[] = useMemo(() => {
    if (transactions.length === 0 && netWorth === 0) return [];
    const monthlySeries = computeMonthlySeries(transactions, recentMonthKeys);
    let running = netWorth;
    const reversed: LineSeriesPoint[] = [];
    for (let i = monthlySeries.length - 1; i >= 0; i--) {
      const pt = monthlySeries[i];
      reversed.unshift({
        label: pt.label,
        value: Number(running.toFixed(2)),
        secondaryValue:
          i === monthlySeries.length - 1
            ? Number(portfolio.totalMarketValue.toFixed(2))
            : undefined,
      });
      running -= pt.net;
    }
    return reversed;
  }, [transactions, recentMonthKeys, netWorth, portfolio.totalMarketValue]);

  const incomeDeltaPct =
    prevTotals.income > 0 ? ((currentTotals.income - prevTotals.income) / prevTotals.income) * 100 : 0;

  const isVisible = (id: DashboardWidgetConfig['id']) =>
    widgets.find((w) => w.id === id)?.visible ?? true;

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onUpdateWidgets(copy);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setCustomizing((v) => !v)}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          {customizing ? 'Done customizing' : 'Customize widgets'}
        </button>
      </div>

      {customizing && (
        <section className="panel" aria-label="Customize overview widgets">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Dashboard widgets</h2>
              <p className="panel-subtitle">Toggle visibility and reorder sections</p>
            </div>
          </div>
          <div className="hairline-list">
            {widgets.map((w, idx) => (
              <div key={w.id} className="hairline-row">
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                  <input
                    type="checkbox"
                    checked={w.visible}
                    onChange={(e) =>
                      onUpdateWidgets(
                        widgets.map((item) =>
                          item.id === w.id ? { ...item, visible: e.target.checked } : item
                        )
                      )
                    }
                    style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                  />
                  {w.label}
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === 0}
                    onClick={() => moveWidget(idx, -1)}
                    aria-label={`Move ${w.label} up`}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === widgets.length - 1}
                    onClick={() => moveWidget(idx, 1)}
                    aria-label={`Move ${w.label} down`}
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {isVisible('networth') && (
        <section className="networth-summary-bar" aria-label="Net worth summary">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-2)', fontWeight: 500 }}>
              Net worth ({accounts.length} accounts · {portfolio.holdings.length} positions)
            </span>
            <h2 className="hero-value tabular">{fmt(netWorth)}</h2>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-2)' }}>
              <span className="tabular">Assets {fmt(totalAssets, { decimals: 0 })}</span>
              <span>·</span>
              <span className="tabular">Liabilities {fmt(accSummary.totalLiabilities, { decimals: 0 })}</span>
              <span>·</span>
              <span className="tabular">
                Market today {fmt(portfolio.totalDayChange, { signed: true })} (
                {formatSignedPercent(portfolio.totalDayChangePct)})
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddTransaction}>
              <Plus size={14} aria-hidden="true" />
              Add transaction
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenImportCsv}>
              <Upload size={14} aria-hidden="true" />
              Import CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenTrade}>
              Log trade
            </button>
          </div>
        </section>
      )}

      {isVisible('safetospend') && (
        <section className="stat-grid" aria-label="Monthly KPIs">
          <div className="stat-card">
            <span className="stat-label">Safe-to-spend cash</span>
            <span className="stat-figure tabular">{fmt(safeBreakdown.safeToSpend)}</span>
            <span className="stat-delta tabular">
              Liquid {fmt(safeBreakdown.liquidCash, { decimals: 0 })} minus bills, cards &amp; goals
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Monthly income &amp; net spend</span>
            <span className="stat-figure tabular">{fmt(currentTotals.income)}</span>
            <span className="stat-delta tabular">
              Spent {fmt(currentTotals.expenses, { decimals: 0 })} · {formatSignedPercent(incomeDeltaPct, 1)} vs prior mo
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Investments &amp; XIRR</span>
            <span className="stat-figure tabular">
              {fmt(portfolio.totalMarketValue, { decimals: 0 })}
            </span>
            <span className="stat-delta tabular">
              {portfolio.totalUnrealizedPL >= 0 ? (
                <TrendingUp size={14} color="var(--positive)" aria-hidden="true" />
              ) : (
                <TrendingDown size={14} color="var(--negative)" aria-hidden="true" />
              )}
              {formatSignedPercent(portfolio.totalUnrealizedPLPct)}
              {portfolioXirr !== null ? ` · ${portfolioXirr.toFixed(1)}% XIRR` : ''}
            </span>
          </div>
        </section>
      )}

      <div className="grid-2-1">
        {isVisible('forecast') && (
          <section className="panel" aria-label="Net worth and 30-day forecast">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Net worth &amp; 30-day cash forecast</h3>
                <p className="panel-subtitle">
                  30-day projected liquid cash: {fmt(forecast30.endingCash, { decimals: 0 })}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('/app/calendar')}
              >
                Open forecast
              </button>
            </div>
            <div className="panel-body">
              {netWorthHistory.length === 0 ? (
                <div style={{ padding: '32px 12px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                  Add accounts and transactions to plot your net worth history.
                </div>
              ) : (
                <InteractiveLineChart
                  title="Net worth trajectory"
                  points={netWorthHistory}
                  currency={currency}
                  primaryLabel="Net worth"
                  secondaryLabel="Investments"
                />
              )}
            </div>
          </section>
        )}

        {isVisible('budgets') && (
          <section className="panel" aria-label="Budget health">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Budget health</h3>
                <p className="panel-subtitle">Monthly limits</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('/app/budgets')}
              >
                Manage
              </button>
            </div>
            <div className="hairline-list">
              {budgetRows.length === 0 ? (
                <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                  No budget categories yet. Set limits in Budgets.
                </div>
              ) : (
                budgetRows.map((row) => (
                  <div
                    key={row.category.id}
                    className="hairline-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                      <span style={{ fontWeight: 500 }}>{row.category.name}</span>
                      <span className="tabular" style={{ color: 'var(--text-2)' }}>
                        {fmt(row.spent, { decimals: 0 })} / {fmt(row.category.monthlyLimit, { decimals: 0 })}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, row.percentUsed)}%`,
                          background: row.isOver
                            ? 'var(--negative)'
                            : row.isWarning
                            ? 'var(--warning)'
                            : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>

      <div className="grid-1-1">
        {isVisible('commitments') && (
          <section className="panel" aria-label="Upcoming bills and commitments">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Upcoming bills</h3>
                <p className="panel-subtitle">Scheduled obligations</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('/app/calendar')}
              >
                Calendar
              </button>
            </div>
            <div className="hairline-list">
              {billRows.length === 0 ? (
                <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                  No recurring bills scheduled.
                </div>
              ) : (
                billRows.map(({ bill, isPaidThisMonth, daysLeft, urgency }) => (
                  <div key={bill.id} className="hairline-row">
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{bill.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        Due {formatDateShort(bill.dueDate)} · {isPaidThisMonth ? 'Paid' : daysLeft < 0 ? `Overdue ${Math.abs(daysLeft)}d` : `In ${daysLeft}d`}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tabular" style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {fmt(bill.amount)}
                      </span>
                      {!isPaidThisMonth ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onMarkBillPaid(bill)}
                        >
                          Pay
                        </button>
                      ) : (
                        <span className={`status-pill ${urgency === 'paid' ? 'status-positive' : 'status-neutral'}`}>
                          <CheckCircle2 size={11} /> Paid
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        <section className="panel" aria-label="Recent transactions">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recent transactions</h3>
              <p className="panel-subtitle">Latest account activity</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/app/transactions')}
            >
              View all
            </button>
          </div>
          <div className="hairline-list">
            {recentTx.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No transactions yet. Add an entry or import a statement CSV.
              </div>
            ) : (
              recentTx.map((tx) => (
                <div
                  key={tx.id}
                  className="hairline-row interactive"
                  onClick={() => onEditTransaction(tx)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    {tx.type === 'income' ? (
                      <ArrowDownLeft size={15} color="var(--positive)" />
                    ) : tx.type === 'transfer' ? (
                      <ArrowLeftRight size={15} color="var(--text-2)" />
                    ) : (
                      <ArrowUpRight size={15} color="var(--text-2)" />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{tx.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {tx.category} · {tx.account} · {formatDateShort(tx.date)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 13.5,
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
                    {fmt(tx.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {isVisible('goals') && goals.length > 0 && (
        <section className="panel" aria-label="Goal progress summary">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Goals progress</h3>
              <p className="panel-subtitle">Linked savings targets</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('/app/goals')}
            >
              Simulator &amp; goals
            </button>
          </div>
          <div className="panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            {goals.map((g) => {
              const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
              return (
                <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ fontWeight: 500 }}>{g.title}</span>
                    <span className="mono">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%`, background: g.accentHex }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
