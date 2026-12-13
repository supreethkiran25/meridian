import React, { useState } from 'react';
import type { CurrencyCode } from '../../types/finance';
import type { MonthlySeriesPoint } from '../../utils/calculations';
import { formatMoney, maskSensitiveAmount } from '../../utils/formatters';

interface GroupedBarChartProps {
  data: MonthlySeriesPoint[];
  currency: CurrencyCode;
  height?: number;
  privacyMode?: boolean;
}

export const GroupedBarChart: React.FC<GroupedBarChartProps> = ({
  data,
  currency,
  height = 240,
  privacyMode = false,
}) => {
  const fmt = (val: number, opts?: { compact?: boolean; decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (data.length === 0) return null;

  const width = 640;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    100,
    ...data.flatMap((d) => [d.income, d.expenses])
  ) * 1.12;

  const groupW = plotW / data.length;
  const barW = Math.min(24, groupW * 0.3);
  const gap = 5;

  const getY = (val: number) => padTop + (1 - val / maxVal) * plotH;
  const ticks = [0, 0.33, 0.66, 1].map((t) => maxVal * (1 - t));

  const inspected = activeIdx !== null ? data[activeIdx] : data[data.length - 1];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)' }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: 'var(--accent)',
                display: 'inline-block',
              }}
            />
            Income
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)' }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: 'var(--text-3)',
                display: 'inline-block',
              }}
            />
            Expenses
          </span>
        </div>

        <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
          {inspected.label}: +{fmt(inspected.income, { decimals: 0 })} / -
          {fmt(inspected.expenses, { decimals: 0 })} (Net{' '}
          {fmt(inspected.net, { decimals: 0, signed: true })})
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Monthly income and expenses grouped bar chart"
      >
        {ticks.map((tick, i) => {
          const y = getY(tick);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="var(--hairline)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--text-3)"
                fontSize="11"
                fontFamily="var(--mono)"
              >
                {fmt(tick, { compact: true, decimals: 0 })}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padLeft + idx * groupW + groupW / 2;
          const incY = getY(d.income);
          const expY = getY(d.expenses);
          const incH = padTop + plotH - incY;
          const expH = padTop + plotH - expY;
          const isFocused = activeIdx === idx;

          return (
            <g
              key={d.monthKey}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() => setActiveIdx(idx)}
            >
              <rect
                x={padLeft + idx * groupW + 4}
                y={padTop}
                width={groupW - 8}
                height={plotH}
                rx="8"
                fill={isFocused ? 'var(--bg)' : 'transparent'}
              />
              <rect
                x={cx - barW - gap / 2}
                y={incY}
                width={barW}
                height={Math.max(2, incH)}
                rx="4"
                fill="var(--accent)"
                opacity={activeIdx === null || isFocused ? 1 : 0.45}
              />
              <rect
                x={cx + gap / 2}
                y={expY}
                width={barW}
                height={Math.max(2, expH)}
                rx="4"
                fill="var(--text-3)"
                opacity={activeIdx === null || isFocused ? 0.82 : 0.35}
              />
              <text
                x={cx}
                y={height - 8}
                textAnchor="middle"
                fill={isFocused ? 'var(--text)' : 'var(--text-3)'}
                fontWeight={isFocused ? 600 : 400}
                fontSize="11.5"
                fontFamily="var(--mono)"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
