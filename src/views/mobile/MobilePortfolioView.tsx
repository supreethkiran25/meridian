import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { CurrencyCode, StockQuote } from '../../types/finance';
import type { PortfolioSummary } from '../../utils/calculations';
import { formatMoney, formatSignedPercent, maskSensitiveAmount } from '../../utils/formatters';

interface MobilePortfolioViewProps {
  portfolio: PortfolioSummary;
  portfolioXirr: number | null;
  quotes: Record<string, StockQuote>;
  currency: CurrencyCode;
  privacyMode: boolean;
  isRefreshing: boolean;
  onRefreshQuotes: () => void;
  onOpenTrade: (symbol?: string) => void;
}

export const MobilePortfolioView: React.FC<MobilePortfolioViewProps> = ({
  portfolio,
  portfolioXirr,
  quotes,
  currency,
  privacyMode,
  isRefreshing,
  onRefreshQuotes,
  onOpenTrade,
}) => {
  const fmt = (val: number) => maskSensitiveAmount(formatMoney(val, currency, { decimals: 0 }), privacyMode);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel" style={{ padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Portfolio value</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onRefreshQuotes} disabled={isRefreshing}>
            <RefreshCw size={14} /> {isRefreshing ? 'Syncing' : 'Refresh'}
          </button>
        </div>
        <div className="tabular" style={{ fontSize: 28, fontWeight: 700, marginTop: 2 }}>
          {fmt(portfolio.totalMarketValue)}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 4 }}>
          Return: <strong>{formatSignedPercent(portfolio.totalUnrealizedPLPct)}</strong>
          {portfolioXirr !== null ? ` · XIRR ${portfolioXirr.toFixed(1)}%` : ''}
        </div>
      </div>

      <section className="panel">
        <div className="panel-header" style={{ padding: '12px 14px' }}>
          <h3 className="panel-title" style={{ fontSize: 14 }}>Holdings ({portfolio.holdings.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenTrade()}>
            + Trade
          </button>
        </div>
        <div className="hairline-list">
          {portfolio.holdings.length === 0 ? (
            <div className="panel-body" style={{ fontSize: 13, color: 'var(--text-3)' }}>
              No holdings yet. Tap + Trade to log an investment.
            </div>
          ) : (
            portfolio.holdings.map((h) => {
              const q = quotes[h.holding.symbol];
              return (
                <button
                  key={h.holding.id}
                  type="button"
                  className="hairline-row interactive"
                  style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0, padding: '11px 14px' }}
                  onClick={() => onOpenTrade(h.holding.symbol)}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{h.holding.symbol}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {h.holding.shares} units · {q?.latencyState ?? 'unavailable'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>{fmt(h.marketValue)}</div>
                    <div style={{ fontSize: 12, color: h.unrealizedPL >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                      {formatSignedPercent(h.unrealizedPLPct)}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
