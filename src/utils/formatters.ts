import type { CurrencyCode } from '../types/finance';

const CURRENCY_CONFIG: Record<CurrencyCode, { locale: string; rateFromINR: number; symbol: string }> = {
  INR: { locale: 'en-IN', rateFromINR: 1, symbol: '₹' },
  USD: { locale: 'en-US', rateFromINR: 1 / 85, symbol: '$' },
  EUR: { locale: 'de-DE', rateFromINR: 1 / 92, symbol: '€' },
  GBP: { locale: 'en-GB', rateFromINR: 1 / 107, symbol: '£' },
};

export function convertFromINR(amountINR: number, currency: CurrencyCode): number {
  return amountINR * CURRENCY_CONFIG[currency].rateFromINR;
}

export function convertToINR(amountInCurrency: number, currency: CurrencyCode): number {
  return amountInCurrency / CURRENCY_CONFIG[currency].rateFromINR;
}

export function formatMoney(
  amountINR: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; decimals?: number; signed?: boolean }
): string {
  const converted = convertFromINR(amountINR, currency);
  const { compact = false, decimals = 2, signed = false } = options ?? {};
  const absVal = Math.abs(converted);
  const sign = converted < 0 ? '-' : signed && converted > 0 ? '+' : '';

  if (compact && absVal >= 1000) {
    if (currency === 'INR') {
      if (absVal >= 1_00_00_000) {
        return `${sign}₹${(absVal / 1_00_00_000).toFixed(2)}Cr`;
      }
      if (absVal >= 1_00_000) {
        return `${sign}₹${(absVal / 1_00_000).toFixed(2)}L`;
      }
      return `${sign}₹${(absVal / 1000).toFixed(1)}K`;
    }

    const formatted = new Intl.NumberFormat(CURRENCY_CONFIG[currency].locale, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(absVal);
    return `${sign}${formatted}`;
  }

  const formatted = new Intl.NumberFormat(CURRENCY_CONFIG[currency].locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absVal);

  return `${sign}${formatted}`;
}

export function maskSensitiveAmount(formatted: string, privacyMode: boolean): string {
  if (!privacyMode) return formatted;
  const prefixMatch = formatted.match(/^[+-]?[₹$€£]/);
  return `${prefixMatch ? prefixMatch[0] : '₹'} •••••`;
}

export function formatSignedPercent(value: number, decimals = 2): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatShares(shares: number): string {
  if (Number.isInteger(shares)) return shares.toLocaleString('en-IN');
  return shares.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function daysUntilDate(isoDate: string, referenceDate = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return 999;
  const target = new Date(y, m - 1, d);
  const ref = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}
