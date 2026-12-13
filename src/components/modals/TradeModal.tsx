import React, { useEffect, useState } from 'react';
import { KNOWN_SYMBOLS, normalizeIndianSymbol } from '../../services/marketApi';
import type {
  AssetClass,
  CurrencyCode,
  FinancialAccount,
  Holding,
  StockQuote,
} from '../../types/finance';
import { formatMoney } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface TradeModalProps {
  open: boolean;
  onClose: () => void;
  initialSymbol?: string;
  initialSide?: 'buy' | 'sell';
  holdings: Holding[];
  accounts: FinancialAccount[];
  quotes: Record<string, StockQuote>;
  currency: CurrencyCode;
  onExecuteTrade: (trade: {
    symbol: string;
    schemeCode?: string;
    name: string;
    sector: string;
    assetClass: AssetClass;
    accountId?: string;
    side: 'buy' | 'sell';
    shares: number;
    priceINR: number;
    fee?: number;
    notes?: string;
  }) => void;
}

const ASSET_CLASSES: AssetClass[] = [
  'Equity',
  'ETF',
  'Mutual Fund',
  'Gold',
  'Fixed Income',
  'Crypto',
];

function inferAssetClass(sym: string): AssetClass {
  if (sym.endsWith('.MF')) return 'Mutual Fund';
  if (sym.includes('GOLDBEES') || sym.includes('SGB')) return 'Gold';
  if (sym.includes('LIQUIDBEES')) return 'Fixed Income';
  if (sym.includes('-USD')) return 'Crypto';
  if (sym.includes('BEES') || sym === 'VOO' || sym === 'SPY') return 'ETF';
  return 'Equity';
}

export const TradeModal: React.FC<TradeModalProps> = ({
  open,
  onClose,
  initialSymbol,
  initialSide = 'buy',
  holdings,
  accounts,
  quotes,
  currency,
  onExecuteTrade,
}) => {
  const [side, setSide] = useState<'buy' | 'sell'>(initialSide);
  const [symbol, setSymbol] = useState(initialSymbol ?? '');
  const [assetClass, setAssetClass] = useState<AssetClass>('Equity');
  const [accountId, setAccountId] = useState(
    accounts.find((a) => a.type === 'brokerage')?.id ?? accounts[0]?.id ?? ''
  );
  const [sharesStr, setSharesStr] = useState('1');
  const [priceStr, setPriceStr] = useState('');
  const [feeStr, setFeeStr] = useState('0');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const sym = normalizeIndianSymbol(initialSymbol ?? '');
    setSide(initialSide);
    setSymbol(sym);
    const existing = holdings.find((h) => h.symbol === sym);
    setAssetClass(existing?.assetClass ?? inferAssetClass(sym));
    setAccountId(
      existing?.accountId ??
        accounts.find((a) => a.type === 'brokerage')?.id ??
        accounts[0]?.id ??
        ''
    );
    setSharesStr('1');
    const live = sym ? quotes[sym]?.price : undefined;
    setPriceStr(live && live > 0 ? live.toFixed(2) : '');
    setFeeStr('0');
    setNotes('');
    setError('');
  }, [open, initialSymbol, initialSide, quotes, holdings, accounts]);

  const upperSymbol = normalizeIndianSymbol(symbol);
  const existingHolding = holdings.find((h) => h.symbol === upperSymbol);
  const liveQuote = quotes[upperSymbol];
  const knownMeta = KNOWN_SYMBOLS.find((k) => k.symbol === upperSymbol);

  const shares = parseFloat(sharesStr) || 0;
  const priceINR = parseFloat(priceStr) || 0;
  const feeINR = Math.max(0, parseFloat(feeStr) || 0);
  const grossTotal = shares * priceINR;
  const orderTotal = side === 'buy' ? grossTotal + feeINR : Math.max(0, grossTotal - feeINR);
  const selectedAcc = accounts.find((a) => a.id === accountId);

  const handleSymbolChange = (next: string) => {
    const clean = next.toUpperCase();
    setSymbol(clean);
    const normalized = normalizeIndianSymbol(clean);
    setAssetClass(inferAssetClass(normalized));
    const q = quotes[normalized];
    if (q && q.price > 0) setPriceStr(q.price.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upperSymbol) {
      setError('Enter a ticker symbol (e.g. RELIANCE.NS, PPFCF.MF, GOLDBEES.NS).');
      return;
    }
    if (shares <= 0) {
      setError('Enter a unit/share quantity greater than 0.');
      return;
    }
    if (priceINR <= 0) {
      setError('Enter a valid execution price in INR.');
      return;
    }
    if (side === 'sell') {
      if (!existingHolding || shares > existingHolding.shares + 1e-6) {
        setError(
          `You hold ${existingHolding ? existingHolding.shares : 0} units of ${upperSymbol}.`
        );
        return;
      }
    }

    onExecuteTrade({
      symbol: upperSymbol,
      schemeCode: existingHolding?.schemeCode ?? knownMeta?.schemeCode,
      name: liveQuote?.name ?? existingHolding?.name ?? knownMeta?.name ?? `${upperSymbol}`,
      sector: existingHolding?.sector ?? knownMeta?.sector ?? assetClass,
      assetClass,
      accountId: accountId || undefined,
      side,
      shares,
      priceINR,
      fee: Number(feeINR.toFixed(2)),
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Log investment trade"
      subtitle="Supports Equities, ETFs, Mutual Funds, Gold, Fixed Income, and Crypto."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="segmented" style={{ alignSelf: 'flex-start' }}>
          <button
            type="button"
            className={`segmented-btn ${side === 'buy' ? 'active' : ''}`}
            onClick={() => setSide('buy')}
          >
            Buy position
          </button>
          <button
            type="button"
            className={`segmented-btn ${side === 'sell' ? 'active' : ''}`}
            onClick={() => setSide('sell')}
          >
            Sell position
          </button>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="trade-symbol">
              Ticker / scheme symbol
            </label>
            <input
              id="trade-symbol"
              className="input mono"
              list="known-tickers"
              placeholder="RELIANCE.NS, PPFCF.MF, GOLDBEES.NS"
              value={symbol}
              onChange={(e) => handleSymbolChange(e.target.value)}
            />
            <datalist id="known-tickers">
              {KNOWN_SYMBOLS.map((item) => (
                <option key={item.symbol} value={item.symbol}>
                  {item.name}
                </option>
              ))}
            </datalist>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="trade-class">
              Asset class
            </label>
            <select
              id="trade-class"
              className="select"
              value={assetClass}
              onChange={(e) => setAssetClass(e.target.value as AssetClass)}
            >
              {ASSET_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {existingHolding && (
          <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
            Current holding: {existingHolding.shares} units @ avg{' '}
            {formatMoney(existingHolding.avgCost, currency)}
          </span>
        )}

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="trade-shares">
              Shares / Units
            </label>
            <input
              id="trade-shares"
              type="number"
              step="0.0001"
              min="0.0001"
              className="input tabular"
              value={sharesStr}
              onChange={(e) => setSharesStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="trade-price">
              Fill price / NAV (INR ₹)
            </label>
            <input
              id="trade-price"
              type="number"
              step="0.01"
              min="0.01"
              className="input tabular"
              value={priceStr}
              onChange={(e) => setPriceStr(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="trade-fee">
              Brokerage / statutory fees (INR ₹)
            </label>
            <input
              id="trade-fee"
              type="number"
              step="0.01"
              min="0"
              className="input tabular"
              value={feeStr}
              onChange={(e) => setFeeStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="trade-account">
              Settlement account
            </label>
            <select
              id="trade-account"
              className="select"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts
                .filter((a) => a.type !== 'loan')
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} •{acc.mask} ({formatMoney(acc.balance, currency, { decimals: 0 })})
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div
          style={{
            padding: '11px 13px',
            borderRadius: 12,
            background: 'var(--bg)',
            border: '1px solid var(--hairline)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
          }}
        >
          <span style={{ color: 'var(--text-2)' }}>
            Order total ({selectedAcc ? selectedAcc.name : 'Cash'})
          </span>
          <span className="tabular" style={{ fontWeight: 600 }}>
            {formatMoney(orderTotal, currency)}
          </span>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="trade-notes">
            Trade note (optional)
          </label>
          <input
            id="trade-notes"
            className="input"
            placeholder="SIP top-up, rebalance, profit booking"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && <p className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {side === 'buy' ? `Buy ${upperSymbol || 'asset'}` : `Sell ${upperSymbol || 'asset'}`}
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
