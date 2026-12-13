import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Repeat, Sparkles, Trash2 } from 'lucide-react';
import type {
  BudgetCategory,
  CurrencyCode,
  SubscriptionItem,
  Transaction,
} from '../types/finance';
import {
  computeBudgetUtilization,
  detectRecurringMerchants,
} from '../utils/calculations';
import {
  convertFromINR,
  convertToINR,
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  maskSensitiveAmount,
} from '../utils/formatters';

interface BudgetsViewProps {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  subscriptions: SubscriptionItem[];
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
  onUpdateBudgetLimit: (budgetId: string, newLimitINR: number) => void;
  onAddBudgetCategory: (name: string, limitINR: number) => void;
  onAddSubscription: (sub: Omit<SubscriptionItem, 'id'>) => void;
  onToggleSubscriptionStatus: (id: string) => void;
  onDeleteSubscription: (id: string) => void;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  budgets,
  transactions,
  subscriptions,
  currency,
  privacyMode,
  currentMonthKey,
  onUpdateBudgetLimit,
  onAddBudgetCategory,
  onAddSubscription,
  onToggleSubscriptionStatus,
  onDeleteSubscription,
}) => {
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatLimit, setNewCatLimit] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);

  const [showNewSub, setShowNewSub] = useState(false);
  const [subName, setSubName] = useState('');
  const [subAmt, setSubAmt] = useState('');
  const [subCadence, setSubCadence] = useState<SubscriptionItem['cadence']>('monthly');
  const [subNextDate, setSubNextDate] = useState(() => new Date().toISOString().slice(0, 10));

  const fmt = (val: number, opts?: { decimals?: number }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const budgetRows = useMemo(
    () => computeBudgetUtilization(budgets, transactions, currentMonthKey),
    [budgets, transactions, currentMonthKey]
  );

  const detectedMerchants = useMemo(
    () => detectRecurringMerchants(transactions, subscriptions),
    [transactions, subscriptions]
  );

  const annualSubRunRate = useMemo(
    () =>
      subscriptions
        .filter((s) => s.status === 'active')
        .reduce((sum, s) => {
          const mult =
            s.cadence === 'weekly'
              ? 52
              : s.cadence === 'monthly'
              ? 12
              : s.cadence === 'quarterly'
              ? 4
              : 1;
          return sum + s.amount * mult;
        }, 0),
    [subscriptions]
  );

  const handleSaveBudget = (id: string) => {
    const val = parseFloat(budgetDraft);
    if (Number.isFinite(val) && val > 0) {
      onUpdateBudgetLimit(id, convertToINR(val, currency));
    }
    setEditingBudgetId(null);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(newCatLimit);
    if (!newCatName.trim() || !Number.isFinite(val) || val <= 0) return;
    onAddBudgetCategory(newCatName.trim(), convertToINR(val, currency));
    setNewCatName('');
    setNewCatLimit('');
    setShowNewCat(false);
  };

  const handleCreateSub = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(subAmt);
    if (!subName.trim() || !Number.isFinite(val) || val <= 0) return;
    onAddSubscription({
      merchantName: subName.trim(),
      amount: convertToINR(val, currency),
      cadence: subCadence,
      category: 'Subscriptions',
      nextBillingDate: subNextDate,
      status: 'active',
      autoDetected: false,
    });
    setSubName('');
    setSubAmt('');
    setShowNewSub(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-1-1">
        {/* Monthly Budgets */}
        <section className="panel" aria-label="Monthly budget categories">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Monthly budgets</h2>
              <p className="panel-subtitle">{formatMonthLabel(currentMonthKey)}</p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowNewCat((v) => !v)}
            >
              <Plus size={14} aria-hidden="true" />
              New category
            </button>
          </div>

          {showNewCat && (
            <form
              onSubmit={handleCreateCategory}
              style={{
                padding: '12px 20px',
                borderBottom: '1px solid var(--hairline)',
                background: 'var(--bg)',
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <input
                className="input"
                style={{ flex: '1 1 140px' }}
                placeholder="Category name"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                required
              />
              <input
                type="number"
                min="1"
                className="input tabular"
                style={{ width: 120 }}
                placeholder={`Limit (${currency})`}
                value={newCatLimit}
                onChange={(e) => setNewCatLimit(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
            </form>
          )}

          <div className="hairline-list">
            {budgetRows.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No budget categories yet. Add monthly spending limits to monitor category health.
              </div>
            ) : (
              budgetRows.map((row) => {
                const isEditing = editingBudgetId === row.category.id;
                return (
                  <div
                    key={row.category.id}
                    className="hairline-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 500, fontSize: 14 }}>{row.category.name}</span>
                      {isEditing ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="number"
                            min="1"
                            className="input tabular"
                            style={{ width: 100, minHeight: 32 }}
                            aria-label="Monthly budget limit" value={budgetDraft}
                            onChange={(e) => setBudgetDraft(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSaveBudget(row.category.id)}
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm tabular"
                          onClick={() => {
                            setEditingBudgetId(row.category.id);
                            setBudgetDraft(
                              convertFromINR(row.category.monthlyLimit, currency).toFixed(0)
                            );
                          }}
                        >
                          {fmt(row.spent, { decimals: 0 })} /{' '}
                          {fmt(row.category.monthlyLimit, { decimals: 0 })}
                          <Pencil size={12} />
                        </button>
                      )}
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, row.percentUsed)}%`,
                          background: row.isOver
                            ? 'var(--negative)'
                            : row.isWarning
                            ? 'var(--warning)'
                            : row.category.accentHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Subscriptions & Recurring Merchant Detection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="panel" aria-label="Recurring subscriptions">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Subscriptions</h2>
                <p className="panel-subtitle">
                  Annualized active burn: {fmt(annualSubRunRate, { decimals: 0 })}/yr
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowNewSub((v) => !v)}
              >
                <Plus size={14} aria-hidden="true" />
                Add subscription
              </button>
            </div>

            {showNewSub && (
              <form
                onSubmit={handleCreateSub}
                style={{
                  padding: '12px 20px',
                  borderBottom: '1px solid var(--hairline)',
                  background: 'var(--bg)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))',
                  gap: 8,
                }}
              >
                <input
                  className="input"
                  aria-label="Subscription name" placeholder="Merchant"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  required
                />
                <input
                  type="number"
                  min="1"
                  className="input tabular"
                  placeholder="Amount"
                  aria-label="Subscription amount"
                  value={subAmt}
                  onChange={(e) => setSubAmt(e.target.value)}
                  required
                />
                <select
                  className="select"
                  aria-label="Billing frequency"
                  value={subCadence}
                  onChange={(e) => setSubCadence(e.target.value as SubscriptionItem['cadence'])}
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="quarterly">Quarterly</option>
                </select>
                <input
                  type="date"
                  className="input mono"
                  value={subNextDate}
                  onChange={(e) => setSubNextDate(e.target.value)}
                  aria-label="Next billing date"
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Add
                </button>
              </form>
            )}

            <div className="hairline-list">
              {subscriptions.length === 0 ? (
                <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                  No subscriptions tracked yet.
                </div>
              ) : (
                subscriptions.map((sub) => (
                  <div key={sub.id} className="hairline-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Repeat size={15} color="var(--accent)" aria-hidden="true" />
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 500 }}>{sub.merchantName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                          {sub.cadence} · Next {formatDateShort(sub.nextBillingDate)}
                          {sub.autoDetected ? ' · Auto-detected' : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {fmt(sub.amount)}
                      </span>
                      <button
                        type="button"
                        className={`status-pill ${
                          sub.status === 'active'
                            ? 'status-positive'
                            : sub.status === 'paused'
                            ? 'status-warning'
                            : 'status-neutral'
                        }`}
                        onClick={() => onToggleSubscriptionStatus(sub.id)}
                      >
                        {sub.status}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDeleteSubscription(sub.id)}
                        aria-label={`Delete ${sub.merchantName}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="panel" aria-label="Recurring merchant detector">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Detected recurring merchants</h3>
                <p className="panel-subtitle">Patterns discovered from your ledger</p>
              </div>
              <Sparkles size={16} color="var(--text-3)" aria-hidden="true" />
            </div>
            <div className="hairline-list">
              {detectedMerchants.length === 0 ? (
                <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                  No untracked recurring charges detected yet.
                </div>
              ) : (
                detectedMerchants.map((dm) => (
                  <div key={dm.merchantKey} className="hairline-row">
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{dm.displayTitle}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {dm.occurrences} charges · Last {formatDateShort(dm.lastDate)} · {dm.category}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {fmt(dm.typicalAmount)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onAddSubscription({
                            merchantName: dm.displayTitle,
                            amount: dm.typicalAmount,
                            cadence: 'monthly',
                            category: dm.category,
                            nextBillingDate: new Date(Date.now() + 30 * 86400_000)
                              .toISOString()
                              .slice(0, 10),
                            status: 'active',
                            autoDetected: true,
                          })
                        }
                      >
                        Track
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
