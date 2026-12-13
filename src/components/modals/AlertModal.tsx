import React, { useEffect, useState } from 'react';
import { normalizeIndianSymbol } from '../../services/marketApi';
import type { AlertCondition, PriceAlert, StockQuote } from '../../types/finance';
import { OverlayModal } from '../ui/OverlayModal';

interface AlertModalProps {
  open: boolean;
  onClose: () => void;
  defaultSymbol?: string;
  quotes: Record<string, StockQuote>;
  onSave: (alert: Omit<PriceAlert, 'id'>) => void;
}

export const AlertModal: React.FC<AlertModalProps> = ({
  open,
  onClose,
  defaultSymbol = '',
  quotes,
  onSave,
}) => {
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [condition, setCondition] = useState<AlertCondition>('above');
  const [thresholdStr, setThresholdStr] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const sym = normalizeIndianSymbol(defaultSymbol);
    setSymbol(sym);
    setCondition('above');
    const q = sym ? quotes[sym] : undefined;
    setThresholdStr(q && q.price > 0 ? (q.price * 1.03).toFixed(2) : '');
    setError('');
  }, [open, defaultSymbol, quotes]);

  const handleConditionChange = (next: AlertCondition) => {
    setCondition(next);
    const q = quotes[normalizeIndianSymbol(symbol)];
    if (next === 'move_pct') setThresholdStr('2.5');
    else if (q) {
      setThresholdStr((q.price * (next === 'above' ? 1.03 : 0.97)).toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = normalizeIndianSymbol(symbol);
    const threshold = parseFloat(thresholdStr);
    if (!sym) {
      setError('Enter a ticker symbol.');
      return;
    }
    if (!Number.isFinite(threshold) || threshold <= 0) {
      setError('Enter a threshold greater than 0.');
      return;
    }

    onSave({
      symbol: sym,
      condition,
      threshold,
      active: true,
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Create stock alert"
      subtitle="Fires an in-app and browser push alert when live quotes cross your target."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label className="field-label" htmlFor="alert-sym">
            Ticker symbol
          </label>
          <input
            id="alert-sym"
            className="input mono"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="alert-cond">
              Trigger condition
            </label>
            <select
              id="alert-cond"
              className="select"
              value={condition}
              onChange={(e) => handleConditionChange(e.target.value as AlertCondition)}
            >
              <option value="above">Price rises above (₹)</option>
              <option value="below">Price drops below (₹)</option>
              <option value="move_pct">Daily move ≥ (%)</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="alert-thresh">
              {condition === 'move_pct' ? 'Percent move (%)' : 'Target price (INR ₹)'}
            </label>
            <input
              id="alert-thresh"
              type="number"
              step="0.01"
              min="0.01"
              className="input tabular"
              value={thresholdStr}
              onChange={(e) => setThresholdStr(e.target.value)}
            />
          </div>
        </div>

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Create alert
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
