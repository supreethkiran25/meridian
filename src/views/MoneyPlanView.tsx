import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Layers, Plus, Sparkles } from 'lucide-react';
import type {
  AllocationMode,
  CurrencyCode,
  FinancialProfile,
  VirtualBucket,
} from '../types/finance';
import { allocateIncome } from '../utils/allocationEngine';
import { formatMoney, maskSensitiveAmount } from '../utils/formatters';
import { addMoney, subMoney } from '../utils/money';

interface MoneyPlanViewProps {
  buckets: VirtualBucket[];
  unallocatedIncome: number;
  profile?: FinancialProfile;
  currency: CurrencyCode;
  privacyMode: boolean;
  onApplyAllocation: (mode: AllocationMode, assignments: Array<{ bucketId: string; amount: number }>) => void;
  onRedistribute: (fromBucketId: string, toBucketId: string, amount: number) => void;
  onAddBucket: (bucket: Omit<VirtualBucket, 'id'>) => void;
  onOpenOnboarding: () => void;
  onClosePeriod?: () => void;
}

const MODES: Array<{ id: AllocationMode; label: string }> = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'percentage', label: 'Percentage' },
  { id: 'fixed', label: 'Fixed' },
  { id: 'zero_based', label: 'Zero-based' },
  { id: 'envelope', label: 'Envelope' },
  { id: 'hybrid', label: 'Hybrid' },
];

export const MoneyPlanView: React.FC<MoneyPlanViewProps> = ({
  buckets,
  unallocatedIncome,
  profile,
  currency,
  privacyMode,
  onApplyAllocation,
  onRedistribute,
  onAddBucket,
  onOpenOnboarding,
  onClosePeriod,
}) => {
  const [mode, setMode] = useState<AllocationMode>('recommended');
  const [incomeInput, setIncomeInput] = useState(
    String(unallocatedIncome > 0 ? unallocatedIncome : profile?.monthlyExpectedIncome ?? 50000)
  );
  const [moveFrom, setMoveFrom] = useState(buckets[0]?.id ?? '');
  const [moveTo, setMoveTo] = useState(buckets[1]?.id ?? buckets[0]?.id ?? '');
  const [moveAmount, setMoveAmount] = useState('1000');
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('5000');

  const fmt = (val: number, opts?: { decimals?: number }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const preview = useMemo(
    () =>
      allocateIncome({
        incomeAmount: parseFloat(incomeInput) || 0,
        mode,
        buckets,
        profile,
      }),
    [incomeInput, mode, buckets, profile]
  );

  const handleApply = () => {
    onApplyAllocation(
      mode,
      preview.assignments.map((a) => ({ bucketId: a.bucketId, amount: a.assignedAmount }))
    );
  };

  const handleCreateBucket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddBucket({
      workspaceId: 'ws-personal',
      name: newName.trim(),
      category: newName.trim(),
      allocatedAmount: 0,
      spentAmount: 0,
      rolloverBalance: 0,
      targetAmount: Math.max(0, parseFloat(newTarget) || 0),
      priority: buckets.length + 1,
      resetPolicy: 'rollover',
      accentHex: '#0f52ba',
    });
    setNewName('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Money Plan &amp; Virtual Buckets
          </h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
            Assign every rupee a purpose using virtual envelopes without double-counting bank balances
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onClosePeriod && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClosePeriod}>
              Close monthly period
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenOnboarding}>
            <Sparkles size={14} aria-hidden="true" />
            Personalize financial profile
          </button>
        </div>
      </div>

      {/* Income Allocation Engine */}
      <section className="panel" aria-label="Income allocation engine">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Intelligent Income Allocation</h3>
            <p className="panel-subtitle">
              Virtual planning assignment — does not move real bank funds
            </p>
          </div>
          <span className="status-pill status-neutral tabular">
            Unallocated: {fmt(unallocatedIncome, { decimals: 0 })}
          </span>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ minWidth: 180 }}>
              <label className="field-label" htmlFor="alloc-income">
                Income to assign ({currency})
              </label>
              <input
                id="alloc-income"
                type="number"
                min="0"
                className="input tabular"
                value={incomeInput}
                onChange={(e) => setIncomeInput(e.target.value)}
              />
            </div>

            <div className="segmented" style={{ flexWrap: 'wrap' }}>
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`segmented-btn ${mode === m.id ? 'active' : ''}`}
                  onClick={() => setMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleApply}
              disabled={preview.assignments.length === 0}
            >
              Assign to buckets
            </button>
          </div>

          {preview.shortfall > 0 && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--warning-bg)', color: 'var(--warning)', fontSize: 13 }}>
              Shortfall of {fmt(preview.shortfall, { decimals: 0 })} — reduce fixed targets or switch to Recommended mode.
            </div>
          )}

          <div className="hairline-list">
            {preview.assignments.map((a) => (
              <div key={a.bucketId} className="hairline-row">
                <span style={{ fontWeight: 500, fontSize: 13.5 }}>{a.bucketName}</span>
                <span className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>
                  +{fmt(a.assignedAmount, { decimals: 0 })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Virtual Buckets Grid + Redistribution */}
      <div className="grid-2-1">
        <section className="panel" aria-label="Virtual money buckets">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Virtual Money Buckets</h3>
              <p className="panel-subtitle">{buckets.length} envelopes configured</p>
            </div>
          </div>
          <div className="hairline-list">
            {buckets.length === 0 ? (
              <div className="panel-body" style={{ fontSize: 13, color: 'var(--text-3)' }}>
                No buckets yet. Add your first virtual envelope on the right.
              </div>
            ) : (
              buckets.map((b) => {
                const available = addMoney(b.allocatedAmount, b.rolloverBalance);
                const remaining = subMoney(available, b.spentAmount);
                const pct = available > 0 ? Math.min(100, (b.spentAmount / available) * 100) : 0;
                return (
                  <div key={b.id} className="hairline-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Layers size={15} color={b.accentHex} aria-hidden="true" />
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{b.name}</span>
                      </div>
                      <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {fmt(remaining, { decimals: 0 })} left
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-3)' }}>
                      <span>Allocated {fmt(available, { decimals: 0 })}</span>
                      <span>Spent {fmt(b.spentAmount, { decimals: 0 })}</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%`, background: b.accentHex }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Redistribute Buckets</h3>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <select className="select" value={moveFrom} onChange={(e) => setMoveFrom(e.target.value)} aria-label="From bucket">
                {buckets.map((b) => (
                  <option key={b.id} value={b.id}>From: {b.name}</option>
                ))}
              </select>
              <select className="select" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="To bucket">
                {buckets.map((b) => (
                  <option key={b.id} value={b.id}>To: {b.name}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                className="input tabular"
                value={moveAmount}
                onChange={(e) => setMoveAmount(e.target.value)}
                aria-label="Amount to move"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onRedistribute(moveFrom, moveTo, parseFloat(moveAmount) || 0)}
              >
                <ArrowRightLeft size={14} aria-hidden="true" />
                Move allocation
              </button>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Create Virtual Bucket</h3>
            </div>
            <form onSubmit={handleCreateBucket} className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="input"
                placeholder="Bucket name (e.g. Travel, Tax Reserve)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <input
                type="number"
                min="0"
                className="input tabular"
                placeholder="Monthly target"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} aria-hidden="true" />
                Add bucket
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};
