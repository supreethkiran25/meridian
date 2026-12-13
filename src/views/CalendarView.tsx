import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { InteractiveLineChart } from '../components/charts/InteractiveLineChart';
import type {
  CurrencyCode,
  FinancialAccount,
  FinancialGoal,
  RecurringBill,
  SipPlan,
  SubscriptionItem,
  Transaction,
} from '../types/finance';
import {
  buildMoneyTimeline,
  computeAccountBalances,
  computeCashflowForecast,
} from '../utils/calculations';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../utils/formatters';

interface CalendarViewProps {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  bills: RecurringBill[];
  subscriptions: SubscriptionItem[];
  sips: SipPlan[];
  goals: FinancialGoal[];
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  accounts,
  transactions,
  bills,
  subscriptions,
  sips,
  goals,
  currency,
  privacyMode,
  currentMonthKey,
}) => {
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const accSummary = useMemo(() => computeAccountBalances(accounts), [accounts]);
  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const forecast = useMemo(
    () =>
      computeCashflowForecast(
        accSummary.liquidCash,
        transactions,
        bills,
        subscriptions,
        sips,
        accounts,
        horizonDays
      ),
    [accSummary.liquidCash, transactions, bills, subscriptions, sips, accounts, horizonDays]
  );

  const forecastPoints = useMemo(
    () =>
      forecast.points.map((p) => ({
        label: p.label,
        value: p.projectedCash,
      })),
    [forecast.points]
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
        currentMonthKey,
        subscriptions
      ),
    [accSummary.liquidCash, transactions, bills, sips, accounts, goals, currentMonthKey, subscriptions]
  );

  // Build calendar cells for monthCursor
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, Array<{ id: string; label: string; kind: string }>>();
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;

    const pushEvent = (day: number, id: string, label: string, kind: string) => {
      if (day < 1 || day > daysInMonth) return;
      const list = map.get(day) ?? [];
      list.push({ id, label, kind });
      map.set(day, list);
    };

    for (const b of bills) {
      if (b.dueDate.startsWith(prefix)) {
        pushEvent(Number(b.dueDate.slice(8, 10)), b.id, b.title, 'bill');
      }
    }
    for (const sub of subscriptions) {
      if (sub.status === 'active' && sub.nextBillingDate.startsWith(prefix)) {
        pushEvent(Number(sub.nextBillingDate.slice(8, 10)), sub.id, sub.merchantName, 'sub');
      }
    }
    for (const sip of sips) {
      if (sip.active) {
        pushEvent(sip.dayOfMonth, sip.id, `${sip.symbol} SIP`, 'sip');
      }
    }
    for (const acc of accounts) {
      if (acc.type === 'loan' && acc.emiAmount && acc.balance > 0) {
        pushEvent(acc.dueDay ?? 5, `emi-${acc.id}`, `${acc.name} EMI`, 'emi');
      }
      if (acc.type === 'credit_card' && acc.balance > 0) {
        pushEvent(acc.dueDay ?? 18, `card-${acc.id}`, `${acc.name} Due`, 'bill');
      }
    }
    return map;
  }, [year, month, daysInMonth, bills, subscriptions, sips, accounts]);

  const cells: Array<{ day: number | null }> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push({ day: null });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d });
  while (cells.length % 7 !== 0) cells.push({ day: null });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* 30 / 60 / 90-Day Cash Flow Forecasting */}
      <section className="panel" aria-label="Cash flow forecast">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Cash flow forecast ({horizonDays} days)</h2>
            <p className="panel-subtitle">
              Ending projected cash: {fmt(forecast.endingCash, { decimals: 0 })} · Minimum projected:{' '}
              {fmt(forecast.minCash, { decimals: 0 })}
            </p>
          </div>
          <div className="segmented" role="group" aria-label="Forecast horizon">
            {([30, 60, 90] as const).map((h) => (
              <button
                key={h}
                type="button"
                className={`segmented-btn ${horizonDays === h ? 'active' : ''}`}
                onClick={() => setHorizonDays(h)}
              >
                {h}D
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body">
          <InteractiveLineChart
            title={`${horizonDays}-day cash flow forecast`}
            points={forecastPoints}
            currency={currency}
            primaryLabel="Projected liquid cash"
            height={220}
          />
        </div>
      </section>

      {/* Monthly Financial Calendar */}
      <section className="panel" aria-label="Financial commitments calendar">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              {monthCursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
            </h2>
            <p className="panel-subtitle">Recurring bills, subscriptions, SIPs, card due dates &amp; EMIs</p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="icon-btn icon-btn-surface"
              onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-surface"
              onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="calendar-grid">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              style={{
                padding: '8px',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-3)',
                borderRight: '1px solid var(--hairline)',
                borderBottom: '1px solid var(--hairline)',
                background: 'var(--bg)',
              }}
            >
              {wd}
            </div>
          ))}
          {cells.map((cell, idx) => {
            if (!cell.day) {
              return <div key={`empty-${idx}`} className="calendar-cell muted" />;
            }
            const dayEvents = eventsByDay.get(cell.day) ?? [];
            return (
              <div key={`day-${cell.day}`} className="calendar-cell">
                <span className="mono" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>
                  {cell.day}
                </span>
                {dayEvents.slice(0, 3).map((ev) => (
                  <span
                    key={ev.id}
                    className="calendar-chip"
                    style={{
                      background:
                        ev.kind === 'sip'
                          ? 'var(--positive-bg)'
                          : ev.kind === 'bill'
                          ? 'var(--warning-bg)'
                          : 'var(--accent-tint)',
                      color:
                        ev.kind === 'sip'
                          ? 'var(--positive)'
                          : ev.kind === 'bill'
                          ? 'var(--warning)'
                          : 'var(--accent)',
                    }}
                    title={ev.label}
                  >
                    {ev.label}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* Money Timeline */}
      <section className="panel" aria-label="Chronological money timeline">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">Money timeline</h3>
            <p className="panel-subtitle">Chronological projected cash balance</p>
          </div>
        </div>
        <div className="hairline-list">
          {timeline.length === 0 ? (
            <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
              No upcoming commitments or transactions scheduled.
            </div>
          ) : (
            timeline.map((ev) => (
              <div key={ev.id} className="hairline-row">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {formatDateShort(ev.date)}
                    </span>
                    <span style={{ fontWeight: 500, fontSize: 14 }}>{ev.title}</span>
                    {ev.projected && <span className="status-pill status-neutral">Projected</span>}
                  </div>
                  {ev.projected && (
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      Projected liquid cash: {fmt(ev.runningBalance, { decimals: 0 })}
                    </div>
                  )}
                </div>
                <span
                  className="tabular"
                  style={{
                    fontWeight: 600,
                    color: ev.direction === 'in' ? 'var(--positive)' : 'var(--text)',
                  }}
                >
                  {ev.direction === 'in' ? '+' : '-'}
                  {fmt(ev.amount, { decimals: 0 })}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
