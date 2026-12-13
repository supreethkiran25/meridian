import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { CurrencyCode, Transaction, TransactionType } from '../../types/finance';
import { formatDateShort, formatMoney, maskSensitiveAmount } from '../../utils/formatters';

interface MobileTransactionsViewProps {
  transactions: Transaction[];
  currency: CurrencyCode;
  privacyMode: boolean;
  onOpenAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
}

export const MobileTransactionsView: React.FC<MobileTransactionsViewProps> = ({
  transactions,
  currency,
  privacyMode,
  onOpenAddTransaction,
  onEditTransaction,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | TransactionType>('all');

  const fmt = (val: number) => maskSensitiveAmount(formatMoney(val, currency), privacyMode);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = transactions.filter((t) => {
      if (filter !== 'all' && t.type !== filter) return false;
      if (q && !`${t.title} ${t.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [transactions, query, filter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--text-3)' }} />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
            placeholder="Search transactions..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenAddTransaction} aria-label="Add transaction">
          <Plus size={17} />
        </button>
      </div>

      <div className="segmented" style={{ width: '100%' }}>
        {(['all', 'expense', 'income', 'transfer'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`segmented-btn ${filter === t ? 'active' : ''}`}
            style={{ flex: 1, textTransform: 'capitalize' }}
            onClick={() => setFilter(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {grouped.length === 0 ? (
        <div className="panel" style={{ padding: 24, textAlign: 'center', color: 'var(--text-3)', fontSize: 13.5 }}>
          No matching transactions.
        </div>
      ) : (
        grouped.map(([date, list]) => (
          <section key={date} className="panel">
            <div style={{ padding: '8px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-3)', borderBottom: '1px solid var(--hairline)' }}>
              {formatDateShort(date)}
            </div>
            <div className="hairline-list">
              {list.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  className="hairline-row interactive"
                  style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0, padding: '11px 14px' }}
                  onClick={() => onEditTransaction(tx)}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{tx.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {tx.category} · {tx.account}
                    </div>
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontWeight: 600,
                      fontSize: 14,
                      color: tx.type === 'income' ? 'var(--positive)' : 'var(--text)',
                    }}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {fmt(tx.amount)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
};
