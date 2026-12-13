import React, { useEffect, useState } from 'react';
import type { CurrencyCode, FinancialAccount, FinancialGoal } from '../../types/finance';
import { convertToINR } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface GoalModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  accounts: FinancialAccount[];
  onSave: (goal: Omit<FinancialGoal, 'id'>) => void;
}

export const GoalModal: React.FC<GoalModalProps> = ({
  open,
  onClose,
  currency,
  accounts,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [currentStr, setCurrentStr] = useState('0');
  const [monthlyStr, setMonthlyStr] = useState('');
  const [targetDate, setTargetDate] = useState(() => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + 12);
    return dt.toISOString().slice(0, 10);
  });
  const [linkedAccountId, setLinkedAccountId] = useState(accounts[0]?.id ?? '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setTargetStr('');
    setCurrentStr('0');
    setMonthlyStr('');
    setLinkedAccountId(accounts[0]?.id ?? '');
    setError('');
  }, [open, accounts]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetStr);
    const current = parseFloat(currentStr) || 0;
    const monthly = parseFloat(monthlyStr) || 0;
    if (!title.trim()) {
      setError('Enter a goal name.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError('Enter a target amount greater than 0.');
      return;
    }

    onSave({
      title: title.trim(),
      targetAmount: Number(convertToINR(target, currency).toFixed(2)),
      currentAmount: Number(convertToINR(Math.max(0, current), currency).toFixed(2)),
      monthlyContribution: Number(convertToINR(Math.max(0, monthly), currency).toFixed(2)),
      targetDate,
      linkedAccountId: linkedAccountId || undefined,
      accentHex: '#0071e3',
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Create financial goal"
      subtitle="Monthly contributions automatically factor into Safe-to-Spend."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="field">
          <label className="field-label" htmlFor="goal-title">
            Goal name
          </label>
          <input
            id="goal-title"
            className="input"
            placeholder="Emergency Corpus, New Car Fund, Europe Trip"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="goal-target">
              Target amount ({currency})
            </label>
            <input
              id="goal-target"
              type="number"
              min="1"
              className="input tabular"
              placeholder="500000"
              value={targetStr}
              onChange={(e) => setTargetStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="goal-current">
              Saved so far ({currency})
            </label>
            <input
              id="goal-current"
              type="number"
              min="0"
              className="input tabular"
              value={currentStr}
              onChange={(e) => setCurrentStr(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="goal-monthly">
              Monthly allocation ({currency})
            </label>
            <input
              id="goal-monthly"
              type="number"
              min="0"
              className="input tabular"
              placeholder="15000"
              value={monthlyStr}
              onChange={(e) => setMonthlyStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="goal-date">
              Target date
            </label>
            <input
              id="goal-date"
              type="date"
              className="input mono"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
        </div>

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Create goal
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
