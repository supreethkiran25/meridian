import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CurrencyCode,
  FinancialAccount,
  FinancialDocument,
  RecurringBill,
  Transaction,
  TransactionType,
} from '../types/finance';
import { computeBillStatuses, computeMonthlyTotals } from '../utils/calculations';
import {
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  getMonthKey,
  maskSensitiveAmount,
} from '../utils/formatters';
import { sanitizeCsvCell } from '../utils/security';

interface TransactionsViewProps {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  bills: RecurringBill[];
  documents: FinancialDocument[];
  currency: CurrencyCode;
  privacyMode: boolean;
  currentMonthKey: string;
  recentMonthKeys: string[];
  onOpenAddTransaction: () => void;
  onOpenImportCsv: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onOpenAddBill: () => void;
  onMarkBillPaid: (bill: RecurringBill) => void;
  onDeleteBill: (billId: string) => void;
  onOpenAddDocument: () => void;
  onDeleteDocument: (docId: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  accounts,
  bills,
  documents,
  currency,
  privacyMode,
  currentMonthKey,
  recentMonthKeys,
  onOpenAddTransaction,
  onOpenImportCsv,
  onEditTransaction,
  onDeleteTransaction,
  onOpenAddBill,
  onMarkBillPaid,
  onDeleteBill,
  onOpenAddDocument,
  onDeleteDocument,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const fmt = (val: number, opts?: { decimals?: number; signed?: boolean }) =>
    maskSensitiveAmount(formatMoney(val, currency, opts), privacyMode);

  const monthTotals = useMemo(
    () =>
      selectedMonth === 'all'
        ? transactions.reduce(
            (acc, tx) => {
              if (tx.type === 'income' && !tx.isRefund) acc.income += tx.amount;
              else if (tx.type === 'expense') acc.expenses += tx.amount;
              else if (tx.type === 'income' && tx.isRefund) acc.expenses = Math.max(0, acc.expenses - tx.amount);
              acc.netCashflow = acc.income - acc.expenses;
              return acc;
            },
            { income: 0, expenses: 0, refunds: 0, netCashflow: 0, savingsRate: 0 }
          )
        : computeMonthlyTotals(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const billStatuses = useMemo(
    () => computeBillStatuses(bills, currentMonthKey),
    [bills, currentMonthKey]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (selectedMonth !== 'all' && getMonthKey(tx.date) !== selectedMonth) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (accountFilter !== 'all' && tx.accountId !== accountFilter) return false;
        if (q) {
          const hay = `${tx.title} ${tx.category} ${tx.account} ${tx.notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, selectedMonth, typeFilter, accountFilter, search]);

  const exportCSV = () => {
    const header = ['Date', 'Title', 'Type', 'Category', 'Account', 'Amount (INR)', 'Refund', 'Notes'];
    const rows = filteredTransactions.map((tx) => [
      sanitizeCsvCell(tx.date),
      sanitizeCsvCell(tx.title),
      sanitizeCsvCell(tx.type),
      sanitizeCsvCell(tx.category),
      sanitizeCsvCell(tx.account),
      sanitizeCsvCell(tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2)),
      sanitizeCsvCell(tx.isRefund ? 'yes' : 'no'),
      sanitizeCsvCell(tx.notes ?? ''),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-ledger-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="stat-grid" aria-label="Filtered cashflow totals">
        <div className="stat-card">
          <span className="stat-label">Income</span>
          <span className="stat-figure tabular" style={{ color: 'var(--positive)' }}>
            +{fmt(monthTotals.income)}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Net expenses</span>
          <span className="stat-figure tabular">-{fmt(monthTotals.expenses)}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Net cashflow</span>
          <span className="stat-figure tabular">
            {fmt(monthTotals.netCashflow, { signed: true })}
          </span>
        </div>
      </section>

      <section className="panel" aria-label="Transactions ledger">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Transactions ledger</h2>
            <p className="panel-subtitle">{filteredTransactions.length} matching entries</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenImportCsv}>
              <Upload size={14} aria-hidden="true" />
              Import CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={exportCSV}>
              <Download size={14} aria-hidden="true" />
              Export CSV
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddTransaction}>
              <Plus size={14} aria-hidden="true" />
              Add transaction
            </button>
          </div>
        </div>

        <div
          style={{
            padding: '12px 20px',
            borderBottom: '1px solid var(--hairline)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-3)',
              }}
              aria-hidden="true"
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Search description, category, account"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="segmented">
            {(['all', 'expense', 'income', 'transfer'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`segmented-btn ${typeFilter === t ? 'active' : ''}`}
                onClick={() => setTypeFilter(t)}
              >
                {t === 'all' ? 'All' : t === 'income' ? 'Income' : t === 'expense' ? 'Expenses' : 'Transfers'}
              </button>
            ))}
          </div>

          <select
            className="select"
            style={{ width: 'auto' }}
            aria-label="Filter by month" value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            <option value="all">All months</option>
            {recentMonthKeys.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 'auto' }}
            aria-label="Filter by account" value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
          >
            <option value="all">All accounts</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} •{acc.mask}
              </option>
            ))}
          </select>
        </div>

        <div className="data-table-wrap">
          {filteredTransactions.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13.5 }}>
              No transactions recorded yet. Add an entry or import a CSV statement.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th className="hide-sm">Account</th>
                  <th className="num">Amount</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="mono" style={{ color: 'var(--text-2)' }}>
                      {formatDateShort(tx.date)}
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        {tx.title} {tx.isRefund ? '(Refund)' : ''}
                      </div>
                      {tx.notes && (
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{tx.notes}</div>
                      )}
                    </td>
                    <td>
                      <span className="status-pill status-neutral">{tx.category}</span>
                    </td>
                    <td className="hide-sm" style={{ color: 'var(--text-2)' }}>
                      {tx.account}
                    </td>
                    <td
                      className="num tabular"
                      style={{
                        fontWeight: 600,
                        color:
                          tx.type === 'income'
                            ? 'var(--positive)'
                            : tx.type === 'transfer'
                            ? 'var(--text-2)'
                            : 'var(--text)',
                      }}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-'}
                      {fmt(tx.amount)}
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onEditTransaction(tx)}
                        aria-label={`Edit ${tx.title}`}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ color: 'var(--negative)' }}
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label={`Delete ${tx.title}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Recurring Bills & Secure Financial Document Vault */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Recurring bills">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recurring bills</h3>
              <p className="panel-subtitle">Scheduled obligations &amp; reminders</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAddBill}>
              <Plus size={14} />
              Add bill
            </button>
          </div>
          <div className="hairline-list">
            {billStatuses.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No recurring bills scheduled.
              </div>
            ) : (
              billStatuses.map(({ bill, isPaidThisMonth, urgency }) => (
                <div key={bill.id} className="hairline-row">
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13.5 }}>{bill.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      Due {formatDateShort(bill.dueDate)} · {bill.cadence}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="tabular" style={{ fontWeight: 600 }}>
                      {fmt(bill.amount)}
                    </span>
                    {!isPaidThisMonth ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onMarkBillPaid(bill)}
                      >
                        <CheckCircle2 size={13} />
                        Pay
                      </button>
                    ) : (
                      <span className={`status-pill ${urgency === 'paid' ? 'status-positive' : 'status-neutral'}`}>
                        Paid
                      </span>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onDeleteBill(bill.id)}
                      aria-label={`Delete ${bill.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel" aria-label="Secure financial documents">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Financial document vault ({documents.length})</h3>
              <p className="panel-subtitle">Statements, tax filings &amp; insurance policies (SHA-256 checksummed)</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAddDocument}>
              <Plus size={14} />
              Store document
            </button>
          </div>
          <div className="hairline-list">
            {documents.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13 }}>
                No documents stored yet. Upload bank statements, ITRs, or policy PDFs.
              </div>
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="hairline-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <FileText size={16} color="var(--accent)" />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{doc.title}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                        {doc.category} · {(doc.sizeBytes / 1024).toFixed(1)} KB · {doc.sha256Checksum.slice(0, 12)}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <a
                      href={doc.dataUrl}
                      download={doc.title}
                      className="icon-btn"
                      aria-label={`Download ${doc.title}`}
                    >
                      <Download size={14} />
                    </a>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onDeleteDocument(doc.id)}
                      aria-label={`Delete ${doc.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
