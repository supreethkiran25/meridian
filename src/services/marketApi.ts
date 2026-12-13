import type {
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
 * Autocomplete directory of NSE/BSE & AMFI Mutual Fund symbols (metadata only — zero hardcoded prices).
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
  customName?: string
): StockQuote {
  const upper = normalizeIndianSymbol(symbol);
  if (previousQuote && previousQuote.source !== 'unavailable') {
    return { ...previousQuote, stale: true };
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
    stale: true,
    updatedAt: Date.now(),
    sparkline: [],
  };
}

interface MfApiResponse {
  meta?: { scheme_name?: string; scheme_code?: number };
  data?: Array<{ date: string; nav: string }>;
}

async function fetchMfApiNav(
  symbol: string,
  schemeCode: string,
  signal?: AbortSignal
): Promise<{ quote: StockQuote; history: PricePoint[] } | null> {
  try {
    const res = await fetch(`/api/mfapi/mf/${encodeURIComponent(schemeCode)}`, { signal });
    if (!res.ok) return null;
    const json = (await res.json()) as MfApiResponse;
    const rows = json.data ?? [];
    if (rows.length < 2) return null;

    const latestNav = Number(parseFloat(rows[0].nav).toFixed(2));
    const prevNav = Number(parseFloat(rows[1].nav).toFixed(2));
    if (!Number.isFinite(latestNav) || latestNav <= 0) return null;

    const change = Number((latestNav - prevNav).toFixed(2));
    const changePercent = prevNav > 0 ? Number(((change / prevNav) * 100).toFixed(2)) : 0;

    const slice = rows.slice(0, 30).reverse();
    const history: PricePoint[] = slice.map((r) => {
      const [dd, mm, yyyy] = r.date.split('-').map(Number);
      const dt = new Date(yyyy, (mm || 1) - 1, dd || 1);
      return {
        label: dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        price: Number(parseFloat(r.nav).toFixed(2)),
        timestamp: dt.getTime(),
      };
    });

    const meta = KNOWN_SYMBOLS.find((k) => k.symbol === symbol);
    const quote: StockQuote = {
      symbol,
      name: json.meta?.scheme_name ?? meta?.name ?? symbol,
      price: latestNav,
      previousClose: prevNav,
      change,
      changePercent,
      open: prevNav,
      high: Math.max(...history.map((h) => h.price)),
      low: Math.min(...history.map((h) => h.price)),
      volume: 0,
      source: 'mfapi',
      stale: false,
      updatedAt: Date.now(),
      sparkline: history.map((h) => h.price),
    };

    return { quote, history };
  } catch {
    return null;
  }
}

interface YahooChartResult {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketVolume?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
  };
}

const YAHOO_RANGE_MAP: Record<ChartRange, { range: string; interval: string }> = {
  '1D': { range: '1d', interval: '15m' },
  '1W': { range: '5d', interval: '1h' },
  '1M': { range: '1mo', interval: '1d' },
  '3M': { range: '3mo', interval: '1d' },
  '1Y': { range: '1y', interval: '1wk' },
};

const YAHOO_UNAVAILABLE_SYMBOLS = new Set<string>();

async function fetchYahooChart(
  symbol: string,
  range: ChartRange,
  signal?: AbortSignal
): Promise<{ quote: StockQuote; history: PricePoint[] } | null> {
  const normalized = normalizeIndianSymbol(symbol);
  if (YAHOO_UNAVAILABLE_SYMBOLS.has(normalized)) return null;
  const { range: yRange, interval } = YAHOO_RANGE_MAP[range];
  const url = `/api/yahoo/v8/finance/chart/${encodeURIComponent(normalized)}?range=${yRange}&interval=${interval}`;

  try {
    const res = await fetch(url, { signal });
    if (res.status === 404) {
      YAHOO_UNAVAILABLE_SYMBOLS.add(normalized);
      return null;
    }
    if (!res.ok) return null;
    const json = (await res.json()) as YahooChartResult;
    const item = json.chart?.result?.[0];
    const meta = item?.meta;
    if (!meta || typeof meta.regularMarketPrice !== 'number') return null;

    const closes = item.indicators?.quote?.[0]?.close ?? [];
    const opens = item.indicators?.quote?.[0]?.open ?? [];
    const timestamps = item.timestamp ?? [];

    const history: PricePoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c !== 'number' || !Number.isFinite(c)) continue;
      const ts = timestamps[i] * 1000;
      const dt = new Date(ts);
      const label =
        range === '1D'
          ? dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
          : dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      history.push({ label, price: Number(c.toFixed(2)), timestamp: ts });
    }

    const price = Number(meta.regularMarketPrice.toFixed(2));
    const prevClose = Number((meta.previousClose ?? meta.chartPreviousClose ?? price).toFixed(2));
    const change = Number((price - prevClose).toFixed(2));
    const changePercent = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

    const validCloses = closes.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const firstOpen = opens.find((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const catalogMeta = KNOWN_SYMBOLS.find((k) => k.symbol === normalized);

    const quote: StockQuote = {
      symbol: normalized,
      name: meta.shortName ?? meta.longName ?? catalogMeta?.name ?? normalized,
      price,
      previousClose: prevClose,
      change,
      changePercent,
      open: Number((firstOpen ?? prevClose).toFixed(2)),
      high: Number((meta.regularMarketDayHigh ?? Math.max(...validCloses, price)).toFixed(2)),
      low: Number((meta.regularMarketDayLow ?? Math.min(...validCloses, price)).toFixed(2)),
      volume: meta.regularMarketVolume ?? 0,
      source: 'yahoo',
      stale: false,
      updatedAt: Date.now(),
      sparkline: validCloses.slice(-24),
    };

    return { quote, history };
  } catch {
    return null;
  }
}

interface AlphaVantageGlobalQuote {
  'Global Quote'?: {
    '01. symbol'?: string;
    '02. open'?: string;
    '03. high'?: string;
    '04. low'?: string;
    '05. price'?: string;
    '06. volume'?: string;
    '08. previous close'?: string;
    '09. change'?: string;
    '10. change percent'?: string;
  };
}

async function fetchAlphaVantageQuote(
  symbol: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<StockQuote | null> {
  if (!apiKey.trim()) return null;
  const normalized = normalizeIndianSymbol(symbol);
  const avSymbol = normalized.replace('.NS', '.BSE');
  const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(
    avSymbol
  )}&apikey=${encodeURIComponent(apiKey.trim())}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as AlphaVantageGlobalQuote;
    const q = data['Global Quote'];
    if (!q || !q['05. price']) return null;

    const price = Number(parseFloat(q['05. price']).toFixed(2));
    const prevClose = Number(parseFloat(q['08. previous close'] ?? q['05. price']).toFixed(2));
    const change = Number(parseFloat(q['09. change'] ?? '0').toFixed(2));
    const pctStr = (q['10. change percent'] ?? '0').replace('%', '');
    const changePercent = Number(parseFloat(pctStr).toFixed(2));
    const catalogMeta = KNOWN_SYMBOLS.find((k) => k.symbol === normalized);

    return {
      symbol: normalized,
      name: catalogMeta?.name ?? normalized,
      price,
      previousClose: prevClose,
      change,
      changePercent,
      open: Number(parseFloat(q['02. open'] ?? String(price)).toFixed(2)),
      high: Number(parseFloat(q['03. high'] ?? String(price)).toFixed(2)),
      low: Number(parseFloat(q['04. low'] ?? String(price)).toFixed(2)),
      volume: parseInt(q['06. volume'] ?? '0', 10) || 0,
      source: 'alphavantage',
      stale: false,
      updatedAt: Date.now(),
      sparkline: [prevClose, price],
    };
  } catch {
    return null;
  }
}

/**
 * Fetches live quote strictly from real market data providers (Yahoo Finance, AMFI MFAPI, Alpha Vantage).
 * Never synthesizes or simulates prices.
 */
export async function fetchQuote(
  symbol: string,
  options: {
    provider: MarketProviderMode;
    alphaVantageKey: string;
    schemeCode?: string;
    previousQuote?: StockQuote;
  }
): Promise<StockQuote> {
  const { provider, alphaVantageKey, schemeCode, previousQuote } = options;
  const normalized = normalizeIndianSymbol(symbol);
  const resolvedScheme =
    schemeCode ?? KNOWN_SYMBOLS.find((k) => k.symbol === normalized)?.schemeCode;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);

  try {
    if (resolvedScheme) {
      const mf = await fetchMfApiNav(normalized, resolvedScheme, controller.signal);
      if (mf) return mf.quote;
    }

    if ((provider === 'yahoo' || provider === 'auto') && !normalized.endsWith('.MF')) {
      const yahoo = await fetchYahooChart(normalized, '1D', controller.signal);
      if (yahoo) return yahoo.quote;
    }

    if ((provider === 'alphavantage' || provider === 'auto') && alphaVantageKey.trim()) {
      const av = await fetchAlphaVantageQuote(normalized, alphaVantageKey, controller.signal);
      if (av) return av;
    }
  } finally {
    clearTimeout(timeout);
  }

  return buildUnavailableQuote(normalized, previousQuote);
}

export async function fetchStockHistory(
  symbol: string,
  range: ChartRange,
  options: {
    provider: MarketProviderMode;
    schemeCode?: string;
  }
): Promise<{ history: PricePoint[]; quote?: StockQuote }> {
  const { provider, schemeCode } = options;
  const normalized = normalizeIndianSymbol(symbol);
  const resolvedScheme =
    schemeCode ?? KNOWN_SYMBOLS.find((k) => k.symbol === normalized)?.schemeCode;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);

  try {
    if (resolvedScheme) {
      const mf = await fetchMfApiNav(normalized, resolvedScheme, controller.signal);
      if (mf && mf.history.length >= 2) {
        return { history: mf.history, quote: mf.quote };
      }
    }

    if ((provider === 'yahoo' || provider === 'auto') && !normalized.endsWith('.MF')) {
      const yahoo = await fetchYahooChart(normalized, range, controller.signal);
      if (yahoo && yahoo.history.length >= 2) {
        return { history: yahoo.history, quote: yahoo.quote };
      }
    }
  } finally {
    clearTimeout(timeout);
  }

  return { history: [] };
}
