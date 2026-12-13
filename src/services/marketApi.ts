import type {
  AccountMode,
  MarketProviderMode,
  PricePoint,
  StockQuote,
} from '../types/finance.ts';

export type ChartRange = '1D' | '1W' | '1M' | '3M' | '1Y';

export interface KnownSymbolInfo {
  symbol: string;
  name: string;
  sector: string;
  schemeCode?: string;
}

/**
 * Autocomplete directory of NSE/BSE & AMFI Mutual Fund symbols (metadata only).
 */
export const KNOWN_SYMBOLS: KnownSymbolInfo[] = [
  { symbol: 'NIFTYBEES.NS', name: 'Nippon India ETF Nifty 50 BeES', sector: 'Index ETF' },
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries Ltd', sector: 'Energy & Retail' },
  { symbol: 'TCS.NS', name: 'Tata Consultancy Services Ltd', sector: 'IT Services' },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank Ltd', sector: 'Banking' },
  { symbol: 'INFY.NS', name: 'Infosys Ltd', sector: 'IT Services' },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank Ltd', sector: 'Banking' },
  { symbol: 'MARUTI.NS', name: 'Maruti Suzuki India Ltd', sector: 'Automotive' },
  { symbol: 'ITC.NS', name: 'ITC Ltd', sector: 'FMCG' },
  { symbol: 'SBIN.NS', name: 'State Bank of India', sector: 'Banking' },
  { symbol: 'GOLDBEES.NS', name: 'Nippon India ETF Gold BeES', sector: 'Gold' },
  { symbol: 'LIQUIDBEES.NS', name: 'Nippon India ETF Liquid BeES', sector: 'Fixed Income' },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel Ltd', sector: 'Telecom' },
  { symbol: 'LT.NS', name: 'Larsen & Toubro Ltd', sector: 'Infrastructure' },
  { symbol: 'WIPRO.NS', name: 'Wipro Ltd', sector: 'IT Services' },
  { symbol: 'BAJFINANCE.NS', name: 'Bajaj Finance Ltd', sector: 'Financials' },
  { symbol: 'PPFCF.MF', name: 'Parag Parikh Flexi Cap Fund Direct Growth', sector: 'Flexi Cap MF', schemeCode: '122639' },
  { symbol: 'UTIN50.MF', name: 'UTI Nifty 50 Index Fund Direct Growth', sector: 'Index MF', schemeCode: '120716' },
  { symbol: 'HDFCMID.MF', name: 'HDFC Mid-Cap Opportunities Fund Direct', sector: 'Mid Cap MF', schemeCode: '118989' },
];

/**
 * Illustrative baseline prices used ONLY inside the explicit password-free Demo Sandbox.
 * Real accounts never touch this map.
 */
const DEMO_SANDBOX_PRICES: Record<string, { price: number; prevClose: number }> = {
  'NIFTYBEES.NS': { price: 274.85, prevClose: 272.9 },
  'RELIANCE.NS': { price: 1318.4, prevClose: 1304.2 },
  'TCS.NS': { price: 2646.6, prevClose: 2630.0 },
  'HDFCBANK.NS': { price: 867.65, prevClose: 861.5 },
  'PPFCF.MF': { price: 88.42, prevClose: 88.1 },
  'GOLDBEES.NS': { price: 66.4, prevClose: 65.95 },
};

export function normalizeIndianSymbol(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return upper;
  if (upper.includes('.') || upper.startsWith('^') || upper.includes('-')) return upper;
  if (KNOWN_SYMBOLS.some((k) => k.symbol === `${upper}.NS`)) return `${upper}.NS`;
  if (KNOWN_SYMBOLS.some((k) => k.symbol === `${upper}.MF`)) return `${upper}.MF`;
  return upper;
}

export function buildUnavailableQuote(
  symbol: string,
  previousQuote?: StockQuote,
  customName?: string,
  disclaimer?: string
): StockQuote {
  const upper = normalizeIndianSymbol(symbol);
  if (previousQuote && previousQuote.source !== 'unavailable' && previousQuote.source !== 'demo_sample') {
    return {
      ...previousQuote,
      latencyState: 'stale',
      disclaimer: disclaimer ?? 'Showing last verified quote (live refresh unavailable).',
    };
  }
  const meta = KNOWN_SYMBOLS.find((k) => k.symbol === upper);
  return {
    symbol: upper,
    name: customName ?? previousQuote?.name ?? meta?.name ?? upper,
    price: 0,
    previousClose: 0,
    change: 0,
    changePercent: 0,
    open: 0,
    high: 0,
    low: 0,
    volume: 0,
    source: 'unavailable',
    latencyState: 'unavailable',
    disclaimer:
      disclaimer ??
      'Market feed unavailable. Configure licensed server keys (TWELVE_DATA_API_KEY / ALPHA_VANTAGE_API_KEY) for equities.',
    updatedAt: Date.now(),
    sparkline: [],
  };
}

export function buildDemoSandboxQuote(symbol: string, customName?: string): StockQuote {
  const upper = normalizeIndianSymbol(symbol);
  const meta = KNOWN_SYMBOLS.find((k) => k.symbol === upper);
  const base = DEMO_SANDBOX_PRICES[upper];
  if (!base) {
    return buildUnavailableQuote(upper, undefined, customName, 'No demo reference price for this ticker.');
  }
  const change = Number((base.price - base.prevClose).toFixed(2));
  const changePercent = Number(((change / base.prevClose) * 100).toFixed(2));
  return {
    symbol: upper,
    name: customName ?? meta?.name ?? upper,
    price: base.price,
    previousClose: base.prevClose,
    change,
    changePercent,
    open: base.prevClose,
    high: base.price,
    low: base.prevClose,
    volume: 0,
    source: 'demo_sample',
    latencyState: 'delayed',
    disclaimer: 'Demo Sandbox illustrative price — never used on real accounts.',
    updatedAt: Date.now(),
    sparkline: [base.prevClose, base.price],
  };
}

export async function fetchQuote(
  symbol: string,
  options: {
    provider: MarketProviderMode;
    accountMode: AccountMode;
    schemeCode?: string;
    previousQuote?: StockQuote;
  }
): Promise<StockQuote> {
  const { provider, accountMode, schemeCode, previousQuote } = options;
  const normalized = normalizeIndianSymbol(symbol);
  const resolvedScheme =
    schemeCode ?? KNOWN_SYMBOLS.find((k) => k.symbol === normalized)?.schemeCode;

  if (accountMode === 'demo') {
    return buildDemoSandboxQuote(normalized, previousQuote?.name);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const params = new URLSearchParams({ symbol: normalized, provider });
    if (resolvedScheme) params.set('schemeCode', resolvedScheme);

    const res = await fetch(`/api/quotes?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      return buildUnavailableQuote(normalized, previousQuote);
    }

    const data = (await res.json()) as Partial<StockQuote>;
    if (!data || data.source === 'unavailable' || !data.price || data.price <= 0) {
      return buildUnavailableQuote(normalized, previousQuote, data?.name, data?.disclaimer);
    }

    return {
      symbol: normalized,
      name: data.name ?? KNOWN_SYMBOLS.find((k) => k.symbol === normalized)?.name ?? normalized,
      price: Number(data.price),
      previousClose: Number(data.previousClose ?? data.price),
      change: Number(data.change ?? 0),
      changePercent: Number(data.changePercent ?? 0),
      open: Number(data.open ?? data.price),
      high: Number(data.high ?? data.price),
      low: Number(data.low ?? data.price),
      volume: Number(data.volume ?? 0),
      source: data.source ?? 'unavailable',
      latencyState: data.latencyState ?? 'delayed',
      disclaimer: data.disclaimer,
      updatedAt: data.updatedAt ?? Date.now(),
      sparkline: [Number(data.previousClose ?? data.price), Number(data.price)],
    };
  } catch {
    return buildUnavailableQuote(normalized, previousQuote);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchStockHistory(
  symbol: string,
  range: ChartRange,
  options: {
    accountMode: AccountMode;
    schemeCode?: string;
  }
): Promise<{ history: PricePoint[]; source: string }> {
  const { accountMode, schemeCode } = options;
  const normalized = normalizeIndianSymbol(symbol);

  if (accountMode === 'demo') {
    const base = DEMO_SANDBOX_PRICES[normalized];
    if (!base) return { history: [], source: 'unavailable' };
    const now = Date.now();
    return {
      source: 'demo_sample',
      history: [
        { label: 'Prior', price: base.prevClose, timestamp: now - 86400000 },
        { label: 'Sample', price: base.price, timestamp: now },
      ],
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);

  try {
    const params = new URLSearchParams({ symbol: normalized, range });
    if (schemeCode) params.set('schemeCode', schemeCode);

    const res = await fetch(`/api/history?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return { history: [], source: 'unavailable' };
    const json = (await res.json()) as { history?: PricePoint[]; source?: string };
    return {
      history: Array.isArray(json.history) ? json.history : [],
      source: json.source ?? 'unavailable',
    };
  } catch {
    return { history: [], source: 'unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}
