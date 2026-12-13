import { useDialogFocus } from './ui/useDialogFocus';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Plus,
  Search,
  Shield,
  Moon,
  Upload,
} from 'lucide-react';
import type {
  AppRoute,
  FinancialAccount,
  FinancialGoal,
  Holding,
  Transaction,
} from '../types/finance';
import { formatMoney } from '../utils/formatters';

interface CommandPaletteProps {
  pages: Array<{ route: AppRoute; label: string; hint: string; keywords: string }>;
  open: boolean;
  onClose: () => void;
  accounts: FinancialAccount[];
  transactions: Transaction[];
  holdings: Holding[];
  goals: FinancialGoal[];
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  privacyMode: boolean;
  onNavigate: (route: AppRoute) => void;
  onAction: (action: 'new_tx' | 'import_csv' | 'new_account' | 'toggle_privacy' | 'toggle_theme') => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  pages,
  open,
  onClose,
  accounts,
  transactions,
  holdings,
  goals,
  currency,
  privacyMode,
  onNavigate,
  onAction,
}) => {
  const [query, setQuery] = useState('');
  const card = useDialogFocus(open, onClose);
  useEffect(() => { if (!open) setQuery(''); }, [open]);
  const q = query.trim().toLowerCase();
  const matches = (text: string) => q.split(/\s+/).every(word => text.toLowerCase().includes(word));
  const matchedRoutes = pages.filter(r => matches([r.label, r.hint, r.keywords].join(' ')));
  const actions = [
    { id: 'new_tx', label: 'Add transaction', tags: 'new expense income salary rent payment transfer', Icon: Plus },
    { id: 'import_csv', label: 'Import CSV', tags: 'upload bank statement', Icon: Upload },
    { id: 'new_account', label: 'Add account', tags: 'new bank card wallet loan', Icon: Compass },
    { id: 'toggle_privacy', label: privacyMode ? 'Show amounts' : 'Hide amounts', tags: 'privacy mask balances', Icon: Shield },
    { id: 'toggle_theme', label: 'Switch theme', tags: 'light dark mode', Icon: Moon },
  ] as const;
  const matchedActions = actions.filter(a => matches(a.label + ' ' + a.tags));

  const matchedAccounts = useMemo(
    () =>
      q
        ? accounts.filter(
            (a) =>
              a.name.toLowerCase().includes(q) ||
              a.institution.toLowerCase().includes(q) ||
              a.mask.includes(q)
          ).slice(0, 4)
        : [],
    [accounts, q]
  );

  const matchedTxs = useMemo(
    () =>
      q
        ? transactions
            .filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                t.category.toLowerCase().includes(q)
            )
            .slice(0, 5)
        : [],
    [transactions, q]
  );

  const matchedHoldings = useMemo(
    () =>
      q
        ? holdings
            .filter(
              (h) =>
                h.symbol.toLowerCase().includes(q) ||
                h.name.toLowerCase().includes(q)
            )
            .slice(0, 4)
        : [],
    [holdings, q]
  );

  const matchedGoals = useMemo(
    () => (q ? goals.filter((g) => g.title.toLowerCase().includes(q)).slice(0, 3) : []),
    [goals, q]
  );

  return (
    <div
      className={`overlay-scrim ${open ? 'open' : ''}`}
      role={open ? 'dialog' : undefined}
      aria-modal={open ? 'true' : undefined}
      aria-label={open ? 'Command palette and universal search' : undefined}
      inert={!open ? true : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card search-card" ref={card}
        style={{ maxWidth: 560, padding: 0, overflow: 'hidden' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderBottom: '1px solid var(--hairline)',
          }}
        >
          <Search size={17} color="var(--text-3)" aria-hidden="true" />
          <input
            aria-label="Search pages, actions and records"
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              const first = card.current?.querySelector<HTMLButtonElement>('.search-results button');
              if (event.key === 'Enter' && q) first?.click();
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                first?.focus();
              }
            }}
            id="cmdk-search-input"
            style={{
              flex: 1,
              border: 'none',
              minWidth: 0,
              background: 'transparent',
              fontSize: 14.5,
            }}
            placeholder="Search pages, actions and records"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="search-results" onKeyDown={event => {
          if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const items = Array.from(event.currentTarget.querySelectorAll('button'));
          const i = items.indexOf(event.target as HTMLButtonElement);
          if (i === 0 && event.key === 'ArrowUp') card.current?.querySelector('input')?.focus();
          else items[i + (event.key === 'ArrowUp' ? -1 : 1)]?.focus();
        }}>
          {![matchedActions, matchedRoutes, matchedAccounts, matchedTxs, matchedHoldings, matchedGoals].some(list => list.length) &&
            <p role="status">No matches. Try “bills”, “bank” or “budget”.</p>}
          {matchedActions.length > 0 && (
            <div>
              <h3>Quick actions</h3>
              <div className="search-actions">
                {matchedActions.map(({ id, label, Icon }) => (
                  <button key={id} type="button" className="btn btn-secondary btn-sm"
                    onClick={() => { onClose(); onAction(id); }}>
                    <Icon size={14} aria-hidden="true" /> {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedRoutes.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '2px 8px 4px' }}>
                Pages
              </div>
              {matchedRoutes.map((r) => (
                <button
                  key={r.route}
                  type="button"
                  className="nav-item page-result"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onNavigate(r.route);
                    onClose();
                  }}
                >
                  <span>{r.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-3)', marginLeft: 'auto' }}>
                    {r.hint}
                  </span>
                  <ArrowRight size={13} color="var(--text-3)" />
                </button>
              ))}
            </div>
          )}

          {matchedAccounts.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '2px 8px 4px' }}>
                Accounts
              </div>
              {matchedAccounts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="nav-item"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onNavigate('/app/accounts');
                    onClose();
                  }}
                >
                  <span>
                    {a.name} •{a.mask}
                  </span>
                  <span className="tabular" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
                    {privacyMode ? '₹ •••••' : formatMoney(a.balance, currency)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedTxs.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '2px 8px 4px' }}>
                Transactions
              </div>
              {matchedTxs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="nav-item"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onNavigate('/app/transactions');
                    onClose();
                  }}
                >
                  <span>{t.title}</span>
                  <span className="tabular" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
                    {privacyMode ? '₹ •••••' : formatMoney(t.amount, currency)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedHoldings.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '2px 8px 4px' }}>
                Investments
              </div>
              {matchedHoldings.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className="nav-item"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onNavigate('/app/investments');
                    onClose();
                  }}
                >
                  <span className="mono">{h.symbol}</span>
                  <span style={{ color: 'var(--text-2)', fontSize: 12.5 }}>{h.name}</span>
                </button>
              ))}
            </div>
          )}

          {matchedGoals.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '2px 8px 4px' }}>
                Goals
              </div>
              {matchedGoals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="nav-item"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onNavigate('/app/goals');
                    onClose();
                  }}
                >
                  <span>{g.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
