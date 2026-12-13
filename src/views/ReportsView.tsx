import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AllocationDonut } from '../components/charts/AllocationDonut';
import { GroupedBarChart } from '../components/charts/GroupedBarChart';
import type { BudgetCategory, CurrencyCode, Transaction } from '../types/finance';
import {
  computeMonthlySeries,
  computeMonthlyTotals,
  type PortfolioSummary,
} from '../utils/calculations';
import {
  formatMoney,
  formatMonthLabel,
  formatSignedPercent,
  getMonthKey,
  maskSensitiveAmount,
} from '../utils/formatters';
import { sanitizeCsvCell } from '../utils/security';

interface ReportsViewProps {
  transactions: Transaction[];
  budgets: BudgetCategory[];
  portfolio: PortfolioSummary;
  portfolioXirr: number | null;
  cashBalance: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
  recentMonthKeys: string[];
}

const REPORT_COLORS = ['#0071e3', '#16a34a', '#d97706', '#5e5ce6', '#0284c7', '#dc2626', '#6e6e73'];

export const ReportsView: React.FC<ReportsViewProps> = ({
  transactions,
  budgets,
  portfolio,
  portfolioXirr,
  cashBalance,
  currency,
  privacyMode,
  currentMonthKey,
  recentMonthKeys,
}) => {
  const showMoney = (amount: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(amount, currency, opts), privacyMode);
  const [reportMonth, setReportMonth] = useState(currentMonthKey);

  const sixMonthSeries = useMemo(
    () => computeMonthlySeries(transactions, recentMonthKeys),
    [transactions, recentMonthKeys]
  );

  const monthTotals = useMemo(
    () => computeMonthlyTotals(transactions, reportMonth),
    [transactions, reportMonth]
  );

  const avgSavingsRate = useMemo(() => {
    const valid = sixMonthSeries.filter((s) => s.income > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, s) => acc + (s.net / s.income) * 100, 0);
    return sum / valid.length;
  }, [sixMonthSeries]);

  const spendingSlices = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || getMonthKey(tx.date) !== reportMonth) continue;
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, total], idx) => {
        const budgetMatch = budgets.find((b) => b.name === cat);
        return {
          id: cat,
          label: cat,
          value: total,
          color: budgetMatch?.accentHex ?? REPORT_COLORS[idx % REPORT_COLORS.length],
        };
      });
  }, [transactions, budgets, reportMonth]);

  const handleDownloadStatement = () => {
    const lines = [
      sanitizeCsvCell(`Meridian Financial Statement — ${formatMonthLabel(reportMonth)}`),
      sanitizeCsvCell(`Generated: ${new Date().toISOString()}`),
      '',
      'SUMMARY',
      `Monthly Income (INR),${sanitizeCsvCell(monthTotals.income.toFixed(2))}`,
      `Monthly Expenses (INR),${sanitizeCsvCell(monthTotals.expenses.toFixed(2))}`,
      `Net Cashflow (INR),${sanitizeCsvCell(monthTotals.netCashflow.toFixed(2))}`,
      `Savings Rate,${sanitizeCsvCell(`${monthTotals.savingsRate.toFixed(1)}%`)}`,
      `Liquid Cash Balance (INR),${sanitizeCsvCell(cashBalance.toFixed(2))}`,
      `Portfolio Market Value (INR),${sanitizeCsvCell(portfolio.totalMarketValue.toFixed(2))}`,
      `Portfolio XIRR,${sanitizeCsvCell(portfolioXirr !== null ? `${portfolioXirr.toFixed(2)}%` : 'N/A')}`,
      '',
      'SPENDING BY CATEGORY',
      ...spendingSlices.map((s) => `${sanitizeCsvCell(s.label)},${sanitizeCsvCell(s.value.toFixed(2))}`),
      '',
      'PORTFOLIO HOLDINGS',
      'Symbol,Asset Class,Units,Avg Cost,Market Value,Unrealized P&L',
      ...portfolio.holdings.map(
        (h) =>
          `${sanitizeCsvCell(h.holding.symbol)},${sanitizeCsvCell(h.holding.assetClass)},${sanitizeCsvCell(
            h.holding.shares
          )},${sanitizeCsvCell(h.holding.avgCost.toFixed(2))},${sanitizeCsvCell(
            h.marketValue.toFixed(2)
          )},${sanitizeCsvCell(h.unrealizedPL.toFixed(2))}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-statement-${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Financial reports
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
            Cashflow trends, category share, and XIRR return attribution
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 'auto' }}
            value={reportMonth}
            onChange={(e) => setReportMonth(e.target.value)}
            aria-label="Select report month"
          >
            {recentMonthKeys.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadStatement}>
            <Download size={14} aria-hidden="true" />
            Download statement
          </button>
        </div>
      </div>

      {/* Report KPI Strip */}
      <section className="stat-grid" aria-label="Report summary metrics">
        <div className="stat-card">
          <span className="stat-label">{formatMonthLabel(reportMonth)} savings rate</span>
          <span className="stat-figure tabular">{monthTotals.savingsRate.toFixed(1)}%</span>
          <span className="stat-delta tabular">
            6-month avg {avgSavingsRate.toFixed(1)}%
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">{formatMonthLabel(reportMonth)} net surplus</span>
          <span className="stat-figure tabular">
            {showMoney(monthTotals.netCashflow, { signed: true })}
          </span>
          <span className="stat-delta tabular">
            {showMoney(monthTotals.income, { decimals: 0 })} in ·{' '}
            {showMoney(monthTotals.expenses, { decimals: 0 })} out
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Investment return &amp; XIRR</span>
          <span className="stat-figure tabular">
            {formatSignedPercent(portfolio.totalUnrealizedPLPct)}
          </span>
          <span className="stat-delta tabular">
            {portfolioXirr !== null ? `${portfolioXirr.toFixed(2)}% annualized XIRR` : 'Add trades for XIRR'}
          </span>
        </div>
      </section>

      <div className="grid-2-1">
        <section className="panel" aria-label="Six month income vs expenses">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">6-month income vs. expenses</h3>
              <p className="panel-subtitle">Hover or tap any month to inspect net cashflow</p>
            </div>
          </div>
          <div className="panel-body">
            <GroupedBarChart data={sixMonthSeries} currency={currency} height={260} privacyMode={privacyMode} />
          </div>
        </section>

        <section className="panel" aria-label="Expense breakdown by category">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Spending breakdown</h3>
              <p className="panel-subtitle">{formatMonthLabel(reportMonth)}</p>
            </div>
          </div>
          <div className="panel-body">
            <AllocationDonut
              slices={spendingSlices}
              currency={currency}
              centerLabel="Total spend"
              privacyMode={privacyMode}
            />
          </div>
        </section>
      </div>

      {/* Portfolio Performance Attribution */}
      <section className="panel" aria-label="Portfolio performance vs cost basis">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Position return attribution</h3>
            <p className="panel-subtitle">Market value compared against average cost basis</p>
          </div>
        </div>
        <div className="hairline-list">
          {portfolio.holdings.length === 0 ? (
            <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
              No holdings yet. Add positions in Wealth &amp; SIPs to see return attribution.
            </div>
          ) : (
            portfolio.holdings.map((item) => {
            const maxVal = Math.max(...portfolio.holdings.map((h) => h.marketValue), 1);
            const widthPct = (item.marketValue / maxVal) * 100;
            return (
              <div
                key={item.holding.id}
                className="hairline-row"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="ticker-badge">{item.holding.symbol}</span>
                    <span style={{ fontWeight: 500, fontSize: 14 }}>{item.holding.name}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
                    <span className="tabular" style={{ fontSize: 13, color: 'var(--text-2)' }}>
                      Cost {showMoney(item.costBasis, { decimals: 0 })}
                    </span>
                    <span className="tabular" style={{ fontSize: 14, fontWeight: 600 }}>
                      {showMoney(item.marketValue, { decimals: 0 })}
                    </span>
                    <span
                      className={`status-pill tabular ${
                        item.unrealizedPL >= 0 ? 'status-positive' : 'status-negative'
                      }`}
                    >
                      {formatSignedPercent(item.unrealizedPLPct)}
                    </span>
                  </div>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${widthPct}%`,
                      background: item.unrealizedPL >= 0 ? 'var(--accent)' : 'var(--negative)',
                    }}
                  />
                </div>
              </div>
            );
          }))}
        </div>
      </section>
    </div>
  );
};
