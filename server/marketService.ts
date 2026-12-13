/**
 * Shared server-side market data handler used by both Vercel Serverless Functions (api/*.ts)
 * and Vite local development middleware. Never runs in the browser; keeps API secrets off-client.
 */

export interface ServerQuotePayload {
  symbol: string;
  name: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  source: 'alphavantage' | 'twelvedata' | 'amfi' | 'unavailable';
  latencyState: 'live' | 'delayed' | 'eod' | 'stale' | 'unavailable';
  disclaimer: string;
  updatedAt: number;
  history?: Array<{ label: string; price: number; timestamp: number }>;
}

interface AmfiNavEntry {
  schemeCode: string;
  schemeName: string;
  nav: number;
  date: string;
}

let amfiCache: { fetchedAt: number; map: Map<string, AmfiNavEntry> } | null = null;
const AMFI_TTL_MS = 60 * 60 * 1000; // 1 hour cache for daily EOD AMFI NAVs

async function getAmfiNavMap(): Promise<Map<string, AmfiNavEntry>> {
  if (amfiCache && Date.now() - amfiCache.fetchedAt < AMFI_TTL_MS) {
    return amfiCache.map;
  }

  const map = new Map<string, AmfiNavEntry>();
  try {
    const res = await fetch('https://portal.amfiindia.com/spages/NAVAll.txt', {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return map;
    const text = await res.text();
    const lines = text.split('\n');
    for (const line of lines) {
      // Format: Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date
      if (!line.includes(';')) continue;
      const parts = line.split(';');
      if (parts.length < 6) continue;
      const schemeCode = parts[0].trim();
      if (!/^\d+$/.test(schemeCode)) continue;
      const nav = parseFloat(parts[4].trim());
      if (!Number.isFinite(nav) || nav <= 0) continue;
      map.set(schemeCode, {
        schemeCode,
        schemeName: parts[3].trim(),
        nav: Number(nav.toFixed(4)),
        date: parts[5].trim(),
      });
    }
    amfiCache = { fetchedAt: Date.now(), map };
  } catch {
    // Return empty map if AMFI is unreachable
  }
  return map;
}

async function fetchTwelveDataQuote(
  symbol: string,
  apiKey: string
): Promise<ServerQuotePayload | null> {
  if (!apiKey) return null;
  const cleanSym = symbol.endsWith('.NS')
    ? `${symbol.replace('.NS', '')}:NSE`
    : symbol.endsWith('.BO')
    ? `${symbol.replace('.BO', '')}:BSE`
    : symbol;

  try {
    const res = await fetch(
      `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(cleanSym)}&apikey=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if (data.status === 'error' || !data.close) return null;

    const price = Number(parseFloat(String(data.close)).toFixed(2));
    const prevClose = Number(parseFloat(String(data.previous_close ?? data.close)).toFixed(2));
    const change = Number((price - prevClose).toFixed(2));
    const changePercent = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;

    return {
      symbol,
      name: String(data.name ?? symbol),
      price,
      previousClose: prevClose,
      change,
      changePercent,
      open: Number(parseFloat(String(data.open ?? price)).toFixed(2)),
      high: Number(parseFloat(String(data.high ?? price)).toFixed(2)),
      low: Number(parseFloat(String(data.low ?? price)).toFixed(2)),
      volume: parseInt(String(data.volume ?? '0'), 10) || 0,
      source: 'twelvedata',
      latencyState: 'delayed',
      disclaimer: 'Licensed Twelve Data feed (exchange delay rules apply).',
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

async function fetchAlphaVantageQuote(
  symbol: string,
  apiKey: string
): Promise<ServerQuotePayload | null> {
  if (!apiKey) return null;
  const avSymbol = symbol.replace('.NS', '.BSE');

  try {
    const res = await fetch(
      `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(avSymbol)}&apikey=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { 'Global Quote'?: Record<string, string> };
    const q = data['Global Quote'];
    if (!q || !q['05. price']) return null;

    const price = Number(parseFloat(q['05. price']).toFixed(2));
    const prevClose = Number(parseFloat(q['08. previous close'] ?? q['05. price']).toFixed(2));
    const change = Number(parseFloat(q['09. change'] ?? '0').toFixed(2));
    const pct = Number(parseFloat((q['10. change percent'] ?? '0').replace('%', '')).toFixed(2));

    return {
      symbol,
      name: symbol,
      price,
      previousClose: prevClose,
      change,
      changePercent: pct,
      open: Number(parseFloat(q['02. open'] ?? String(price)).toFixed(2)),
      high: Number(parseFloat(q['03. high'] ?? String(price)).toFixed(2)),
      low: Number(parseFloat(q['04. low'] ?? String(price)).toFixed(2)),
      volume: parseInt(q['06. volume'] ?? '0', 10) || 0,
      source: 'alphavantage',
      latencyState: 'eod',
      disclaimer: 'Licensed Alpha Vantage market data feed.',
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function resolveServerQuote(params: {
  symbol: string;
  schemeCode?: string;
  provider?: string;
  env: Record<string, string | undefined>;
}): Promise<ServerQuotePayload> {
  const symbol = params.symbol.trim().toUpperCase();
  const provider = params.provider ?? 'auto';
  const avKey = params.env.ALPHA_VANTAGE_API_KEY?.trim() ?? '';
  const tdKey = params.env.TWELVE_DATA_API_KEY?.trim() ?? '';

  if (params.schemeCode && (provider === 'auto' || provider === 'amfi')) {
    const amfiMap = await getAmfiNavMap();
    const entry = amfiMap.get(params.schemeCode.trim());
    if (entry) {
      return {
        symbol,
        name: entry.schemeName,
        price: entry.nav,
        previousClose: entry.nav,
        change: 0,
        changePercent: 0,
        open: entry.nav,
        high: entry.nav,
        low: entry.nav,
        volume: 0,
        source: 'amfi',
        latencyState: 'eod',
        disclaimer: `Official AMFI India daily EOD NAV (${entry.date}).`,
        updatedAt: Date.now(),
      };
    }
  }

  if ((provider === 'auto' || provider === 'twelvedata') && tdKey) {
    const td = await fetchTwelveDataQuote(symbol, tdKey);
    if (td) return td;
  }

  if ((provider === 'auto' || provider === 'alphavantage') && avKey) {
    const av = await fetchAlphaVantageQuote(symbol, avKey);
    if (av) return av;
  }

  return {
    symbol,
    name: symbol,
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
      params.schemeCode
        ? 'AMFI NAV feed unavailable right now.'
        : 'Licensed equity market feed not configured (set ALPHA_VANTAGE_API_KEY or TWELVE_DATA_API_KEY on server).',
    updatedAt: Date.now(),
  };
}

export async function resolveServerHistory(params: {
  symbol: string;
  range: string;
  env: Record<string, string | undefined>;
}): Promise<{ history: Array<{ label: string; price: number; timestamp: number }>; source: string }> {
  const symbol = params.symbol.trim().toUpperCase();
  const avKey = params.env.ALPHA_VANTAGE_API_KEY?.trim() ?? '';
  const tdKey = params.env.TWELVE_DATA_API_KEY?.trim() ?? '';

  if (tdKey) {
    const cleanSym = symbol.endsWith('.NS') ? `${symbol.replace('.NS', '')}:NSE` : symbol;
    try {
      const res = await fetch(
        `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(cleanSym)}&interval=1day&outputsize=30&apikey=${encodeURIComponent(tdKey)}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (res.ok) {
        const json = (await res.json()) as { values?: Array<{ datetime: string; close: string }> };
        if (Array.isArray(json.values) && json.values.length > 0) {
          const history = json.values
            .slice()
            .reverse()
            .map((v) => {
              const ts = new Date(v.datetime).getTime();
              return {
                label: new Date(ts).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
                price: Number(parseFloat(v.close).toFixed(2)),
                timestamp: ts,
              };
            });
          return { history, source: 'twelvedata' };
        }
      }
    } catch {
      // Fall through
    }
  }

  if (avKey) {
    const avSymbol = symbol.replace('.NS', '.BSE');
    try {
      const res = await fetch(
        `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(avSymbol)}&outputsize=compact&apikey=${encodeURIComponent(avKey)}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          'Time Series (Daily)'?: Record<string, Record<string, string>>;
        };
        const series = json['Time Series (Daily)'];
        if (series) {
          const history = Object.entries(series)
            .slice(0, 30)
            .reverse()
            .map(([dateStr, ohlc]) => {
              const ts = new Date(dateStr).getTime();
              return {
                label: new Date(ts).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
                price: Number(parseFloat(ohlc['4. close']).toFixed(2)),
                timestamp: ts,
              };
            });
          return { history, source: 'alphavantage' };
        }
      }
    } catch {
      // Fall through
    }
  }

  return { history: [], source: 'unavailable' };
}
