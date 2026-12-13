import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Target,
  Wallet,
} from 'lucide-react';
import type {
  CurrencyCode,
  FinancialAccount,
  FinancialGoal,
  RecurringBill,
  SipPlan,
  Transaction,
} from '../types/finance';
import {
  buildMoneyTimeline,
  computeAccountBalances,
  computeSafeToSpend,
} from '../utils/calculations';
import { formatDateShort, formatMoney } from '../utils/formatters';

interface PlanningViewProps {
  accounts: FinancialAccount[];
  goals: FinancialGoal[];
  bills: RecurringBill[];
  sips: SipPlan[];
  transactions: Transaction[];
  currency: CurrencyCode;
  currentMonthKey: string;
  onOpenAddAccount: () => void;
  onEditAccount: (account: FinancialAccount) => void;
  onOpenAddGoal: () => void;
  onContributeGoal: (goal: FinancialGoal, amountINR: number) => void;
  onPayLiability: (account: FinancialAccount, amountINR: number) => void;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  accounts,
  goals,
  bills,
  sips,
  transactions,
  currency,
  currentMonthKey,
  onOpenAddAccount,
  onEditAccount,
  onOpenAddGoal,
  onContributeGoal,
  onPayLiability,
}) => {
  const accSummary = useMemo(() => computeAccountBalances(accounts), [accounts]);
  const safeBreakdown = useMemo(
    () => computeSafeToSpend(accounts, bills, goals, currentMonthKey),
    [accounts, bills, goals, currentMonthKey]
  );

  const timeline = useMemo(
    () =>
      buildMoneyTimeline(
        accSummary.liquidCash,
        transactions,
        bills,
        sips,
        accounts,
        goals,
        currentMonthKey
      ),
    [accSummary.liquidCash, transactions, bills, sips, accounts, goals, currentMonthKey]
  );

  const assetAccounts = accounts.filter(
    (a) => a.type !== 'credit_card' && a.type !== 'loan'
  );
  const creditCards = accounts.filter((a) => a.type === 'credit_card');
  const loans = accounts.filter((a) => a.type === 'loan');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Safe-to-Spend Summary Strip */}
      <section className="panel" aria-label="Safe to spend calculation">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Safe-to-spend breakdown</h2>
            <p className="panel-subtitle">
              Liquid cash minus unpaid bills, credit card dues, and monthly goal reserves
            </p>
          </div>
          <span
            className="tabular"
            style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)' }}
          >
            {formatMoney(safeBreakdown.safeToSpend, currency)}
          </span>
        </div>

        <div
          className="panel-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Liquid cash accounts</div>
            <div className="tabular" style={{ fontSize: 16, fontWeight: 600 }}>
              {formatMoney(safeBreakdown.liquidCash, currency, { decimals: 0 })}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Unpaid bills this cycle</div>
            <div className="tabular" style={{ fontSize: 16, fontWeight: 600 }}>
              -{formatMoney(safeBreakdown.unpaidBillsThisCycle, currency, { decimals: 0 })}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Credit card balances</div>
            <div className="tabular" style={{ fontSize: 16, fontWeight: 600 }}>
              -{formatMoney(safeBreakdown.creditCardBalances, currency, { decimals: 0 })}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Reserved goal allocations</div>
            <div className="tabular" style={{ fontSize: 16, fontWeight: 600 }}>
              -{formatMoney(safeBreakdown.reservedGoalsMonthly, currency, { decimals: 0 })}
            </div>
          </div>
        </div>
      </section>

      {/* Unified Accounts & Credit Cards / Loans */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Cash and brokerage accounts">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Cash &amp; brokerage accounts</h3>
              <p className="panel-subtitle">
                Total cash {formatMoney(accSummary.totalAssetsCash, currency, { decimals: 0 })}
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddAccount}>
              <Plus size={14} aria-hidden="true" />
              Add account
            </button>
          </div>
          <div className="hairline-list">
            {assetAccounts.map((acc) => (
              <div key={acc.id} className="hairline-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'var(--bg)',
                      color: 'var(--text-2)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {acc.type === 'brokerage' ? (
                      <Landmark size={16} strokeWidth={1.75} />
                    ) : (
                      <Wallet size={16} strokeWidth={1.75} />
                    )}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{acc.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {acc.institution} · •{acc.mask}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>
                    {formatMoney(acc.balance, currency)}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 34, height: 34 }}
                    onClick={() => onEditAccount(acc)}
                    aria-label={`Edit ${acc.name}`}
                  >
                    <Pencil size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel" aria-label="Credit cards and liabilities">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Credit cards &amp; liabilities</h3>
              <p className="panel-subtitle">
                Total owed {formatMoney(accSummary.totalLiabilities, currency, { decimals: 0 })}
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAddAccount}>
              <Plus size={14} aria-hidden="true" />
              Add card / loan
            </button>
          </div>
          <div className="hairline-list">
            {creditCards.length === 0 && loans.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No credit cards or loans tracked.
              </div>
            ) : (
              <>
                {creditCards.map((card) => {
                  const limit = card.creditLimit ?? 100000;
                  const utilPct = Math.min(100, (card.balance / limit) * 100);
                  return (
                    <div
                      key={card.id}
                      className="hairline-row"
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <CreditCard size={16} color="var(--text-2)" aria-hidden="true" />
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 500 }}>{card.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                              Limit {formatMoney(limit, currency, { decimals: 0 })} · Due day {card.dueDay ?? 18} · {utilPct.toFixed(1)}% used
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="tabular" style={{ fontWeight: 600 }}>
                            {formatMoney(card.balance, currency)}
                          </span>
                          {card.balance > 0 && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onPayLiability(card, card.balance)}
                            >
                              Pay card
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="progress-track" style={{ height: 5 }}>
                        <div
                          className="progress-fill"
                          style={{
                            width: `${utilPct}%`,
                            background: utilPct > 30 ? 'var(--warning)' : 'var(--accent)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}

                {loans.map((loan) => (
                  <div key={loan.id} className="hairline-row">
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{loan.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        EMI {formatMoney(loan.emiAmount ?? 0, currency, { decimals: 0 })} · {loan.remainingEmis ?? 0} EMIs left · {loan.apr ?? 8.5}% APR
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {formatMoney(loan.balance, currency, { decimals: 0 })}
                      </span>
                      {loan.emiAmount && loan.balance > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onPayLiability(loan, loan.emiAmount!)}
                        >
                          Pay EMI
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Financial Goals & Money Timeline */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Financial goals">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Financial goals</h3>
              <p className="panel-subtitle">Target savings milestones &amp; monthly reserves</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddGoal}>
              <Plus size={14} aria-hidden="true" />
              New goal
            </button>
          </div>
          <div className="hairline-list">
            {goals.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No goals yet. Add an emergency reserve or milestone goal.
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
                            Target {formatDateShort(goal.targetDate)} · +{formatMoney(goal.monthlyContribution, currency, { decimals: 0 })}/mo
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onContributeGoal(goal, goal.monthlyContribution || 5000)
                        }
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
                        {formatMoney(goal.currentAmount, currency, { decimals: 0 })} of{' '}
                        {formatMoney(goal.targetAmount, currency, { decimals: 0 })}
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

        <section className="panel" aria-label="Money timeline">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Money timeline</h3>
              <p className="panel-subtitle">Past entries &amp; projected bills, SIPs, and EMIs</p>
            </div>
            <CalendarClock size={18} color="var(--text-3)" aria-hidden="true" />
          </div>
          <div className="hairline-list">
            {timeline.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No scheduled cashflow events yet.
              </div>
            ) : (
              timeline.map((ev) => (
                <div key={ev.id} className="hairline-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
                        {formatDateShort(ev.date)}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{ev.title}</span>
                      {ev.projected && (
                        <span className="status-pill status-neutral" style={{ fontSize: 11 }}>
                          Projected
                        </span>
                      )}
                    </div>
                    {ev.projected && (
                      <div className="tabular" style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>
                        Projected cash <ArrowRight size={11} style={{ display: 'inline' }} />{' '}
                        {formatMoney(ev.runningBalance, currency, { decimals: 0 })}
                      </div>
                    )}
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: ev.direction === 'in' ? 'var(--positive)' : 'var(--text)',
                    }}
                  >
                    {ev.direction === 'in' ? '+' : '-'}
                    {formatMoney(ev.amount, currency, { decimals: 0 })}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
