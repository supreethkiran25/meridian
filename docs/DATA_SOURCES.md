# Market Data Sources & Regulatory Boundaries

## Market Data Architecture

Meridian eliminates client-side unauthenticated scraping proxies (`query1.finance.yahoo.com`, browser-exposed keys) and routes quote/history requests through `/api/quotes` and `/api/history`:

| Asset Class | Upstream Source | Latency State | Requirements |
|---|---|---|---|
| Indian Mutual Funds (`.MF`) | Official AMFI `NAVAll.txt` feed (`https://www.amfiindia.com/spages/NAVAll.txt`) | `eod` | No private key required; daily EOD NAVs |
| NSE / BSE / Global Equities | `TWELVE_DATA_API_KEY` or `ALPHA_VANTAGE_API_KEY` | `live` or `delayed` | Server-side licensed API key required |
| Cache Fallback (upstream timeout) | Previous last-known server/client quote | `stale` | Clearly stamped with age badge |
| Unconfigured / Error in Real Mode | No upstream feed available | `unavailable` | Never replaced with synthetic prices |

## Regulated Features Behind Feature Flags

In `src/config/featureFlags.ts`:
- `accountAggregator: false` — Requires RBI NBFC-AA TSP partnership, FIU onboarding, and AA consent artefacts.
- `brokerOrderExecution: false` — Requires registered broker API partnership (e.g., Zerodha Kite Connect / Upstox commercial license).

Neither flag is exposed as an active transaction rail until licensing and compliance sign-off are verified.
