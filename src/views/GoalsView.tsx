import React, { useMemo, useState } from 'react';
import { Plus, Sliders, Target } from 'lucide-react';
import { InteractiveLineChart } from '../components/charts/InteractiveLineChart';
import type { CurrencyCode, FinancialGoal } from '../types/finance';
import { simulateWealthScenario } from '../utils/calculations';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../utils/formatters';

interface GoalsViewProps {
  goals: FinancialGoal[];
  startingWealth: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  onOpenAddGoal: () => void;
  onContributeGoal: (goal: FinancialGoal, amountINR: number) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  goals,
  startingWealth,
  currency,
  privacyMode,
  onOpenAddGoal,
  onContributeGoal,
}) => {
  const [monthlyBase, setMonthlyBase] = useState(25000);
  const [extraSaving, setExtraSaving] = useState(10000);
  const [annualReturnPct, setAnnualReturnPct] = useState(12);
  const [inflationPct, setInflationPct] = useState(5.5);
  const [years, setYears] = useState(10);

  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const scenario = useMemo(
    () =>
      simulateWealthScenario({
        startingWealth: Math.max(0, startingWealth),
        monthlyContribution: monthlyBase,
        extraMonthlySaving: extraSaving,
        annualReturnPct,
        inflationPct,
        years,
      }),
    [startingWealth, monthlyBase, extraSaving, annualReturnPct, inflationPct, years]
  );

  const chartPoints = useMemo(
    () =>
      scenario.points.map((p) => ({
        label: p.label,
        value: p.simulated,
        secondaryValue: p.baseline,
      })),
    [scenario.points]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-1-1">
        {/* Financial Goals */}
        <section className="panel" aria-label="Financial goals">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Financial goals ({goals.length})</h2>
              <p className="panel-subtitle">Target savings &amp; monthly Safe-to-Spend reserves</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddGoal}>
              <Plus size={14} aria-hidden="true" />
              New goal
            </button>
          </div>
          <div className="hairline-list">
            {goals.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No goals configured yet. Create an emergency fund or milestone savings goal.
              </div>
            ) : (
              goals.map((goal) => {
                const pct = Math.min(100, (goal.currentAmount / goal.targetAmount) * 100);
                return (
                  <div
                    key={goal.id}
                    className="hairline-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Target size={16} color={goal.accentHex} aria-hidden="true" />
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>{goal.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            Target {formatDateShort(goal.targetDate)} · +
                            {fmt(goal.monthlyContribution, { decimals: 0 })}/mo
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onContributeGoal(goal, goal.monthlyContribution || 5000)}
                      >
                        + Top up
                      </button>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${pct}%`, background: goal.accentHex }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span className="tabular" style={{ color: 'var(--text-2)' }}>
                        {fmt(goal.currentAmount, { decimals: 0 })} of{' '}
                        {fmt(goal.targetAmount, { decimals: 0 })}
                      </span>
                      <span className="mono" style={{ color: 'var(--text-2)' }}>
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Financial Scenario Simulator */}
        <section className="panel" aria-label="Financial scenario simulator">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Scenario simulator (inflation-adjusted)</h2>
              <p className="panel-subtitle">Compare baseline savings vs. accelerated plan</p>
            </div>
            <Sliders size={16} color="var(--text-3)" aria-hidden="true" />
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label" htmlFor="sim-base">
                  Monthly SIP / saving
                </label>
                <input
                  id="sim-base"
                  type="number"
                  min="0"
                  step="1000"
                  className="input tabular"
                  value={monthlyBase}
                  onChange={(e) => setMonthlyBase(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sim-extra">
                  Extra monthly boost
                </label>
                <input
                  id="sim-extra"
                  type="number"
                  min="0"
                  step="1000"
                  className="input tabular"
                  value={extraSaving}
                  onChange={(e) => setExtraSaving(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sim-years">
                  Horizon (years)
                </label>
                <input
                  id="sim-years"
                  type="number"
                  min="1"
                  max="40"
                  className="input tabular"
                  value={years}
                  onChange={(e) =>
                    setYears(Math.min(40, Math.max(1, Number(e.target.value) || 10)))
                  }
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label" htmlFor="sim-ret">
                  Expected annual return ({annualReturnPct}%)
                </label>
                <input
                  id="sim-ret"
                  type="range"
                  min="4"
                  max="20"
                  step="0.5"
                  value={annualReturnPct}
                  onChange={(e) => setAnnualReturnPct(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sim-inf">
                  Inflation rate ({inflationPct}%)
                </label>
                <input
                  id="sim-inf"
                  type="range"
                  min="2"
                  max="10"
                  step="0.5"
                  value={inflationPct}
                  onChange={(e) => setInflationPct(Number(e.target.value))}
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                gap: 10,
                padding: '12px',
                borderRadius: 10,
                background: 'var(--bg)',
                border: '1px solid var(--hairline)',
              }}
            >
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>Baseline corpus</div>
                <div className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>
                  {fmt(scenario.baselineCorpus, { decimals: 0 })}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>With boost</div>
                <div className="tabular" style={{ fontWeight: 600, fontSize: 14, color: 'var(--accent)' }}>
                  {fmt(scenario.simulatedCorpus, { decimals: 0 })}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>Net gain</div>
                <div className="tabular" style={{ fontWeight: 600, fontSize: 14, color: 'var(--positive)' }}>
                  {fmt(scenario.deltaCorpus, { decimals: 0, signed: true })}
                </div>
              </div>
            </div>

            <InteractiveLineChart
              title="Wealth scenario comparison"
              points={chartPoints}
              currency={currency}
              primaryLabel="Simulated (real)"
              secondaryLabel="Baseline"
              height={210}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
