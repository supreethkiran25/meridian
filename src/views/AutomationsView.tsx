import React, { useState } from 'react';
import { Plus, Trash2, Zap } from 'lucide-react';
import type {
  AutomationActionType,
  AutomationConditionField,
  AutomationRule,
  AutomationTrigger,
} from '../utils/automationEngine';

interface AutomationsViewProps {
  rules: AutomationRule[];
  onAddRule: (rule: Omit<AutomationRule, 'id' | 'executionCount'>) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
}

export const AutomationsView: React.FC<AutomationsViewProps> = ({
  rules,
  onAddRule,
  onToggleRule,
  onDeleteRule,
}) => {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('expense_recorded');
  const [conditionField, setConditionField] = useState<AutomationConditionField>('merchant');
  const [conditionValue, setConditionValue] = useState('');
  const [actionType, setActionType] = useState<AutomationActionType>('assign_category');
  const [actionValue, setActionValue] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !conditionValue.trim()) return;
    onAddRule({
      name: name.trim(),
      enabled: true,
      trigger,
      conditionField,
      conditionValue: conditionValue.trim(),
      actionType,
      actionValue: actionValue.trim() || 'Other',
    });
    setName('');
    setConditionValue('');
    setActionValue('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
          Meridian Automation Engine
        </h2>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
          Build WHEN → IF → THEN rules for categorization, alerts, and review flags. Never executes real bank transfers.
        </p>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Create automation rule</h3>
        </div>
        <form onSubmit={handleSubmit} className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="input"
            placeholder="Rule name (e.g. Auto-tag Swiggy as Dining)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label" htmlFor="auto-when">WHEN (Trigger)</label>
              <select
                id="auto-when"
                className="select"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
              >
                <option value="expense_recorded">Expense recorded</option>
                <option value="income_received">Income received</option>
                <option value="transaction_imported">Transaction imported</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="auto-if">IF (Condition)</label>
              <select
                id="auto-if"
                className="select"
                value={conditionField}
                onChange={(e) => setConditionField(e.target.value as AutomationConditionField)}
              >
                <option value="merchant">Merchant / Title contains</option>
                <option value="amount_gt">Amount greater than (₹)</option>
                <option value="category">Category equals</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="auto-if-val">Condition value</label>
              <input
                id="auto-if-val"
                className="input"
                placeholder={conditionField === 'amount_gt' ? '5000' : 'Swiggy'}
                value={conditionValue}
                onChange={(e) => setConditionValue(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="auto-then">THEN (Action)</label>
              <select
                id="auto-then"
                className="select"
                value={actionType}
                onChange={(e) => setActionType(e.target.value as AutomationActionType)}
              >
                <option value="assign_category">Assign category</option>
                <option value="flag_review">Flag for Financial Inbox review</option>
                <option value="create_notification">Create alert notification</option>
              </select>
            </div>

            {actionType === 'assign_category' && (
              <div className="field">
                <label className="field-label" htmlFor="auto-then-val">Target category</label>
                <input
                  id="auto-then-val"
                  className="input"
                  placeholder="Dining"
                  value={actionValue}
                  onChange={(e) => setActionValue(e.target.value)}
                />
              </div>
            )}
          </div>

          <div>
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={14} aria-hidden="true" />
              Save automation rule
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Active rules ({rules.length})</h3>
        </div>
        <div className="hairline-list">
          {rules.length === 0 ? (
            <div className="panel-body" style={{ fontSize: 13, color: 'var(--text-3)' }}>
              No automation rules yet. Create a WHEN → IF → THEN rule above.
            </div>
          ) : (
            rules.map((r) => (
              <div key={r.id} className="hairline-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Zap size={15} color={r.enabled ? 'var(--accent)' : 'var(--text-4)'} aria-hidden="true" />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{r.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      WHEN {r.trigger} · IF {r.conditionField} &ldquo;{r.conditionValue}&rdquo; · THEN {r.actionType}
                      {r.actionValue ? ` (${r.actionValue})` : ''} · Executed {r.executionCount}×
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onToggleRule(r.id)}>
                    {r.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onDeleteRule(r.id)}
                    aria-label={`Delete ${r.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
