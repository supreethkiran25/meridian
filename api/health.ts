interface VercelReq {
  method?: string;
}
interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
}

export default function handler(_req: VercelReq, res: VercelRes) {
  res.status(200).json({
    ok: true,
    service: 'meridian-api',
    amfiEnabled: true,
    twelveDataConfigured: Boolean(process.env.TWELVE_DATA_API_KEY),
    alphaVantageConfigured: Boolean(process.env.ALPHA_VANTAGE_API_KEY),
    timestamp: new Date().toISOString(),
  });
}
