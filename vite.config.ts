import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveServerHistory, resolveServerQuote } from './server/marketService.ts';

function meridianServerApiPlugin(env: Record<string, string | undefined>): Plugin {
  return {
    name: 'meridian-server-api',
    configureServer(server) {
      server.middlewares.use('/api/health', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: true,
            service: 'meridian-dev-api',
            amfiEnabled: true,
            twelveDataConfigured: Boolean(env.TWELVE_DATA_API_KEY),
            alphaVantageConfigured: Boolean(env.ALPHA_VANTAGE_API_KEY),
            timestamp: new Date().toISOString(),
          })
        );
      });

      server.middlewares.use('/api/quotes', async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const symbol = url.searchParams.get('symbol') || '';
        const schemeCode = url.searchParams.get('schemeCode') || undefined;
        const provider = url.searchParams.get('provider') || 'auto';

        if (!symbol.trim()) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing required symbol query parameter.' }));
          return;
        }

        const payload = await resolveServerQuote({
          symbol,
          schemeCode,
          provider,
          env,
        });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(payload));
      });

      server.middlewares.use('/api/history', async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const symbol = url.searchParams.get('symbol') || '';
        const range = url.searchParams.get('range') || '1M';

        if (!symbol.trim()) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Missing required symbol query parameter.' }));
          return;
        }

        const payload = await resolveServerHistory({ symbol, range, env });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(payload));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), meridianServerApiPlugin(env)],
    server: {
      port: 5173,
    },
  };
});
