import React, { useEffect, useState } from 'react';
import type { CorporateAction, Holding } from '../../types/finance';
import { OverlayModal } from '../ui/OverlayModal';

interface CorporateActionModalProps {
  open: boolean;
  onClose: () => void;
  holdings: Holding[];
  onApply: (action: Omit<CorporateAction, 'id'>) => void;
}

export const CorporateActionModal: React.FC<CorporateActionModalProps> = ({
  open,
  onClose,
  holdings,
  onApply,
}) => {
  const [symbol, setSymbol] = useState(holdings[0]?.symbol ?? 'RELIANCE.NS');
  const [actionType, setActionType] = useState<CorporateAction['actionType']>('split');
  const [ratioNumStr, setRatioNumStr] = useState('2');
  const [ratioDenStr, setRatioDenStr] = useState('1');
  const [cashStr, setCashStr] = useState('25');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setSymbol(holdings[0]?.symbol ?? 'RELIANCE.NS');
    setActionType('split');
    setRatioNumStr('2');
    setRatioDenStr('1');
    setCashStr('25');
    setNotes('');
  }, [open, holdings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(ratioNumStr) || 1;
    const den = parseFloat(ratioDenStr) || 1;
    const cash = parseFloat(cashStr) || 0;
    onApply({
      symbol,
      actionType,
      ratioNum: num,
      ratioDen: den,
      cashPerShare: actionType === 'dividend' ? cash : 0,
      date,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Apply corporate action"
      subtitle="Adjusts share quantities and average cost basis automatically for splits, bonuses, or dividends."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="ca-sym">
              Holding
            </label>
            <select
              id="ca-sym"
              className="select"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            >
              {holdings.map((h) => (
                <option key={h.id} value={h.symbol}>
                  {h.symbol} ({h.shares} units)
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="ca-type">
              Action type
            </label>
            <select
              id="ca-type"
              className="select"
              value={actionType}
              onChange={(e) => setActionType(e.target.value as CorporateAction['actionType'])}
            >
              <option value="split">Stock Split (e.g. 5:1)</option>
              <option value="bonus">Bonus Issue (e.g. 1:1)</option>
              <option value="dividend">Cash Dividend (₹/share)</option>
            </select>
          </div>
        </div>

        {actionType === 'dividend' ? (
          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="ca-cash">
                Dividend per share (₹)
              </label>
              <input
                id="ca-cash"
                type="number"
                step="0.01"
                min="0.01"
                className="input tabular"
                value={cashStr}
                onChange={(e) => setCashStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ca-date">
                Record date
              </label>
              <input
                id="ca-date"
                type="date"
                className="input mono"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="ca-num">
                {actionType === 'bonus' ? 'Bonus shares' : 'New shares'}
              </label>
              <input
                id="ca-num"
                type="number"
                step="0.1"
                min="0.1"
                className="input tabular"
                value={ratioNumStr}
                onChange={(e) => setRatioNumStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ca-den">
                Per existing
              </label>
              <input
                id="ca-den"
                type="number"
                step="0.1"
                min="0.1"
                className="input tabular"
                value={ratioDenStr}
                onChange={(e) => setRatioDenStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ca-exdate">
                Ex-date
              </label>
              <input
                id="ca-exdate"
                type="date"
                className="input mono"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="ca-notes">
            Note (optional)
          </label>
          <input
            id="ca-notes"
            className="input"
            placeholder="Board approval / exchange circular"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={holdings.length === 0}>
            Apply action
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
