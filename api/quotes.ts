interface VercelReq {
  query?: Record<string, string | string[] | undefined>;
}
interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, val: string) => void;
  json: (body: unknown) => void;
}

const AMFI_NAV_URL = 'https://www.amfiindia.com/spages/NAVAll.txt';

async function fetchAmfiNav(schemeCode: string, symbol: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(AMFI_NAV_URL, { signal: controller.signal });
    if (!res.ok) return null;
    const text = await res.text();
    const prefix = `${schemeCode};`;
    for (const line of text.split('\n')) {
      if (!line.startsWith(prefix)) continue;
      const parts = line.split(';');
      const nav = parseFloat(parts[4] ?? '');
      if (!Number.isFinite(nav) || nav <= 0) return null;
      return {
        symbol,
        name: (parts[3] ?? symbol).trim(),
        price: nav,
        previousClose: nav,
        change: 0,
        changePercent: 0,
        open: nav,
        high: nav,
        low: nav,
        volume: 0,
        source: 'amfi-eod',
        latencyState: 'eod',
        updatedAt: Date.now(),
        sparkline: [nav, nav],
        disclaimer: 'Official AMFI daily end-of-day NAV',
      };
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const rawSym = req.query?.symbol;
  const symbol = (Array.isArray(rawSym) ? rawSym[0] : rawSym)?.trim().toUpperCase();
  if (!symbol) {
    res.status(400).json({ error: 'Missing required symbol query parameter.' });
    return;
  }

  const rawScheme = req.query?.schemeCode;
  const schemeCode = (Array.isArray(rawScheme) ? rawScheme[0] : rawScheme)?.trim();

  try {
    if ((symbol.endsWith('.MF') || schemeCode) && schemeCode) {
      const amfi = await fetchAmfiNav(schemeCode, symbol);
      if (amfi) {
        res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
        res.status(200).json(amfi);
        return;
      }
    }

    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    res.status(200).json({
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
      updatedAt: Date.now(),
      sparkline: [],
      disclaimer: 'Live equity feed requires server-side TWELVE_DATA_API_KEY or ALPHA_VANTAGE_API_KEY.',
    });
  } catch {
    res.status(502).json({
      symbol,
      source: 'unavailable',
      latencyState: 'unavailable',
      error: 'Market data upstream error',
    });
  }
}
