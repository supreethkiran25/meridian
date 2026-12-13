import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BudgetCategory,
  CurrencyCode,
  FinancialAccount,
  RecurringBill,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  computeBillStatuses,
  computeBudgetUtilization,
  computeMonthlyTotals,
} from '../utils/calculations';
import {
  convertFromINR,
  convertToINR,
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  getMonthKey,
} from '../utils/formatters';
import { sanitizeCsvCell } from '../utils/security';

interface TransactionsViewProps {
  transactions: Transaction[];
  budgets: BudgetCategory[];
  accounts: FinancialAccount[];
  bills: RecurringBill[];
  currency: CurrencyCode;
  currentMonthKey: string;
  recentMonthKeys: string[];
  onOpenAddTransaction: () => void;
  onOpenImportCsv: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateBudgetLimit: (budgetId: string, newLimitINR: number) => void;
  onAddBudgetCategory: (name: string, limitINR: number) => void;
  onOpenAddBill: () => void;
  onMarkBillPaid: (bill: RecurringBill) => void;
  onDeleteBill: (billId: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  budgets,
  accounts,
  bills,
  currency,
  currentMonthKey,
  recentMonthKeys,
  onOpenAddTransaction,
  onOpenImportCsv,
  onEditTransaction,
  onDeleteTransaction,
  onUpdateBudgetLimit,
  onAddBudgetCategory,
  onOpenAddBill,
  onMarkBillPaid,
  onDeleteBill,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newCatLimit, setNewCatLimit] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);

  const monthTotals = useMemo(
    () =>
      selectedMonth === 'all'
        ? transactions.reduce(
            (acc, tx) => {
              if (tx.type === 'income') acc.income += tx.amount;
              else if (tx.type === 'expense') acc.expenses += tx.amount;
              acc.netCashflow = acc.income - acc.expenses;
              acc.savingsRate = acc.income > 0 ? (acc.netCashflow / acc.income) * 100 : 0;
              return acc;
            },
            { income: 0, expenses: 0, netCashflow: 0, savingsRate: 0 }
          )
        : computeMonthlyTotals(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const budgetRows = useMemo(
    () =>
      computeBudgetUtilization(
        budgets,
        transactions,
        selectedMonth === 'all' ? currentMonthKey : selectedMonth
      ),
    [budgets, transactions, selectedMonth, currentMonthKey]
  );

  const billStatuses = useMemo(
    () => computeBillStatuses(bills, currentMonthKey),
    [bills, currentMonthKey]
  );

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>(budgets.map((b) => b.name));
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort();
  }, [budgets, transactions]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (selectedMonth !== 'all' && getMonthKey(tx.date) !== selectedMonth) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (accountFilter !== 'all' && tx.accountId !== accountFilter) return false;
        if (q) {
          const hay = `${tx.title} ${tx.category} ${tx.account} ${tx.notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, selectedMonth, typeFilter, categoryFilter, accountFilter, search]);

  const exportCSV = () => {
    const header = ['Date', 'Title', 'Type', 'Category', 'Account', 'Amount (INR)', 'Notes'];
    const rows = filteredTransactions.map((tx) => [
      sanitizeCsvCell(tx.date),
      sanitizeCsvCell(tx.title),
      sanitizeCsvCell(tx.type),
      sanitizeCsvCell(tx.category),
      sanitizeCsvCell(tx.account),
      sanitizeCsvCell(
        tx.type === 'income' ? tx.amount.toFixed(2) : (-tx.amount).toFixed(2)
      ),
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

  const handleSaveBudgetEdit = (budgetId: string) => {
    const val = parseFloat(budgetDraft);
    if (Number.isFinite(val) && val > 0) {
      onUpdateBudgetLimit(budgetId, Number(convertToINR(val, currency).toFixed(2)));
    }
    setEditingBudgetId(null);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(newCatLimit);
    if (!newCatName.trim() || !Number.isFinite(limit) || limit <= 0) return;
    onAddBudgetCategory(newCatName.trim(), Number(convertToINR(limit, currency).toFixed(2)));
    setNewCatName('');
    setNewCatLimit('');
    setShowNewCat(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Period Summary Strip */}
      <section className="stat-grid" aria-label="Filtered cashflow totals">
        <div className="stat-card">
          <span className="stat-label">Income</span>
          <span className="stat-figure tabular" style={{ color: 'var(--positive)' }}>
            +{formatMoney(monthTotals.income, currency)}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Expenses</span>
          <span className="stat-figure tabular">
            -{formatMoney(monthTotals.expenses, currency)}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Net cashflow</span>
          <span className="stat-figure tabular">
            {formatMoney(monthTotals.netCashflow, currency, { signed: true })}
          </span>
        </div>
      </section>

      {/* Main Ledger Panel */}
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
              <Plus size={15} aria-hidden="true" />
              Add transaction
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div
          style={{
            padding: '14px 22px',
            borderBottom: '1px solid var(--hairline)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-3)',
                pointerEvents: 'none',
              }}
              aria-hidden="true"
            />
            <input
              className="input"
              style={{ width: '100%', paddingLeft: 36 }}
              placeholder="Search description, category, account"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search transactions"
            />
          </div>

          <div className="segmented" role="group" aria-label="Filter by transaction type">
            {(['all', 'expense', 'income', 'transfer'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`segmented-btn ${typeFilter === t ? 'active' : ''}`}
                onClick={() => setTypeFilter(t)}
              >
                {t === 'all'
                  ? 'All'
                  : t === 'income'
                  ? 'Income'
                  : t === 'expense'
                  ? 'Expenses'
                  : 'Transfers'}
              </button>
            ))}
          </div>

          <select
            className="select"
            style={{ width: 'auto' }}
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Filter by month"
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
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filter by account"
          >
            <option value="all">All accounts</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} •{acc.mask}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 'auto' }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {uniqueCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="data-table-wrap">
          {filteredTransactions.length === 0 ? (
            <div style={{ padding: '44px 22px', textAlign: 'center', color: 'var(--text-3)' }}>
              No transactions match your current filters.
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
                    <td className="mono" style={{ color: 'var(--text-2)', whiteSpace: 'nowrap' }}>
                      {formatDateShort(tx.date)}
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{tx.title}</div>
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
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-'}
                      {formatMoney(tx.amount, currency)}
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 36, height: 36 }}
                        onClick={() => onEditTransaction(tx)}
                        aria-label={`Edit ${tx.title}`}
                      >
                        <Pencil size={15} strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 36, height: 36, color: 'var(--negative)' }}
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label={`Delete ${tx.title}`}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Budgets & Recurring Bills */}
      <div className="grid-1-1">
        <section className="panel" aria-label="Monthly budget categories">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Budget categories</h3>
              <p className="panel-subtitle">
                Limits for{' '}
                {selectedMonth === 'all'
                  ? formatMonthLabel(currentMonthKey)
                  : formatMonthLabel(selectedMonth)}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowNewCat((v) => !v)}
            >
              <Plus size={14} aria-hidden="true" />
              New category
            </button>
          </div>

          {showNewCat && (
            <form
              onSubmit={handleCreateCategory}
              style={{
                padding: '14px 22px',
                borderBottom: '1px solid var(--hairline)',
                background: 'var(--bg)',
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <input
                className="input"
                style={{ flex: '1 1 140px' }}
                placeholder="Category name"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                required
              />
              <input
                type="number"
                min="1"
                step="1"
                className="input tabular"
                style={{ width: 120 }}
                placeholder={`Limit (${currency})`}
                value={newCatLimit}
                onChange={(e) => setNewCatLimit(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
            </form>
          )}

          <div className="hairline-list">
            {budgetRows.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No budget categories yet. Click New category to set monthly limits.
              </div>
            ) : (
              budgetRows.map((row) => {
              const isEditing = editingBudgetId === row.category.id;
              return (
                <div
                  key={row.category.id}
                  className="hairline-row"
                  style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 500, fontSize: 14 }}>{row.category.name}</span>
                    {isEditing ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="number"
                          min="1"
                          className="input tabular"
                          style={{ width: 100, minHeight: 34 }}
                          value={budgetDraft}
                          onChange={(e) => setBudgetDraft(e.target.value)}
                          aria-label={`Monthly limit for ${row.category.name}`}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleSaveBudgetEdit(row.category.id)}
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm tabular"
                        onClick={() => {
                          setEditingBudgetId(row.category.id);
                          setBudgetDraft(
                            convertFromINR(row.category.monthlyLimit, currency).toFixed(0)
                          );
                        }}
                        title="Edit monthly limit"
                      >
                        {formatMoney(row.spent, currency, { decimals: 0 })} /{' '}
                        {formatMoney(row.category.monthlyLimit, currency, { decimals: 0 })}
                        <Pencil size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, row.percentUsed)}%`,
                        background: row.isOver
                          ? 'var(--negative)'
                          : row.isWarning
                          ? 'var(--warning)'
                          : row.category.accentHex,
                      }}
                    />
                  </div>
                </div>
              );
            }))}
          </div>
        </section>

        <section className="panel" aria-label="Recurring bills">
          <div className="panel-header">
            <div>
              <h3 className="panel-title">Recurring bills</h3>
              <p className="panel-subtitle">Scheduled obligations &amp; reminders</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAddBill}>
              <Plus size={14} aria-hidden="true" />
              Add bill
            </button>
          </div>

          <div className="hairline-list">
            {billStatuses.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-3)', fontSize: 13.5 }}>
                No recurring bills scheduled.
              </div>
            ) : (
              billStatuses.map(({ bill, isPaidThisMonth, daysLeft, urgency }) => (
                <div key={bill.id} className="hairline-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 14 }}>{bill.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 2 }}>
                      {bill.category} · Due {formatDateShort(bill.dueDate)} · {bill.cadence}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div className="tabular" style={{ fontWeight: 600, fontSize: 14 }}>
                        {formatMoney(bill.amount, currency)}
                      </div>
                      <span
                        className={`status-pill ${
                          urgency === 'paid'
                            ? 'status-positive'
                            : urgency === 'overdue'
                            ? 'status-negative'
                            : urgency === 'soon'
                            ? 'status-warning'
                            : 'status-neutral'
                        }`}
                      >
                        {isPaidThisMonth
                          ? 'Paid'
                          : daysLeft < 0
                          ? `Overdue ${Math.abs(daysLeft)}d`
                          : daysLeft === 0
                          ? 'Due today'
                          : `Due in ${daysLeft}d`}
                      </span>
                    </div>
                    {!isPaidThisMonth ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onMarkBillPaid(bill)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Pay
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 34, height: 34, color: 'var(--text-3)' }}
                      onClick={() => onDeleteBill(bill.id)}
                      aria-label={`Remove ${bill.title}`}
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
