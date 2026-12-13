import { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from '../types/finance.ts';

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/login',
  '/reset-password',
  '/privacy',
  '/terms',
  '/admin',
  '/app/overview',
  '/app/inbox',
  '/app/transactions',
  '/app/accounts',
  '/app/money-plan',
  '/app/budgets',
  '/app/investments',
  '/app/goals',
  '/app/planner',
  '/app/calendar',
  '/app/reports',
  '/app/automations',
  '/app/settings',
]);

export function parseRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (VALID_ROUTES.has(clean as AppRoute)) return clean as AppRoute;
  if (clean.startsWith('/app')) return '/app/overview';
  return '/';
}

export function useAppRouter() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : '/'
  );

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    if (typeof window !== 'undefined' && window.location.pathname !== next) {
      window.history.pushState({}, '', next);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setRoute(next);
  }, []);

  return { route, navigate };
}
