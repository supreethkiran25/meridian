import React, { useEffect, useState } from 'react';
import type { CurrencyCode, FinancialAccount, Transaction } from '../../types/finance';
import { computeExpectedAccountBalance } from '../../utils/calculations';
import { convertFromINR, convertToINR, formatMoney } from '../../utils/formatters';
import { subMoney } from '../../utils/money';
import { OverlayModal } from '../ui/OverlayModal';

interface ReconcileModalProps {
  open: boolean;
  onClose: () => void;
  account: FinancialAccount | null;
  transactions: Transaction[];
  currency: CurrencyCode;
  onReconcile: (
    accountId: string,
    statementBalanceINR: number,
    discrepancyINR: number,
    createAdjustment: boolean
  ) => void;
}

export const ReconcileModal: React.FC<ReconcileModalProps> = ({
  open,
  onClose,
  account,
  transactions,
  currency,
  onReconcile,
}) => {
  const [stmtBalStr, setStmtBalStr] = useState('');
  const [createAdj, setCreateAdj] = useState(true);

  useEffect(() => {
    if (!open || !account) return;
    setStmtBalStr(convertFromINR(account.balance, currency).toFixed(2));
    setCreateAdj(true);
  }, [open, account, currency]);

  if (!account) return null;

  const expectedLedger = computeExpectedAccountBalance(account, transactions);
  const parsedStmt = parseFloat(stmtBalStr);
  const stmtBalanceINR = Number.isFinite(parsedStmt)
    ? convertToINR(parsedStmt, currency)
    : account.balance;
  const discrepancy = subMoney(stmtBalanceINR, account.balance);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedStmt) || parsedStmt < 0) return;
    onReconcile(account.id, stmtBalanceINR, discrepancy, createAdj && Math.abs(discrepancy) >= 0.01);
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title={`Reconcile ${account.name}`}
      subtitle="Verify stored balance against your latest bank or card statement."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            background: 'var(--bg)',
            border: '1px solid var(--hairline)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
            gap: 10,
            fontSize: 13,
          }}
        >
          <div>
            <div style={{ color: 'var(--text-3)', fontSize: 12 }}>Stored balance</div>
            <div className="tabular" style={{ fontWeight: 600 }}>
              {formatMoney(account.balance, currency)}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-3)', fontSize: 12 }}>Ledger-computed</div>
            <div className="tabular" style={{ fontWeight: 600 }}>
              {formatMoney(expectedLedger, currency)}
            </div>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="rec-stmt-bal">
            Statement ending balance ({currency})
          </label>
          <input
            id="rec-stmt-bal"
            type="number"
            step="0.01"
            min="0"
            className="input tabular"
            value={stmtBalStr}
            onChange={(e) => setStmtBalStr(e.target.value)}
          />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
            padding: '8px 0',
          }}
        >
          <span style={{ color: 'var(--text-2)' }}>Discrepancy vs. stored balance</span>
          <span
            className="tabular"
            style={{
              fontWeight: 600,
              color:
                Math.abs(discrepancy) < 0.01
                  ? 'var(--positive)'
                  : 'var(--warning)',
            }}
          >
            {formatMoney(discrepancy, currency, { signed: true })}
          </span>
        </div>

        {Math.abs(discrepancy) >= 0.01 && (
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={createAdj}
              onChange={(e) => setCreateAdj(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
            />
            Post reconciliation adjustment transaction to align balance
          </label>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Confirm reconciliation
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
