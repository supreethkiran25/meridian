import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  GitBranch,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AllocationDonut } from '../components/charts/AllocationDonut';
import { InteractiveLineChart, type LineSeriesPoint } from '../components/charts/InteractiveLineChart';
import {
  fetchStockHistory,
  normalizeIndianSymbol,
  type ChartRange,
} from '../services/marketApi';
import type {
  AccountMode,
  AssetClass,
  CorporateAction,
  CurrencyCode,
  MarketProviderMode,
  PriceAlert,
  PricePoint,
  SipPlan,
  StockQuote,
  TradeRecord,
} from '../types/finance';
import type { PortfolioSummary } from '../utils/calculations';
import {
  formatCompactNumber,
  formatDateShort,
  formatMoney,
  formatShares,
  formatSignedPercent,
} from '../utils/formatters';

interface PortfolioViewProps {
  portfolio: PortfolioSummary;
  portfolioXirr: number | null;
  quotes: Record<string, StockQuote>;
  watchlist: string[];
  trades: TradeRecord[];
  sips: SipPlan[];
  corporateActions: CorporateAction[];
  priceAlerts: PriceAlert[];
  currency: CurrencyCode;
  marketProvider: MarketProviderMode;
  accountMode: AccountMode;
  currentMonthKey: string;
  isRefreshing: boolean;
  onRefreshQuotes: () => void;
  onOpenTrade: (symbol?: string, side?: 'buy' | 'sell') => void;
  onOpenAddAlert: (symbol?: string) => void;
  onToggleAlert: (alertId: string) => void;
  onDeleteAlert: (alertId: string) => void;
  onAddWatchlistSymbol: (symbol: string) => void;
  onRemoveWatchlistSymbol: (symbol: string) => void;
  onOpenAddSip: () => void;
  onExecuteSip: (sip: SipPlan) => void;
  onToggleSip: (sipId: string) => void;
  onOpenCorporateAction: () => void;
}

const ALLOCATION_COLORS = [
  '#0071e3',
  '#16a34a',
  '#5e5ce6',
  '#d97706',
  '#0284c7',
  '#6e6e73',
  '#0d9488',
];

const ASSET_FILTER_TABS: Array<'All' | AssetClass> = [
  'All',
  'Equity',
  'ETF',
  'Mutual Fund',
  'Gold',
  'Fixed Income',
  'Crypto',
];

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  portfolio,
  portfolioXirr,
  quotes,
  watchlist,
  trades,
  sips,
  corporateActions,
  priceAlerts,
  currency,
  marketProvider,
  accountMode,
  currentMonthKey,
  isRefreshing,
  onRefreshQuotes,
  onOpenTrade,
  onOpenAddAlert,
  onToggleAlert,
  onDeleteAlert,
  onAddWatchlistSymbol,
  onRemoveWatchlistSymbol,
  onOpenAddSip,
  onExecuteSip,
  onToggleSip,
  onOpenCorporateAction,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>(
    portfolio.holdings[0]?.holding.symbol ?? watchlist[0] ?? ''
  );
  const [assetFilter, setAssetFilter] = useState<'All' | AssetClass>('All');
  const [chartRange, setChartRange] = useState<ChartRange>('1M');
  const [historyState, setHistoryState] = useState<{
    symbol: string;
    range: ChartRange;
    points: PricePoint[];
  }>({ symbol: '', range: '1M', points: [] });
  const [loadingChart, setLoadingChart] = useState(false);
  const [tickerInput, setTickerInput] = useState('');

  const selectedQuote = quotes[selectedSymbol];
  const selectedHolding = portfolio.holdings.find((h) => h.holding.symbol === selectedSymbol);

  useEffect(() => {
    if (!selectedSymbol && (portfolio.holdings[0]?.holding.symbol || watchlist[0])) {
      setSelectedSymbol(portfolio.holdings[0]?.holding.symbol ?? watchlist[0] ?? '');
    }
  }, [selectedSymbol, portfolio.holdings, watchlist]);

  useEffect(() => {
    if (!selectedSymbol) {
      setHistoryState({ symbol: '', range: chartRange, points: [] });
      return;
    }
    let active = true;
    setLoadingChart(true);
    fetchStockHistory(selectedSymbol, chartRange, {
      provider: marketProvider,
      schemeCode: selectedHolding?.holding.schemeCode,
    })
      .then((res) => {
        if (!active) return;
        setHistoryState({
          symbol: selectedSymbol,
          range: chartRange,
          points: res.history,
        });
      })
      .finally(() => {
        if (active) setLoadingChart(false);
      });
    return () => {
      active = false;
    };
  }, [
    selectedSymbol,
    chartRange,
    marketProvider,
    selectedQuote?.price,
    selectedHolding?.holding.schemeCode,
  ]);

  const chartPoints: LineSeriesPoint[] = useMemo(() => {
    if (
      historyState.symbol === selectedSymbol &&
      historyState.range === chartRange &&
      historyState.points.length > 0
    ) {
      return historyState.points.map((pt) => ({ label: pt.label, value: pt.price }));
    }
    return [];
  }, [historyState, selectedSymbol, chartRange]);

  const filteredHoldings = useMemo(
    () =>
      assetFilter === 'All'
        ? portfolio.holdings
        : portfolio.holdings.filter((h) => h.holding.assetClass === assetFilter),
    [portfolio.holdings, assetFilter]
  );

  const allocationByClassSlices = useMemo(() => {
    const byClass = new Map<string, number>();
    for (const item of portfolio.holdings) {
      byClass.set(
        item.holding.assetClass,
        (byClass.get(item.holding.assetClass) ?? 0) + item.marketValue
      );
    }
    return Array.from(byClass.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cls, val], idx) => ({
        id: cls,
        label: cls,
        value: val,
        color: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length],
      }));
  }, [portfolio.holdings]);

  const handleAddSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = normalizeIndianSymbol(tickerInput);
    if (!sym) return;
    onAddWatchlistSymbol(sym);
    setSelectedSymbol(sym);
    setTickerInput('');
  };

  const activeSource = selectedQuote?.source ?? 'unavailable';
  const sourceLabel =
    activeSource === 'yahoo'
      ? 'Live · Yahoo Finance'
      : activeSource === 'mfapi'
      ? 'Live · AMFI NAV'
      : activeSource === 'alphavantage'
      ? 'Live · Alpha Vantage'
      : 'Live quote unavailable';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {accountMode === 'real' && portfolio.unavailableCount > 0 && (
        <div
          className="panel"
          style={{
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            borderColor: 'var(--warning)',
            background: 'var(--warning-bg)',
            fontSize: 13.5,
          }}
          role="status"
        >
          <AlertTriangle size={16} color="var(--warning)" aria-hidden="true" />
          <span>
            Real-account integrity active: simulated quotes are disabled. {portfolio.unavailableCount}{' '}
            holding(s) currently have no live feed and are valued at cost basis.
          </span>
        </div>
      )}

      {/* Portfolio Valuation + XIRR Summary */}
      <section className="stat-grid-4" aria-label="Portfolio valuation summary">
        <div className="stat-card">
          <span className="stat-label">Portfolio market value</span>
          <span className="stat-figure tabular">
            {formatMoney(portfolio.totalMarketValue, currency)}
          </span>
          <span className="stat-delta tabular">
            Cost basis {formatMoney(portfolio.totalCostBasis, currency, { decimals: 0 })}
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Today’s market change</span>
          <span className="stat-figure tabular">
            {formatMoney(portfolio.totalDayChange, currency, { signed: true })}
          </span>
          <span className="stat-delta tabular">
            {portfolio.totalDayChange >= 0 ? (
              <TrendingUp size={14} color="var(--positive)" aria-hidden="true" />
            ) : (
              <TrendingDown size={14} color="var(--negative)" aria-hidden="true" />
            )}
            {formatSignedPercent(portfolio.totalDayChangePct)} intraday
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Total unrealized return</span>
          <span className="stat-figure tabular">
            {formatMoney(portfolio.totalUnrealizedPL, currency, { signed: true })}
          </span>
          <span className="stat-delta tabular">
            {portfolio.totalUnrealizedPL >= 0 ? (
              <TrendingUp size={14} color="var(--positive)" aria-hidden="true" />
            ) : (
              <TrendingDown size={14} color="var(--negative)" aria-hidden="true" />
            )}
            {formatSignedPercent(portfolio.totalUnrealizedPLPct)} absolute
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Annualized XIRR</span>
          <span className="stat-figure tabular">
            {portfolioXirr !== null ? formatSignedPercent(portfolioXirr) : '—'}
          </span>
          <span className="stat-delta tabular">
            Newton-Raphson over {trades.length} cashflows
          </span>
        </div>
      </section>

      {/* Main Stock/Fund Chart & Asset Class Allocation */}
      <div className="grid-2-1">
        <section className="panel" aria-label="Selected asset quote and chart">
          <div className="panel-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="ticker-badge">{selectedSymbol}</span>
                <h2 className="panel-title">{selectedQuote?.name ?? selectedSymbol}</h2>
                <span className="status-pill status-neutral" style={{ fontSize: 11.5 }}>
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 999,
                      background:
                        activeSource === 'unavailable' ? 'var(--warning)' : 'var(--live)',
                      display: 'inline-block',
                    }}
                  />
                  {sourceLabel}
                </span>
              </div>
              {selectedQuote && activeSource !== 'unavailable' && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                  <span className="tabular" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {formatMoney(selectedQuote.price, currency)}
                  </span>
                  <span
                    className={`status-pill tabular ${
                      selectedQuote.change >= 0 ? 'status-positive' : 'status-negative'
                    }`}
                  >
                    {selectedQuote.change >= 0 ? (
                      <TrendingUp size={12} aria-hidden="true" />
                    ) : (
                      <TrendingDown size={12} aria-hidden="true" />
                    )}
                    {formatMoney(selectedQuote.change, currency, { signed: true })} (
                    {formatSignedPercent(selectedQuote.changePercent)})
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="segmented" role="group" aria-label="Stock chart range">
                {(['1D', '1W', '1M', '3M', '1Y'] as ChartRange[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`segmented-btn ${chartRange === r ? 'active' : ''}`}
                    onClick={() => setChartRange(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-surface"
                onClick={onRefreshQuotes}
                aria-label="Refresh stock quotes"
                title="Refresh live quotes"
              >
                <RefreshCw
                  size={16}
                  style={{
                    transform: isRefreshing ? 'rotate(180deg)' : 'none',
                    transition: 'transform 350ms ease',
                  }}
                />
              </button>
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {!selectedSymbol ? (
              <div style={{ padding: '44px 16px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13.5 }}>
                Add an NSE stock, ETF, or Mutual Fund to your watchlist or log a trade to view live quotes and charts.
              </div>
            ) : (
              <>
                <div style={{ opacity: loadingChart ? 0.65 : 1, transition: 'opacity 160ms ease' }}>
                  {loadingChart && chartPoints.length === 0 ? (
                    <div style={{ padding: '56px 16px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13.5 }}>
                      Loading live market history…
                    </div>
                  ) : (
                    <InteractiveLineChart
                      title={`${selectedSymbol} price chart`}
                      points={chartPoints}
                      currency={currency}
                      primaryLabel={selectedSymbol}
                      accentHex={
                        selectedQuote && selectedQuote.change < 0 ? 'var(--negative)' : 'var(--accent)'
                      }
                      height={235}
                    />
                  )}
                </div>

            {selectedQuote && activeSource !== 'unavailable' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                  gap: 12,
                  paddingTop: 14,
                  borderTop: '1px solid var(--hairline)',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Open / Prev</div>
                  <div className="tabular" style={{ fontSize: 14, fontWeight: 500 }}>
                    {formatMoney(selectedQuote.open, currency)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Day high</div>
                  <div className="tabular" style={{ fontSize: 14, fontWeight: 500 }}>
                    {formatMoney(selectedQuote.high, currency)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Day low</div>
                  <div className="tabular" style={{ fontSize: 14, fontWeight: 500 }}>
                    {formatMoney(selectedQuote.low, currency)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Prev close</div>
                  <div className="tabular" style={{ fontSize: 14, fontWeight: 500 }}>
                    {formatMoney(selectedQuote.previousClose, currency)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Volume</div>
                  <div className="tabular" style={{ fontSize: 14, fontWeight: 500 }}>
                    {selectedQuote.volume > 0 ? formatCompactNumber(selectedQuote.volume) : 'NAV'}
                  </div>
                </div>
              </div>
            )}

            {selectedSymbol && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onOpenTrade(selectedSymbol, 'buy')}
                >
                  <Plus size={14} aria-hidden="true" />
                  Buy {selectedSymbol}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenTrade(selectedSymbol, 'sell')}
                >
                  Sell {selectedSymbol}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenAddAlert(selectedSymbol)}
                >
                  <Bell size={14} aria-hidden="true" />
                  Set price alert
                </button>
              </div>
            )}
              </>
            )}
          </div>
        </section>

        {/* Asset Class Allocation Donut */}
        <section className="panel" aria-label="Asset class allocation">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Asset class mix</h3>
              <p className="panel-subtitle">Equities, ETFs, Mutual Funds &amp; Gold</p>
            </div>
          </div>
          <div className="panel-body">
            <AllocationDonut
              slices={allocationByClassSlices}
              currency={currency}
              centerLabel="Invested"
            />
          </div>
        </section>
      </div>

      {/* Holdings Unified Table with Asset Class Filter */}
      <section className="panel" aria-label="Portfolio holdings">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Holdings ({filteredHoldings.length})</h3>
            <p className="panel-subtitle">Equities, ETFs, Mutual Funds, Gold &amp; Fixed Income</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenCorporateAction}
            >
              <GitBranch size={14} aria-hidden="true" />
              Corporate action
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenTrade(selectedSymbol, 'buy')}
            >
              <Plus size={14} aria-hidden="true" />
              Log trade
            </button>
          </div>
        </div>

        <div
          style={{
            padding: '10px 22px',
            borderBottom: '1px solid var(--hairline)',
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          {ASSET_FILTER_TABS.map((cls) => (
            <button
              key={cls}
              type="button"
              className={`segmented-btn ${assetFilter === cls ? 'active' : ''}`}
              style={{
                border: '1px solid var(--hairline)',
                background: assetFilter === cls ? 'var(--accent-tint)' : 'transparent',
                color: assetFilter === cls ? 'var(--accent)' : 'var(--text-2)',
              }}
              onClick={() => setAssetFilter(cls)}
            >
              {cls}
            </button>
          ))}
        </div>

        <div className="data-table-wrap">
          {filteredHoldings.length === 0 ? (
            <div style={{ padding: '40px 22px', textAlign: 'center', color: 'var(--text-3)' }}>
              No holdings in this asset class yet.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Class</th>
                  <th className="num">Price / NAV</th>
                  <th className="num">Day change</th>
                  <th className="num hide-sm">Units</th>
                  <th className="num hide-sm">Avg cost</th>
                  <th className="num">Market value</th>
                  <th className="num">Total P&amp;L</th>
                  <th className="num">Trade</th>
                </tr>
              </thead>
              <tbody>
                {filteredHoldings.map((item) => {
                  const { holding, quote, marketValue, unrealizedPL, unrealizedPLPct, weightPct } = item;
                  const isSelected = holding.symbol === selectedSymbol;
                  const unavailable = quote.source === 'unavailable';
                  return (
                    <tr
                      key={holding.id}
                      onClick={() => setSelectedSymbol(holding.symbol)}
                      style={{
                        cursor: 'pointer',
                        background: isSelected ? 'var(--accent-tint)' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="ticker-badge">{holding.symbol}</span>
                          <div>
                            <div style={{ fontWeight: 500 }}>{holding.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                              {holding.sector} · {weightPct.toFixed(1)}% weight
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="status-pill status-neutral">{holding.assetClass}</span>
                      </td>
                      <td className="num tabular" style={{ fontWeight: 500 }}>
                        {unavailable ? 'Unavailable' : formatMoney(quote.price, currency)}
                      </td>
                      <td className="num tabular">
                        {unavailable ? (
                          <span className="status-pill status-warning">No feed</span>
                        ) : (
                          <span
                            className={`status-pill ${
                              quote.change >= 0 ? 'status-positive' : 'status-negative'
                            }`}
                          >
                            {quote.change >= 0 ? (
                              <TrendingUp size={11} aria-hidden="true" />
                            ) : (
                              <TrendingDown size={11} aria-hidden="true" />
                            )}
                            {formatSignedPercent(quote.changePercent)}
                          </span>
                        )}
                      </td>
                      <td className="num tabular hide-sm">{formatShares(holding.shares)}</td>
                      <td className="num tabular hide-sm" style={{ color: 'var(--text-2)' }}>
                        {formatMoney(holding.avgCost, currency)}
                      </td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {formatMoney(marketValue, currency)}
                      </td>
                      <td
                        className="num tabular"
                        style={{
                          fontWeight: 500,
                          color: unrealizedPL >= 0 ? 'var(--positive)' : 'var(--negative)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <div style={{ whiteSpace: 'nowrap' }}>
                          {formatMoney(unrealizedPL, currency, { signed: true })}
                        </div>
                        <div style={{ fontSize: 11.5 }}>{formatSignedPercent(unrealizedPLPct)}</div>
                      </td>
                      <td
                        className="num"
                        onClick={(e) => e.stopPropagation()}
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenTrade(holding.symbol, 'buy')}
                        >
                          Trade
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Mutual Fund SIPs & Corporate Actions */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Mutual fund SIP plans">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Mutual fund SIP plans</h3>
              <p className="panel-subtitle">Automated monthly investments &amp; NAV tracking</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddSip}>
              <Plus size={14} aria-hidden="true" />
              New SIP
            </button>
          </div>
          <div className="hairline-list">
            {sips.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No active SIPs. Schedule a Mutual Fund SIP to track XIRR cashflows.
              </div>
            ) : (
              sips.map((sip) => {
                const executedThisMonth = sip.lastExecutedMonth === currentMonthKey;
                return (
                  <div key={sip.id} className="hairline-row">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Repeat size={15} color="var(--accent)" aria-hidden="true" />
                        <span style={{ fontWeight: 500, fontSize: 14 }}>{sip.fundName}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>
                        {formatMoney(sip.monthlyAmount, currency, { decimals: 0 })}/mo · Day{' '}
                        {sip.dayOfMonth} · {sip.active ? 'Active' : 'Paused'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={executedThisMonth}
                        onClick={() => onExecuteSip(sip)}
                      >
                        <Play size={12} aria-hidden="true" />
                        {executedThisMonth ? 'Done this mo' : 'Execute SIP'}
                      </button>
                      <button
                        type="button"
                        className={`status-pill ${sip.active ? 'status-positive' : 'status-neutral'}`}
                        onClick={() => onToggleSip(sip.id)}
                      >
                        {sip.active ? 'Active' : 'Paused'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="panel" aria-label="Corporate actions log">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Corporate actions</h3>
              <p className="panel-subtitle">Splits, bonus shares &amp; dividends</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenCorporateAction}
            >
              <Plus size={14} aria-hidden="true" />
              Apply action
            </button>
          </div>
          <div className="hairline-list">
            {corporateActions.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No corporate actions logged.
              </div>
            ) : (
              corporateActions.map((ca) => (
                <div key={ca.id} className="hairline-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="ticker-badge">{ca.symbol}</span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>
                        {ca.actionType === 'split'
                          ? `Stock split ${ca.ratioNum}:${ca.ratioDen}`
                          : ca.actionType === 'bonus'
                          ? `Bonus issue ${ca.ratioNum}:${ca.ratioDen}`
                          : `Dividend ${formatMoney(ca.cashPerShare, currency)}/share`}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {formatDateShort(ca.date)} {ca.notes ? `· ${ca.notes}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="status-pill status-neutral">{ca.actionType}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Grid: Watchlist + Price Alerts & Trade Log */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Market watchlist">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Watchlist</h3>
              <p className="panel-subtitle">Track live quotes for NSE stocks &amp; Mutual Funds</p>
            </div>
          </div>

          <form
            onSubmit={handleAddSymbol}
            style={{
              padding: '12px 22px',
              borderBottom: '1px solid var(--hairline)',
              display: 'flex',
              gap: 8,
            }}
          >
            <input
              className="input mono"
              style={{ flex: 1 }}
              placeholder="Add NSE ticker (e.g. WIPRO.NS, LT.NS, PPFCF.MF)"
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value)}
              aria-label="Add ticker to watchlist"
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Track
            </button>
          </form>

          <div className="hairline-list">
            {watchlist.map((sym) => {
              const q = quotes[sym];
              return (
                <div
                  key={sym}
                  className="hairline-row interactive"
                  onClick={() => setSelectedSymbol(sym)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="ticker-badge">{sym}</span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{q?.name ?? sym}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {q && q.source !== 'unavailable'
                          ? q.volume > 0
                            ? `Vol ${formatCompactNumber(q.volume)}`
                            : 'Live NAV'
                          : 'Quote unavailable'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {q && q.source !== 'unavailable' && (
                      <div style={{ textAlign: 'right' }}>
                        <div className="tabular" style={{ fontSize: 14, fontWeight: 600 }}>
                          {formatMoney(q.price, currency)}
                        </div>
                        <div
                          className="tabular"
                          style={{
                            fontSize: 12,
                            color: q.change >= 0 ? 'var(--positive)' : 'var(--negative)',
                          }}
                        >
                          {formatSignedPercent(q.changePercent)}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveWatchlistSymbol(sym);
                      }}
                      aria-label={`Remove ${sym} from watchlist`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="panel" aria-label="Price alerts">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Price alerts</h3>
                <p className="panel-subtitle">Automated market threshold notifications</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenAddAlert(selectedSymbol)}
              >
                <Plus size={14} aria-hidden="true" />
                Add alert
              </button>
            </div>
            <div className="hairline-list">
              {priceAlerts.length === 0 ? (
                <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                  No price alerts configured.
                </div>
              ) : (
                priceAlerts.map((al) => (
                  <div key={al.id} className="hairline-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="ticker-badge">{al.symbol}</span>
                        <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                          {al.condition === 'above'
                            ? `Above ${formatMoney(al.threshold, currency)}`
                            : al.condition === 'below'
                            ? `Below ${formatMoney(al.threshold, currency)}`
                            : `Daily move ≥ ${al.threshold.toFixed(1)}%`}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className={`status-pill ${al.active ? 'status-positive' : 'status-neutral'}`}
                        onClick={() => onToggleAlert(al.id)}
                      >
                        {al.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 34, height: 34 }}
                        onClick={() => onDeleteAlert(al.id)}
                        aria-label={`Delete alert for ${al.symbol}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="panel" aria-label="Recent trade executions">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Trade &amp; SIP cashflow log</h3>
                <p className="panel-subtitle">Basis for XIRR calculation</p>
              </div>
            </div>
            <div className="hairline-list">
              {trades.slice(0, 5).map((tr) => (
                <div key={tr.id} className="hairline-row">
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>
                      {tr.side === 'buy'
                        ? 'Bought'
                        : tr.side === 'sell'
                        ? 'Sold'
                        : tr.side === 'sip'
                        ? 'SIP'
                        : 'Dividend'}{' '}
                      {formatShares(tr.shares)} {tr.symbol}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {formatDateShort(tr.date)} @ {formatMoney(tr.price, currency)}
                    </div>
                  </div>
                  <span className="tabular" style={{ fontSize: 14, fontWeight: 600 }}>
                    {formatMoney(tr.shares * tr.price, currency)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
