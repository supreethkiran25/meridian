import React, { useId, useState } from 'react';
import { Table } from 'lucide-react';
import type { CurrencyCode } from '../../types/finance';
import { formatMoney } from '../../utils/formatters';

export interface LineSeriesPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

interface InteractiveLineChartProps {
  title: string;
  points: LineSeriesPoint[];
  currency: CurrencyCode;
  primaryLabel?: string;
  secondaryLabel?: string;
  accentHex?: string;
  height?: number;
}

export const InteractiveLineChart: React.FC<InteractiveLineChartProps> = ({
  title,
  points,
  currency,
  primaryLabel = 'Net worth',
  secondaryLabel,
  accentHex = 'var(--accent)',
  height = 248,
}) => {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  if (points.length === 0) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-3)' }}>
        No data points available for this range.
      </div>
    );
  }

  const width = 680;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = points.flatMap((p) =>
    typeof p.secondaryValue === 'number' ? [p.value, p.secondaryValue] : [p.value]
  );
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = Math.max(rawMax - rawMin, Math.abs(rawMax) * 0.02, 1);
  const minVal = rawMin - span * 0.12;
  const maxVal = rawMax + span * 0.12;

  const getX = (idx: number) =>
    points.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) => padTop + (1 - (val - minVal) / (maxVal - minVal)) * plotH;

  const primaryPath = points.reduce((acc, p, idx) => {
    const x = getX(idx);
    const y = getY(p.value);
    if (idx === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    const prevX = getX(idx - 1);
    const prevY = getY(points[idx - 1].value);
    const cx = ((prevX + x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prevY.toFixed(1)}, ${cx} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
  }, '');

  const areaPath = `${primaryPath} L ${getX(points.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(
    1
  )} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const hasSecondary = points.some((p) => typeof p.secondaryValue === 'number');
  const secondaryPath = hasSecondary
    ? points
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(
              p.secondaryValue ?? p.value
            ).toFixed(1)}`
        )
        .join(' ')
    : '';

  const yTicks = [0, 0.33, 0.66, 1].map((t) => minVal + (maxVal - minVal) * (1 - t));
  const activeIdx = hoverIdx ?? points.length - 1;
  const activePoint = points[activeIdx];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(padLeft + plotW, relX));
    const ratio = (clamped - padLeft) / plotW;
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoverIdx((prev) => Math.max(0, (prev ?? points.length - 1) - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoverIdx((prev) => Math.min(points.length - 1, (prev ?? 0) + 1));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span className="tabular" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>
            {formatMoney(activePoint.value, currency)}
          </span>
          <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
            {activePoint.label} · {primaryLabel}
          </span>
          {typeof activePoint.secondaryValue === 'number' && secondaryLabel && (
            <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
              {secondaryLabel}: {formatMoney(activePoint.secondaryValue, currency)}
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          aria-label={showTable ? `Show ${title} chart` : `Show ${title} data table`}
        >
          <Table size={15} strokeWidth={1.75} aria-hidden="true" />
          {showTable ? 'Chart' : 'Table'}
        </button>
      </div>

      {showTable ? (
        <div className="data-table-wrap" style={{ maxHeight: height, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Period</th>
                <th className="num">{primaryLabel}</th>
                {hasSecondary && secondaryLabel && <th className="num">{secondaryLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {points.map((pt, i) => (
                <tr key={`${pt.label}-${i}`}>
                  <td className="mono">{pt.label}</td>
                  <td className="num tabular">{formatMoney(pt.value, currency)}</td>
                  {hasSecondary && secondaryLabel && (
                    <td className="num tabular">
                      {typeof pt.secondaryValue === 'number'
                        ? formatMoney(pt.secondaryValue, currency)
                        : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none' }}
          role="img"
          tabIndex={0}
          aria-label={`${title}. Use Left and Right arrow keys to inspect values.`}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentHex} stopOpacity="0.18" />
              <stop offset="100%" stopColor={accentHex} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={idx}>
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
                  {formatMoney(tick, currency, {
                    compact: maxVal >= 10000 && span >= 3000,
                    decimals: 0,
                  })}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill={`url(#${gradId})`} />

          {hasSecondary && (
            <path
              d={secondaryPath}
              fill="none"
              stroke="var(--text-3)"
              strokeWidth="1.75"
              strokeDasharray="4 4"
            />
          )}

          <path
            d={primaryPath}
            fill="none"
            stroke={accentHex}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active crosshair */}
          <line
            x1={getX(activeIdx)}
            y1={padTop}
            x2={getX(activeIdx)}
            y2={padTop + plotH}
            stroke="var(--hairline-strong)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <circle
            cx={getX(activeIdx)}
            cy={getY(activePoint.value)}
            r="5"
            fill="var(--surface)"
            stroke={accentHex}
            strokeWidth="2.5"
          />

          {/* X-axis sparse labels (skip intermediate ticks close to end edge) */}
          {points.map((pt, idx) => {
            const step = Math.max(2, Math.ceil(points.length / 5));
            const isEdge = idx === 0 || idx === points.length - 1;
            const farFromEdges = idx >= step && points.length - 1 - idx >= Math.ceil(step * 0.65);
            if (!isEdge && !(idx % step === 0 && farFromEdges)) return null;
            return (
              <text
                key={`${pt.label}-${idx}`}
                x={getX(idx)}
                y={height - 6}
                textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
                fill="var(--text-3)"
                fontSize="11"
                fontFamily="var(--mono)"
              >
                {pt.label}
              </text>
            );
          })}
        </svg>
      )}
    </div>
  );
};
