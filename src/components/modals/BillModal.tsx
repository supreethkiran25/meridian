import React, { useEffect, useState } from 'react';
import type { BudgetCategory, CurrencyCode, RecurringBill } from '../../types/finance';
import { convertToINR } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface BillModalProps {
  open: boolean;
  onClose: () => void;
  budgets: BudgetCategory[];
  currency: CurrencyCode;
  onSave: (bill: Omit<RecurringBill, 'id'>) => void;
}

export const BillModal: React.FC<BillModalProps> = ({
  open,
  onClose,
  budgets,
  currency,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState(budgets[0]?.name ?? 'Utilities');
  const [dueDate, setDueDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 3);
    return dt.toISOString().slice(0, 10);
  });
  const [cadence, setCadence] = useState<RecurringBill['cadence']>('monthly');
  const [notifyDaysBefore, setNotifyDaysBefore] = useState('5');
  const [autopay, setAutopay] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setAmountStr('');
    setCategory(budgets[0]?.name ?? 'Utilities');
    setError('');
  }, [open, budgets]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(amountStr);
    if (!title.trim()) {
      setError('Enter a bill name.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount.');
      return;
    }

    onSave({
      title: title.trim(),
      amount: Number(convertToINR(amount, currency).toFixed(2)),
      category,
      dueDate,
      cadence,
      autopay,
      notifyDaysBefore: Math.max(1, parseInt(notifyDaysBefore, 10) || 5),
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Schedule recurring bill"
      subtitle="Triggers reminders before the due date and logs expenses when marked paid."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label className="field-label" htmlFor="bill-title">
            Bill name
          </label>
          <input
            id="bill-title"
            className="input"
            placeholder="JioFiber, BESCOM electricity, Rent"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="bill-amount">
              Amount ({currency})
            </label>
            <input
              id="bill-amount"
              type="number"
              step="0.01"
              min="0.01"
              className="input tabular"
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="bill-due">
              Next due date
            </label>
            <input
              id="bill-due"
              type="date"
              className="input mono"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label className="field-label" htmlFor="bill-cat">
              Category
            </label>
            <select
              id="bill-cat"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {budgets.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="bill-cadence">
              Cadence
            </label>
            <select
              id="bill-cadence"
              className="select"
              value={cadence}
              onChange={(e) => setCadence(e.target.value as RecurringBill['cadence'])}
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="bill-days">
              Remind (days)
            </label>
            <input
              id="bill-days"
              type="number"
              min="1"
              max="30"
              className="input tabular"
              value={notifyDaysBefore}
              onChange={(e) => setNotifyDaysBefore(e.target.value)}
            />
          </div>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13.5,
            minHeight: 40,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={autopay}
            onChange={(e) => setAutopay(e.target.checked)}
            style={{ width: 17, height: 17, accentColor: 'var(--accent)' }}
          />
          Autopay enabled on linked account
        </label>

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save bill
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
