import React, { useState } from 'react';
import type { AllocationMode, CurrencyCode, VirtualBucket } from '../types/finance';
import { allocateIncome, bucketBalance } from '../utils/allocationEngine';
import { formatMoney, maskSensitiveAmount } from '../utils/formatters';
import { addMoney, roundMoney, subMoney } from '../utils/money';

interface Props {
  buckets: VirtualBucket[];
  unallocatedIncome: number;
  hasAccounts: boolean;
  currency: CurrencyCode;
  privacyMode: boolean;
  onRecordIncome: () => void;
  onApplyAllocation: (mode: AllocationMode, assignments: Array<{ bucketId: string; amount: number }>) => void;
  onRedistribute: (from: string, to: string, amount: number) => void;
  onAddBucket: (name: string, target: number) => void;
  onOpenOnboarding: () => void;
  onClosePeriod: () => void;
}

const methods: Record<AllocationMode, [string, string]> = {
  recommended: ['Suggested split', 'Give more weight to essentials like rent and groceries. Review the amounts below.'],
  percentage: ['Percentages', 'Enter a percentage for each bucket. Leave all blank for equal shares.'],
  fixed: ['Choose amounts', 'Enter how much to add to each bucket. Leave a field blank to add nothing.'],
  envelope: ['Fill targets', 'Fill monthly targets in order, counting amounts already provided. Leave the rest unassigned.'],
  zero_based: ['Zero-based', 'Fill targets in order and put all remaining income in the last bucket.'],
  hybrid: ['Targets + equal shares', 'Fill targets in order and split the rest equally.'],
};

const valid = (n: number) => n > 0 && Number.isSafeInteger(Math.round(n * 100)) && roundMoney(n) === n;

export const MoneyPlanView: React.FC<Props> = ({
  buckets, unallocatedIncome, hasAccounts, currency, privacyMode, onRecordIncome,
  onApplyAllocation, onRedistribute, onAddBucket, onOpenOnboarding, onClosePeriod,
}) => {
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [mode, setMode] = useState<AllocationMode>('recommended');
  const [income, setIncome] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [move, setMove] = useState('');
  const [notice, setNotice] = useState('');
  const fmt = (n: number) => maskSensitiveAmount(formatMoney(n, currency, { decimals: 2 }), privacyMode);
  const duplicate = buckets.some(b => b.name.toLowerCase() === name.trim().toLowerCase());
  const amount = income ? Number(income) : unallocatedIncome;
  const custom = Object.values(values).some(Boolean);
  const shares = Object.fromEntries(buckets.map(b => [b.id, Number(values[b.id] || 0)]));
  const total = Object.values(shares).reduce(addMoney, 0);
  const invalid = Object.values(shares).some(n => n !== 0 && !valid(n));
  const issue = !valid(amount) || amount > unallocatedIncome ? 'Enter a positive amount within your available income.'
    : invalid ? 'Use positive values with up to two decimal places.'
    : mode === 'percentage' && custom && total > 100 ? 'Percentages cannot exceed 100% in total.'
    : mode === 'fixed' && total > amount ? 'Your amounts exceed the income selected.' : '';
  const preview = allocateIncome({
    mode, buckets, incomeAmount: issue ? 0 : amount,
    customPercentages: custom ? shares : undefined, customFixed: shares,
  });
  const source = buckets.find(b => b.id === from) ?? buckets.find(b => bucketBalance(b) > 0) ?? buckets[0];
  const destinations = buckets.filter(b => b !== source);
  const destination = destinations.find(b => b.id === to) ?? destinations[0];
  const available = source ? bucketBalance(source) : 0;
  const canMove = valid(Number(move)) && Number(move) <= available && !!destination;

  return (
    <div className="money-plan" onChange={() => setNotice('')}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{unallocatedIncome < 0 ? 'Assigned above recorded income' : 'Income left to assign'}</h2>
            <strong className="hero-value tabular">{fmt(Math.abs(unallocatedIncome))}</strong>
            <p className="panel-subtitle">{unallocatedIncome < 0
              ? 'Check edited or deleted income. New income covers this difference first.'
              : 'Only recorded income counts. Assigning money here leaves bank balances unchanged.'}</p>
          </div>
          <button className="btn btn-primary" onClick={onRecordIncome}>{hasAccounts ? 'Record income' : 'Add account first'}</button>
        </div>
        <div className="panel-body plan-actions">
          <button className="btn btn-secondary btn-sm" onClick={onOpenOnboarding}>Edit financial profile</button>
          {buckets.length > 0 && <button className="btn btn-secondary btn-sm" onClick={() => {
            if (!window.confirm('Close this period? Spending counters reset and unused rollover funds carry forward. This cannot be undone.')) return;
            onClosePeriod();
            setNotice('Period closed. Spending counters reset.');
          }}>Close period</button>}
        </div>
      </section>
      {notice && <p className="plan-feedback" role="status">{notice}</p>}
      <div className="plan-layout">
        <div className="plan-stack">
          <section className="panel">
            <div className="panel-header"><h2 className="panel-title">Your buckets</h2></div>
            <div className="panel-body plan-stack">
              {!buckets.length && <p>Create a bucket for each purpose, such as Rent, Groceries or Savings. A target is optional.</p>}
              {buckets.map(b => (
                <div key={b.id}>
                  <div className="plan-line"><strong>{b.name}</strong><strong>{fmt(bucketBalance(b))} left</strong></div>
                  <p className="panel-subtitle">Assigned {fmt(b.allocatedAmount)} · Carried over {fmt(b.rolloverBalance)} · Spent {fmt(b.spentAmount)}
                    {!!b.targetAmount && <> · Target {fmt(b.targetAmount)}</>}</p>
                </div>
              ))}
              <form className="plan-add" onSubmit={event => {
                event.preventDefault();
                if (!name.trim() || duplicate || (target && !valid(Number(target)))) return;
                onAddBucket(name.trim(), Number(target));
                setNotice(name.trim() + ' added. Select this category when recording expenses.');
                setName(''); setTarget('');
              }}>
                <label>Bucket name<input className="input" required maxLength={50} placeholder="e.g. Groceries" value={name} onChange={e => setName(e.target.value)} /></label>
                <label>Monthly target (₹)<input className="input" type="number" min="0.01" step="0.01" placeholder="Optional" value={target} onChange={e => setTarget(e.target.value)} /></label>
                <button className="btn btn-secondary" disabled={duplicate || !name.trim()}>Add bucket</button>
              </form>
              {duplicate && <p role="alert">That bucket already exists.</p>}
            </div>
          </section>
          <section className="panel">
            <div className="panel-header"><h2 className="panel-title">Assign income</h2></div>
            <div className="panel-body plan-stack">
              {!buckets.length || unallocatedIncome <= 0 ? <p>
                {!buckets.length && 'Add a bucket first. '}
                {unallocatedIncome <= 0 && (hasAccounts ? 'Record income to start assigning it.' : 'Add an account, then record income.')}
              </p> : <>
                <div className="form-grid-2">
                  <label>Amount to split (₹)<input className="input" type="number" min="0.01" step="0.01" max={unallocatedIncome} placeholder="All available income" value={income} onChange={e => setIncome(e.target.value)} /></label>
                  <label>Split method<select className="select" value={mode} onChange={e => {setMode(e.target.value as AllocationMode); setValues({});}}>
                    {Object.entries(methods).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
                  </select></label>
                </div>
                <p>{methods[mode][1]}</p>
                {buckets.map(b => <div key={b.id} className="plan-line">
                  <span>{b.name}</span>
                  {(mode === 'percentage' || mode === 'fixed') && <input type="number" className="input" min="0" step="0.01"
                    aria-label={b.name + (mode === 'fixed' ? ' amount in rupees' : ' percentage')}
                    placeholder={mode === 'fixed' ? '₹' : '%'} value={values[b.id] ?? ''}
                    onChange={e => setValues({...values, [b.id]: e.target.value})} />}
                  {!issue && <strong>+{fmt(preview.assignments.find(a => a.bucketId === b.id)?.assignedAmount ?? 0)}</strong>}
                </div>)}
                <p role="status">{issue || (preview.totalAssigned ? 'Left after this split: ' + fmt(subMoney(unallocatedIncome, preview.totalAssigned)) :
                  mode === 'envelope' ? 'No targets need funding. Choose another split method.' : 'Enter an amount to assign.')}</p>
                <button className="btn btn-primary" disabled={!!issue || !preview.totalAssigned} onClick={() => {
                  onApplyAllocation(mode, preview.assignments.map(a => ({bucketId:a.bucketId, amount:a.assignedAmount})));
                  setIncome(''); setValues({}); setNotice('Income assigned. Your bucket balances are updated.');
                }}>Assign {fmt(preview.totalAssigned)}</button>
              </>}
            </div>
          </section>
        </div>
        <section className="panel">
          <div className="panel-header"><h2 className="panel-title">Move between buckets</h2></div>
          <div className="panel-body">
            {buckets.length < 2 ? <p>Create at least two buckets to move money between them.</p>
              : !buckets.some(b => bucketBalance(b) > 0) ? <p>Assign income to a bucket before moving money.</p>
              : <form className="plan-stack" onSubmit={event => {
                event.preventDefault();
                if (!canMove) return;
                onRedistribute(source.id, destination.id, Number(move));
                setNotice('Moved from ' + source.name + ' to ' + destination.name + '.');
                setMove(''); setFrom(''); setTo('');
              }}>
                <label>From<select className="select" value={source.id} onChange={e => { setFrom(e.target.value); setTo(''); setMove(''); }}>
                  {buckets.map(b => <option key={b.id} value={b.id} disabled={bucketBalance(b) <= 0}>{b.name}</option>)}
                </select></label>
                <p>Available: {fmt(available)}</p>
                <label>To<select className="select" value={destination.id} onChange={e => setTo(e.target.value)}>
                  {destinations.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select></label>
                <label>Amount (₹)<input className="input" required type="number" min="0.01" step="0.01" max={available} value={move} onChange={e => setMove(e.target.value)} /></label>
                {move && <p role="status">{canMove ? destination.name + ' will have ' + fmt(addMoney(bucketBalance(destination), Number(move))) :
                  'Enter a positive amount within the available balance.'}</p>}
                <button className="btn btn-secondary" disabled={!canMove}>Move allocation</button>
              </form>}
          </div>
        </section>
      </div>
    </div>
  );
};
