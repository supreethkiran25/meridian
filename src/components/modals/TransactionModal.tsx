import React, { useEffect, useState } from 'react';
import type {
  BudgetCategory,
  CurrencyCode,
  FinancialAccount,
  Transaction,
  TransactionType,
} from '../../types/finance';
import { convertFromINR, convertToINR } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface TransactionModalProps {
  startWithIncome?: boolean;
  bucketCategories?: string[];
  open: boolean;
  onClose: () => void;
  budgets: BudgetCategory[];
  accounts: FinancialAccount[];
  currency: CurrencyCode;
  editingTransaction: Transaction | null;
  onSave: (tx: Omit<Transaction, 'id' | 'version' | 'updatedAt'>, existingId?: string) => void;
  onRequestAddAccount: () => void;
}

const DEFAULT_EXPENSE_CATEGORIES = [
  'Housing & Rent',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Health',
  'Subscriptions',
  'Shopping',
  'Other',
];

const INCOME_CATEGORIES = [
  'Salary',
  'Dividends',
  'Consulting',
  'Interest',
  'Cashback / Refund',
  'Other Income',
];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  startWithIncome,
  bucketCategories,
  open,
  onClose,
  budgets,
  accounts,
  currency,
  editingTransaction,
  onSave,
  onRequestAddAccount,
}) => {
  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState(budgets[0]?.name ?? 'Groceries & Blinkit');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [notes, setNotes] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setTitle(editingTransaction.title);
      setAmountInput(convertFromINR(editingTransaction.amount, currency).toFixed(2));
      setCategory(editingTransaction.category);
      setDate(editingTransaction.date);
      setAccountId(editingTransaction.accountId || accounts[0]?.id || '');
      setToAccountId(
        editingTransaction.toAccountId || accounts[1]?.id || accounts[0]?.id || ''
      );
      setNotes(editingTransaction.notes ?? '');
      setIsRefund(Boolean(editingTransaction.isRefund));
    } else {
      setType(startWithIncome ? 'income' : 'expense');
      setTitle('');
      setAmountInput('');
      setCategory(startWithIncome ? INCOME_CATEGORIES[0] : budgets[0]?.name ?? DEFAULT_EXPENSE_CATEGORIES[0]);
      setDate(new Date().toISOString().slice(0, 10));
      setAccountId(accounts[0]?.id ?? '');
      setToAccountId(accounts[1]?.id ?? accounts[0]?.id ?? '');
      setNotes('');
      setIsRefund(false);
    }
    setError('');
  }, [open, startWithIncome, editingTransaction, budgets, accounts, currency]);

  const expenseCategories = Array.from(
    new Set([...budgets.map((b) => b.name), ...DEFAULT_EXPENSE_CATEGORIES, ...(bucketCategories ?? [])])
  );

  const categoryOptions =
    type === 'income'
      ? INCOME_CATEGORIES
      : type === 'transfer'
      ? ['Account Transfer', 'Card Repayment', 'Loan EMI']
      : expenseCategories;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const nextList =
      nextType === 'income'
        ? INCOME_CATEGORIES
        : nextType === 'transfer'
        ? ['Account Transfer', 'Card Repayment', 'Loan EMI']
        : expenseCategories;
    if (!nextList.includes(category)) {
      setCategory(nextList[0] ?? 'Other');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const parsed = parseFloat(amountInput);
    if (!trimmedTitle) {
      setError('Enter a description for this transaction.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    if (type === 'transfer' && accountId === toAccountId) {
      setError('Choose a different destination account for transfer.');
      return;
    }

    const chosenAcc = accounts.find((a) => a.id === accountId) ?? accounts[0];
    const amountINR = Number(convertToINR(parsed, currency).toFixed(2));

    onSave(
      {
        title: trimmedTitle,
        amount: amountINR,
        type,
        category,
        date,
        accountId: chosenAcc?.id ?? accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        account: chosenAcc ? `${chosenAcc.name} •${chosenAcc.mask}` : 'Primary Account',
        isRefund: type === 'income' ? isRefund : false,
        idempotencyKey: editingTransaction?.idempotencyKey ?? `tx-${crypto.randomUUID()}`,
        notes: notes.trim() || undefined,
      },
      editingTransaction?.id
    );
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'Edit transaction' : 'New transaction'}
      subtitle="Record money you received, spent or moved between accounts."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="segmented" style={{ alignSelf: 'flex-start' }}>
          <button
            type="button"
            className={`segmented-btn ${type === 'expense' ? 'active' : ''}`}
            onClick={() => handleTypeSwitch('expense')}
          >
            Expense
          </button>
          <button
            type="button"
            className={`segmented-btn ${type === 'income' ? 'active' : ''}`}
            onClick={() => handleTypeSwitch('income')}
          >
            Income
          </button>
          <button
            type="button"
            className={`segmented-btn ${type === 'transfer' ? 'active' : ''}`}
            onClick={() => handleTypeSwitch('transfer')}
          >
            Transfer
          </button>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="tx-title">
            Description
          </label>
          <input
            id="tx-title"
            className={`input ${error && !title.trim() ? 'input-error' : ''}`}
            placeholder={
              type === 'income'
                ? 'Salary credit, dividend payout'
                : type === 'transfer'
                ? 'Card payment, Demat funding'
                : 'BigBasket, Swiggy, JioFiber bill'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="tx-amount">
              Amount ({currency})
            </label>
            <input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0.01"
              className="input tabular"
              placeholder="0.00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tx-date">
              Date
            </label>
            <input
              id="tx-date"
              type="date"
              className="input mono"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="tx-category">
              Category
            </label>
            <select
              id="tx-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tx-account">
              {type === 'transfer' ? 'From account' : 'Account'}
            </label>
            {accounts.length === 0 ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onClose();
                  onRequestAddAccount();
                }}
              >
                + Add account first
              </button>
            ) : (
              <select
                id="tx-account"
                className="select"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} •{acc.mask}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {type === 'transfer' && (
          <div className="field">
            <label className="field-label" htmlFor="tx-to-account">
              To account
            </label>
            <select
              id="tx-to-account"
              className="select"
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} •{acc.mask}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="tx-notes">
            Note (optional)
          </label>
          <input
            id="tx-notes"
            className="input"
            placeholder="Memo or tax tag"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {type === 'income' && (
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              color: 'var(--text-2)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={isRefund}
              onChange={(e) => setIsRefund(e.target.checked)}
            />
            Mark as expense refund / reversal (offsets spend instead of inflating income)
          </label>
        )}

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {editingTransaction ? 'Save changes' : 'Add transaction'}
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
