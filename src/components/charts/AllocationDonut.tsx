import React, { useState } from 'react';
import type { CurrencyCode } from '../../types/finance';
import { formatMoney, maskSensitiveAmount } from '../../utils/formatters';

export interface AllocationSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface AllocationDonutProps {
  slices: AllocationSlice[];
  currency: CurrencyCode;
  centerLabel: string;
  privacyMode?: boolean;
}

export const AllocationDonut: React.FC<AllocationDonutProps> = ({
  slices,
  currency,
  centerLabel,
  privacyMode = false,
}) => {
  const fmt = (val: number, opts?: { compact?: boolean; decimals?: number }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  if (total <= 0) {
    return (
      <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
        No allocation data available.
      </div>
    );
  }

  const size = 176;
  const strokeW = 20;
  const radius = (size - strokeW) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const activeSlice = slices.find((s) => s.id === hoveredId) ?? null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerLabel}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--track)"
            strokeWidth={strokeW}
          />
          {slices.map((slice) => {
            const pct = slice.value / total;
            const dash = Math.max(2, pct * circumference - 2);
            const dashOffset = -cumulativeOffset * circumference;
            cumulativeOffset += pct;
            const isActive = hoveredId === slice.id;

            return (
              <circle
                key={slice.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? strokeW + 4 : strokeW}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                opacity={hoveredId && !isActive ? 0.4 : 1}
                style={{ cursor: 'pointer', transition: 'opacity 150ms ease, stroke-width 150ms ease' }}
                onMouseEnter={() => setHoveredId(slice.id)}
                onMouseLeave={() => setHoveredId(null)}
              />
            );
          })}
        </svg>

        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            textAlign: 'center',
            padding: '0 28px',
          }}
        >
          <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
            {activeSlice ? activeSlice.label : centerLabel}
          </span>
          <span className="tabular" style={{ fontSize: 17, fontWeight: 600, marginTop: 2 }}>
            {fmt(activeSlice ? activeSlice.value : total, {
              compact: total >= 100000,
              decimals: 0,
            })}
          </span>
          {activeSlice && (
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>
              {((activeSlice.value / total) * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {slices.map((slice) => {
          const pct = (slice.value / total) * 100;
          return (
            <div
              key={slice.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                cursor: 'pointer',
              }}
              onMouseEnter={() => setHoveredId(slice.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 13,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text)' }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: slice.color,
                      flexShrink: 0,
                    }}
                  />
                  {slice.label}
                </span>
                <span className="tabular" style={{ color: 'var(--text-2)', fontSize: 12.5 }}>
                  {formatMoney(slice.value, currency, { decimals: 0 })} · {pct.toFixed(1)}%
                </span>
              </div>
              <div className="progress-track" style={{ height: 5 }}>
                <div
                  className="progress-fill"
                  style={{ width: `${Math.min(100, pct)}%`, background: slice.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
