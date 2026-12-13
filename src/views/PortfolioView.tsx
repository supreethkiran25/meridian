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
  formatDateShort,
  formatMoney,
  formatShares,
  formatSignedPercent,
  maskSensitiveAmount,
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
  privacyMode: boolean;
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
  '#0f52ba',
  '#15803d',
  '#4f46e5',
  '#b45309',
  '#0284c7',
  '#5b6374',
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
  privacyMode,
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

  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  useEffect(() => {
    if (!selectedSymbol && (portfolio.holdings[0]?.holding.symbol || watchlist[0])) {
      setSelectedSymbol(portfolio.holdings[0]?.holding.symbol ?? watchlist[0] ?? '');
    }
  }, [selectedSymbol, portfolio.holdings, watchlist]);

  const selectedQuote = selectedSymbol ? quotes[selectedSymbol] : undefined;
  const selectedHolding = portfolio.holdings.find((h) => h.holding.symbol === selectedSymbol);
  const benchmarkQuote = quotes['NIFTYBEES.NS'];

  useEffect(() => {
    if (!selectedSymbol) {
      setHistoryState({ symbol: '', range: chartRange, points: [] });
      return;
    }
    let active = true;
    setLoadingChart(true);
    fetchStockHistory(selectedSymbol, chartRange, {
      accountMode,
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
  }, [selectedSymbol, chartRange, accountMode, marketProvider, selectedHolding?.holding.schemeCode]);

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

  const latencyBadge = selectedQuote
    ? selectedQuote.source === 'demo_sample'
      ? 'Demo Sandbox · Sample'
      : selectedQuote.latencyState === 'live'
      ? `Live · ${selectedQuote.source.toUpperCase()}`
      : selectedQuote.latencyState === 'delayed'
      ? `Delayed · ${selectedQuote.source.toUpperCase()}`
      : selectedQuote.latencyState === 'eod'
      ? `EOD · ${selectedQuote.source.toUpperCase()}`
      : selectedQuote.latencyState === 'stale'
      ? `Stale · ${selectedQuote.source.toUpperCase()}`
      : 'Unavailable'
    : 'Unavailable';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
            fontSize: 13,
          }}
          role="status"
        >
          <AlertTriangle size={16} color="var(--warning)" aria-hidden="true" />
          <span>
            {portfolio.unavailableCount} holding(s) have no licensed market feed response right now and are valued at cost basis. Configure server keys (`TWELVE_DATA_API_KEY` or `ALPHA_VANTAGE_API_KEY`) for live equity quotes.
          </span>
        </div>
      )}

      {/* 4-Card Summary + Performance Attribution */}
      <section className="stat-grid-4" aria-label="Portfolio valuation summary">
        <div className="stat-card">
          <span className="stat-label">Market value</span>
          <span className="stat-figure tabular">{fmt(portfolio.totalMarketValue)}</span>
          <span className="stat-delta tabular">
            Cost {fmt(portfolio.totalCostBasis, { decimals: 0 })}
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Unrealized P&amp;L</span>
          <span className="stat-figure tabular">
            {fmt(portfolio.totalUnrealizedPL, { signed: true })}
          </span>
          <span className="stat-delta tabular">
            {portfolio.totalUnrealizedPL >= 0 ? (
              <TrendingUp size={13} color="var(--positive)" />
            ) : (
              <TrendingDown size={13} color="var(--negative)" />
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
            {benchmarkQuote && benchmarkQuote.source !== 'unavailable'
              ? `Nifty BeES benchmark ${formatSignedPercent(benchmarkQuote.changePercent)} today`
              : `${trades.length} cashflows tracked`}
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Dividends &amp; fees</span>
          <span className="stat-figure tabular">
            {fmt(
              trades
                .filter((t) => t.side === 'dividend')
                .reduce((sum, t) => sum + t.shares * t.price, 0),
              { decimals: 0 }
            )}
          </span>
          <span className="stat-delta tabular">
            Brokerage &amp; statutory fees{' '}
            {fmt(
              trades.reduce((sum, t) => sum + (t.fee ?? 0), 0),
              { decimals: 0 }
            )}
          </span>
        </div>
      </section>

      <div className="grid-2-1">
        <section className="panel" aria-label="Selected asset quote and chart">
          <div className="panel-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {selectedSymbol && <span className="ticker-badge">{selectedSymbol}</span>}
                <h2 className="panel-title">
                  {selectedQuote?.name ?? (selectedSymbol || 'Market quotes')}
                </h2>
                <span className="status-pill status-neutral">{latencyBadge}</span>
              </div>
              {selectedQuote && selectedQuote.disclaimer && (
                <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3 }}>
                  {selectedQuote.disclaimer}
                </div>
              )}
              {selectedQuote && selectedQuote.price > 0 && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
                  <span className="tabular" style={{ fontSize: 24, fontWeight: 700 }}>
                    {fmt(selectedQuote.price)}
                  </span>
                  <span
                    className={`status-pill tabular ${
                      selectedQuote.change >= 0 ? 'status-positive' : 'status-negative'
                    }`}
                  >
                    {fmt(selectedQuote.change, { signed: true })} (
                    {formatSignedPercent(selectedQuote.changePercent)})
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <div className="segmented">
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
                aria-label="Refresh quotes"
              >
                <RefreshCw
                  size={15}
                  style={{
                    transform: isRefreshing ? 'rotate(180deg)' : 'none',
                    transition: 'transform 300ms ease',
                  }}
                />
              </button>
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {!selectedSymbol ? (
              <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                Add an equity, ETF, or Mutual Fund to your watchlist or log a trade to inspect quotes.
              </div>
            ) : (
              <>
                {loadingChart && chartPoints.length === 0 ? (
                  <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                    Loading historical series…
                  </div>
                ) : chartPoints.length === 0 ? (
                  <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                    Historical chart data unavailable for {selectedSymbol} under current server configuration.
                  </div>
                ) : (
                  <InteractiveLineChart
                    title={`${selectedSymbol} chart`}
                    points={chartPoints}
                    currency={currency}
                    primaryLabel={selectedSymbol}
                    height={225}
                  />
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenTrade(selectedSymbol, 'buy')}
                  >
                    <Plus size={14} /> Log buy
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenTrade(selectedSymbol, 'sell')}
                  >
                    Log sell
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenAddAlert(selectedSymbol)}
                  >
                    <Bell size={14} /> Set price alert
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="panel" aria-label="Asset class mix">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Asset class mix</h3>
              <p className="panel-subtitle">Portfolio allocation</p>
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

      {/* Holdings Table */}
      <section className="panel" aria-label="Portfolio holdings">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Holdings ({filteredHoldings.length})</h3>
            <p className="panel-subtitle">Equities, ETFs, Mutual Funds, Gold &amp; Fixed Income</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenCorporateAction}>
              <GitBranch size={14} /> Corporate action
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenTrade(selectedSymbol, 'buy')}>
              <Plus size={14} /> Log trade
            </button>
          </div>
        </div>

        <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--hairline)', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
            <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
              No holdings in this category yet.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Class</th>
                  <th className="num">Price / NAV</th>
                  <th className="num">Feed state</th>
                  <th className="num hide-sm">Units</th>
                  <th className="num hide-sm">Avg cost</th>
                  <th className="num">Market value</th>
                  <th className="num">Total P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {filteredHoldings.map((item) => {
                  const { holding, quote, marketValue, unrealizedPL, unrealizedPLPct, weightPct } = item;
                  const unavailable = quote.source === 'unavailable';
                  return (
                    <tr
                      key={holding.id}
                      onClick={() => setSelectedSymbol(holding.symbol)}
                      style={{
                        cursor: 'pointer',
                        background: holding.symbol === selectedSymbol ? 'var(--accent-tint)' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="ticker-badge">{holding.symbol}</span>
                          <div>
                            <div style={{ fontWeight: 500 }}>{holding.name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                              {weightPct.toFixed(1)}% weight
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="status-pill status-neutral">{holding.assetClass}</span>
                      </td>
                      <td className="num tabular" style={{ fontWeight: 500 }}>
                        {unavailable ? 'Unavailable' : fmt(quote.price)}
                      </td>
                      <td className="num">
                        <span className={`status-pill ${unavailable ? 'status-warning' : 'status-neutral'}`}>
                          {quote.latencyState}
                        </span>
                      </td>
                      <td className="num tabular hide-sm">{formatShares(holding.shares)}</td>
                      <td className="num tabular hide-sm">{fmt(holding.avgCost)}</td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {fmt(marketValue)}
                      </td>
                      <td
                        className="num tabular"
                        style={{
                          fontWeight: 500,
                          color: unrealizedPL >= 0 ? 'var(--positive)' : 'var(--negative)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <div style={{ whiteSpace: 'nowrap' }}>{fmt(unrealizedPL, { signed: true })}</div>
                        <div style={{ fontSize: 11.5 }}>{formatSignedPercent(unrealizedPLPct)}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* SIPs, Corporate Actions, Watchlist, Price Alerts */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Mutual fund SIP plans">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Mutual fund SIP plans</h3>
              <p className="panel-subtitle">Scheduled SIP installments</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddSip}>
              <Plus size={14} /> New SIP
            </button>
          </div>
          <div className="hairline-list">
            {sips.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No SIP plans scheduled yet.
              </div>
            ) : (
              sips.map((sip) => {
                const done = sip.lastExecutedMonth === currentMonthKey;
                return (
                  <div key={sip.id} className="hairline-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                        <Repeat size={14} color="var(--accent)" />
                        {sip.fundName}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {fmt(sip.monthlyAmount, { decimals: 0 })}/mo · Day {sip.dayOfMonth}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={done}
                        onClick={() => onExecuteSip(sip)}
                      >
                        <Play size={12} /> {done ? 'Logged' : 'Record SIP'}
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

        <section className="panel" aria-label="Watchlist">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Watchlist</h3>
              <p className="panel-subtitle">Track quotes for NSE &amp; AMFI funds</p>
            </div>
          </div>
          <form
            onSubmit={handleAddSymbol}
            style={{ padding: '10px 20px', borderBottom: '1px solid var(--hairline)', display: 'flex', gap: 8 }}
          >
            <input
              className="input mono"
              style={{ flex: 1 }}
              placeholder="Ticker or scheme (e.g. PPFCF.MF, RELIANCE.NS)"
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Track
            </button>
          </form>
          <div className="hairline-list">
            {watchlist.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No watched symbols yet.
              </div>
            ) : (
              watchlist.map((sym) => {
                const q = quotes[sym];
                return (
                  <div
                    key={sym}
                    className="hairline-row interactive"
                    onClick={() => setSelectedSymbol(sym)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="ticker-badge">{sym}</span>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 500 }}>{q?.name ?? sym}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                          {q ? `${q.latencyState} · ${q.source}` : 'Fetching'}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {q && q.price > 0 && (
                        <span className="tabular" style={{ fontWeight: 600 }}>
                          {fmt(q.price)}
                        </span>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveWatchlistSymbol(sym);
                        }}
                        aria-label={`Remove ${sym}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <div className="grid-1-1">
        <section className="panel" aria-label="Corporate actions">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Corporate actions</h3>
              <p className="panel-subtitle">Splits, bonus shares &amp; dividends</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenCorporateAction}>
              <Plus size={14} /> Apply
            </button>
          </div>
          <div className="hairline-list">
            {corporateActions.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No corporate actions logged.
              </div>
            ) : (
              corporateActions.map((ca) => (
                <div key={ca.id} className="hairline-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="ticker-badge">{ca.symbol}</span>
                    <span>
                      {ca.actionType === 'dividend'
                        ? `dividend (₹${ca.cashPerShare}/sh)`
                        : `${ca.actionType} (${ca.ratioNum}:${ca.ratioDen})`}{' '}
                      · {formatDateShort(ca.date)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel" aria-label="Price alerts">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Price alerts</h3>
              <p className="panel-subtitle">Background threshold triggers</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenAddAlert(selectedSymbol)}>
              <Plus size={14} /> Add alert
            </button>
          </div>
          <div className="hairline-list">
            {priceAlerts.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No price alerts configured.
              </div>
            ) : (
              priceAlerts.map((al) => (
                <div key={al.id} className="hairline-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="ticker-badge">{al.symbol}</span>
                    <span style={{ fontSize: 13 }}>
                      {al.condition === 'move_pct'
                        ? `Move ≥ ${al.threshold}%`
                        : `${al.condition} ${fmt(al.threshold)}`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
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
                      onClick={() => onDeleteAlert(al.id)}
                      aria-label={`Delete alert ${al.symbol}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
