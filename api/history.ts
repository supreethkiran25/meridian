import { resolveServerHistory } from '../server/marketService';

interface VercelReq {
  query?: Record<string, string | string[] | undefined>;
}
interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, val: string) => void;
  json: (body: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const rawSym = req.query?.symbol;
  const symbol = Array.isArray(rawSym) ? rawSym[0] : rawSym;
  if (!symbol || !symbol.trim()) {
    res.status(400).json({ error: 'Missing required symbol query parameter.' });
    return;
  }

  const rawRange = req.query?.range;
  const range = (Array.isArray(rawRange) ? rawRange[0] : rawRange) ?? '1M';

  try {
    const payload = await resolveServerHistory({
      symbol,
      range,
      env: process.env,
    });

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(payload);
  } catch {
    res.status(502).json({
      symbol: symbol.trim().toUpperCase(),
      source: 'unavailable',
      points: [],
      error: 'Market history upstream error',
    });
  }
}
