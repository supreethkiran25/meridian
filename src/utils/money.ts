/**
 * Fixed-Precision Monetary Arithmetic (Integer Paise: 1 INR = 100 paise)
 * Prevents IEEE-754 floating-point drift across balances, transfers, repayments, and reconciliation.
 */

export type Paise = number;

export function toPaise(rupees: number): Paise {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round((rupees + Number.EPSILON) * 100);
}

export function fromPaise(paise: Paise): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function roundMoney(amount: number): number {
  return fromPaise(toPaise(amount));
}

export function addMoney(a: number, b: number): number {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subMoney(a: number, b: number): number {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function sumMoney(values: number[]): number {
  let total = 0;
  for (const v of values) {
    total += toPaise(v);
  }
  return fromPaise(total);
}

export function mulMoney(amount: number, factor: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(factor)) return 0;
  return fromPaise(Math.round(toPaise(amount) * factor));
}

export function computeTradeValue(units: number, unitPrice: number): number {
  if (!Number.isFinite(units) || !Number.isFinite(unitPrice)) return 0;
  // Multiply units (4 decimal precision) by paise to avoid float rounding noise
  const scaledUnits = Math.round(units * 10000);
  const pricePaise = toPaise(unitPrice);
  return fromPaise(Math.round((scaledUnits * pricePaise) / 10000));
}
