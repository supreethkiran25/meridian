import React from 'react';
import { Layers } from 'lucide-react';
import type { CurrencyCode, VirtualBucket } from '../../types/finance';
import { formatMoney, maskSensitiveAmount } from '../../utils/formatters';
import { addMoney, subMoney } from '../../utils/money';

interface MobileMoneyPlanViewProps {
  buckets: VirtualBucket[];
  unallocatedIncome: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  onAutoAllocate: () => void;
}

export const MobileMoneyPlanView: React.FC<MobileMoneyPlanViewProps> = ({
  buckets,
  unallocatedIncome,
  currency,
  privacyMode,
  onAutoAllocate,
}) => {
  const fmt = (val: number) => maskSensitiveAmount(formatMoney(val, currency, { decimals: 0 }), privacyMode);
  const totalAllocated = buckets.reduce((s, b) => addMoney(s, b.allocatedAmount), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="stat-card" style={{ padding: 14 }}>
          <span className="stat-label">Unallocated</span>
          <span className="tabular" style={{ fontSize: 18, fontWeight: 700, color: 'var(--accent)' }}>
            {fmt(unallocatedIncome)}
          </span>
        </div>
        <div className="stat-card" style={{ padding: 14 }}>
          <span className="stat-label">Allocated</span>
          <span className="tabular" style={{ fontSize: 18, fontWeight: 700 }}>
            {fmt(totalAllocated)}
          </span>
        </div>
      </div>

      {unallocatedIncome > 0 && (
        <button type="button" className="btn btn-primary" onClick={onAutoAllocate}>
          Assign {fmt(unallocatedIncome)} to buckets
        </button>
      )}

      <section className="panel">
        <div className="panel-header" style={{ padding: '12px 14px' }}>
          <h3 className="panel-title" style={{ fontSize: 14 }}>Virtual buckets</h3>
        </div>
        <div className="hairline-list">
          {buckets.map((b) => {
            const avail = addMoney(b.allocatedAmount, b.rolloverBalance);
            const rem = subMoney(avail, b.spentAmount);
            const pct = avail > 0 ? Math.min(100, (b.spentAmount / avail) * 100) : 0;
            return (
              <div key={b.id} className="hairline-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
                    <Layers size={15} color={b.accentHex} /> {b.name}
                  </span>
                  <span className="tabular" style={{ fontWeight: 600, fontSize: 13.5 }}>
                    {fmt(rem)} left
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%`, background: b.accentHex }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
