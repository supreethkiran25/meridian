import { resolveServerQuote } from '../server/marketService.ts';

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

  const rawScheme = req.query?.schemeCode;
  const schemeCode = Array.isArray(rawScheme) ? rawScheme[0] : rawScheme;
  const rawProvider = req.query?.provider;
  const provider = Array.isArray(rawProvider) ? rawProvider[0] : rawProvider;

  const payload = await resolveServerQuote({
    symbol,
    schemeCode,
    provider,
    env: process.env,
  });

  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.status(200).json(payload);
}
