import React, { useEffect, useState } from 'react';
import { KNOWN_SYMBOLS } from '../../services/marketApi';
import type { CurrencyCode, FinancialAccount, SipPlan } from '../../types/finance';
import { convertToINR } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface SipModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinancialAccount[];
  currency: CurrencyCode;
  onSave: (sip: Omit<SipPlan, 'id'>) => void;
}

const MF_PRESETS = KNOWN_SYMBOLS.filter((k) => k.schemeCode);

export const SipModal: React.FC<SipModalProps> = ({
  open,
  onClose,
  accounts,
  currency,
  onSave,
}) => {
  const [symbol, setSymbol] = useState(MF_PRESETS[0]?.symbol ?? 'PPFCF.MF');
  const [amountStr, setAmountStr] = useState('10000');
  const [dayStr, setDayStr] = useState('5');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');

  useEffect(() => {
    if (!open) return;
    setSymbol(MF_PRESETS[0]?.symbol ?? 'PPFCF.MF');
    setAmountStr('10000');
    setDayStr('5');
    setAccountId(accounts[0]?.id ?? '');
  }, [open, accounts]);

  const selectedPreset = MF_PRESETS.find((m) => m.symbol === symbol);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(amountStr);
    if (!Number.isFinite(amount) || amount <= 0) return;
    onSave({
      symbol,
      schemeCode: selectedPreset?.schemeCode,
      fundName: selectedPreset?.name ?? symbol,
      monthlyAmount: Number(convertToINR(amount, currency).toFixed(2)),
      dayOfMonth: Math.min(28, Math.max(1, parseInt(dayStr, 10) || 5)),
      accountId: accountId || undefined,
      active: true,
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Schedule Mutual Fund SIP"
      subtitle="Tracks AMFI NAVs and projects monthly SIP deductions in your Money Timeline."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="field">
          <label className="field-label" htmlFor="sip-fund">
            Mutual Fund scheme
          </label>
          <select
            id="sip-fund"
            className="select"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
          >
            {MF_PRESETS.map((mf) => (
              <option key={mf.symbol} value={mf.symbol}>
                {mf.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="sip-amt">
              Monthly SIP ({currency})
            </label>
            <input
              id="sip-amt"
              type="number"
              min="100"
              className="input tabular"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="sip-day">
              Debit day (1–28)
            </label>
            <input
              id="sip-day"
              type="number"
              min="1"
              max="28"
              className="input tabular"
              value={dayStr}
              onChange={(e) => setDayStr(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="sip-acc">
            Funding bank account
          </label>
          <select
            id="sip-acc"
            className="select"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts
              .filter((a) => a.type !== 'credit_card' && a.type !== 'loan')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} •{a.mask}
                </option>
              ))}
          </select>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Start SIP
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
