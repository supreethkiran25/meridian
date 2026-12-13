/**
 * Feature Flags & Regulatory / Commercial Integration Gates
 * Integrations requiring RBI Account Aggregator licensing or commercial broker API approval
 * remain strictly disabled until provider credentials & regulatory eligibility are verified.
 */

const env = (import.meta as { env?: Record<string, string | undefined> }).env;

export interface FeatureFlags {
  /** RBI / Sahamati Account Aggregator live bank sync — requires FIP/AA registration */
  accountAggregator: boolean;
  /** Live broker order placement (Zerodha Kite / Upstox) — requires SEBI/exchange approval */
  brokerOrderExecution: boolean;
  /** Official AMFI daily EOD Mutual Fund NAV feed */
  amfiEodNav: boolean;
  /** Server-side licensed equity quote API (/api/quotes) */
  serverMarketProxy: boolean;
  /** Restricted admin diagnostics route */
  adminConsole: boolean;
}

export const FEATURE_FLAGS: FeatureFlags = {
  accountAggregator: env?.VITE_ENABLE_ACCOUNT_AGGREGATOR === 'true' ? false : false, // Locked disabled until regulatory approval
  brokerOrderExecution: false, // Locked disabled — Meridian is read/analytics only, never executes live trades
  amfiEodNav: env?.VITE_DISABLE_AMFI !== 'true',
  serverMarketProxy: env?.VITE_DISABLE_MARKET_PROXY !== 'true',
  adminConsole: true,
};

export const APP_ENV = (env?.VITE_APP_ENV as 'development' | 'staging' | 'production' | undefined) ?? 'development';
