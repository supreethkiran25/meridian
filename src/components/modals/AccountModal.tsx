import React, { useEffect, useState } from 'react';
import type { AccountType, CurrencyCode, FinancialAccount } from '../../types/finance';
import { convertFromINR, convertToINR } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  editingAccount: FinancialAccount | null;
  onSave: (
    account: Omit<FinancialAccount, 'id' | 'updatedAt' | 'version' | 'openingBalance'>,
    existingId?: string
  ) => void;
}

const ACCOUNT_TYPES: Array<{ value: AccountType; label: string }> = [
  { value: 'savings', label: 'Savings bank' },
  { value: 'checking', label: 'Current / checking' },
  { value: 'upi_wallet', label: 'UPI / wallet' },
  { value: 'brokerage', label: 'Brokerage / Demat cash' },
  { value: 'credit_card', label: 'Credit card (liability)' },
  { value: 'loan', label: 'Loan / EMI (liability)' },
  { value: 'cash', label: 'Physical cash' },
];

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  currency,
  editingAccount,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [type, setType] = useState<AccountType>('savings');
  const [mask, setMask] = useState('');
  const [balanceStr, setBalanceStr] = useState('0');
  const [creditLimitStr, setCreditLimitStr] = useState('');
  const [aprStr, setAprStr] = useState('');
  const [dueDayStr, setDueDayStr] = useState('15');
  const [emiStr, setEmiStr] = useState('');
  const [remainingEmisStr, setRemainingEmisStr] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      setName(editingAccount.name);
      setInstitution(editingAccount.institution);
      setType(editingAccount.type);
      setMask(editingAccount.mask);
      setBalanceStr(convertFromINR(editingAccount.balance, currency).toFixed(2));
      setCreditLimitStr(
        editingAccount.creditLimit
          ? convertFromINR(editingAccount.creditLimit, currency).toFixed(0)
          : ''
      );
      setAprStr(editingAccount.apr ? String(editingAccount.apr) : '');
      setDueDayStr(editingAccount.dueDay ? String(editingAccount.dueDay) : '15');
      setEmiStr(
        editingAccount.emiAmount
          ? convertFromINR(editingAccount.emiAmount, currency).toFixed(0)
          : ''
      );
      setRemainingEmisStr(
        editingAccount.remainingEmis ? String(editingAccount.remainingEmis) : ''
      );
    } else {
      setName('');
      setInstitution('');
      setType('savings');
      setMask('');
      setBalanceStr('0');
      setCreditLimitStr('');
      setAprStr('');
      setDueDayStr('15');
      setEmiStr('');
      setRemainingEmisStr('');
    }
    setError('');
  }, [open, editingAccount, currency]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    const bal = parseFloat(balanceStr);
    if (!Number.isFinite(bal) || bal < 0) {
      setError('Enter a valid non-negative balance.');
      return;
    }

    const limitVal = parseFloat(creditLimitStr);
    const aprVal = parseFloat(aprStr);
    const dueVal = parseInt(dueDayStr, 10);
    const emiVal = parseFloat(emiStr);
    const remVal = parseInt(remainingEmisStr, 10);

    onSave(
      {
        name: name.trim(),
        institution: institution.trim() || 'Bank / Institution',
        type,
        mask: mask.trim().slice(0, 4) || '0000',
        balance: Number(convertToINR(bal, currency).toFixed(2)),
        creditLimit:
          type === 'credit_card' && Number.isFinite(limitVal) && limitVal > 0
            ? Number(convertToINR(limitVal, currency).toFixed(2))
            : undefined,
        apr:
          (type === 'credit_card' || type === 'loan') && Number.isFinite(aprVal)
            ? aprVal
            : undefined,
        dueDay:
          (type === 'credit_card' || type === 'loan') && Number.isFinite(dueVal)
            ? Math.min(31, Math.max(1, dueVal))
            : undefined,
        emiAmount:
          type === 'loan' && Number.isFinite(emiVal) && emiVal > 0
            ? Number(convertToINR(emiVal, currency).toFixed(2))
            : undefined,
        remainingEmis:
          type === 'loan' && Number.isFinite(remVal) && remVal > 0 ? remVal : undefined,
      },
      editingAccount?.id
    );
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title={editingAccount ? 'Edit financial account' : 'Add financial account'}
      subtitle="Supports bank accounts, UPI wallets, credit cards, loans, and brokerage accounts."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="field">
          <label className="field-label" htmlFor="acc-name">
            Account name
          </label>
          <input
            id="acc-name"
            className="input"
            placeholder="HDFC Imperia Savings, SBI Card, Car Loan"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="acc-type">
              Account type
            </label>
            <select
              id="acc-type"
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
            >
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="acc-inst">
              Institution
            </label>
            <input
              id="acc-inst"
              className="input"
              placeholder="HDFC, ICICI, Zerodha"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="acc-bal">
              {type === 'credit_card' || type === 'loan'
                ? `Outstanding balance (${currency})`
                : `Current balance (${currency})`}
            </label>
            <input
              id="acc-bal"
              type="number"
              step="0.01"
              min="0"
              className="input tabular"
              value={balanceStr}
              onChange={(e) => setBalanceStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="acc-mask">
              Last 4 digits
            </label>
            <input
              id="acc-mask"
              className="input mono"
              maxLength={4}
              placeholder="4812"
              value={mask}
              onChange={(e) => setMask(e.target.value)}
            />
          </div>
        </div>

        {type === 'credit_card' && (
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="acc-limit">
                Credit limit
              </label>
              <input
                id="acc-limit"
                type="number"
                className="input tabular"
                placeholder="300000"
                value={creditLimitStr}
                onChange={(e) => setCreditLimitStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="acc-apr">
                APR %
              </label>
              <input
                id="acc-apr"
                type="number"
                step="0.1"
                className="input tabular"
                placeholder="39.0"
                value={aprStr}
                onChange={(e) => setAprStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="acc-due">
                Due day
              </label>
              <input
                id="acc-due"
                type="number"
                min="1"
                max="31"
                className="input tabular"
                value={dueDayStr}
                onChange={(e) => setDueDayStr(e.target.value)}
              />
            </div>
          </div>
        )}

        {type === 'loan' && (
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="acc-emi">
                Monthly EMI
              </label>
              <input
                id="acc-emi"
                type="number"
                className="input tabular"
                placeholder="24500"
                value={emiStr}
                onChange={(e) => setEmiStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="acc-rem-emis">
                EMIs left
              </label>
              <input
                id="acc-rem-emis"
                type="number"
                className="input tabular"
                placeholder="60"
                value={remainingEmisStr}
                onChange={(e) => setRemainingEmisStr(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="acc-loan-apr">
                Interest %
              </label>
              <input
                id="acc-loan-apr"
                type="number"
                step="0.1"
                className="input tabular"
                placeholder="8.5"
                value={aprStr}
                onChange={(e) => setAprStr(e.target.value)}
              />
            </div>
          </div>
        )}

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {editingAccount ? 'Save account' : 'Add account'}
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
