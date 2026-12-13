import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import type { CurrencyCode, FinancialAccount, Transaction } from '../../types/finance';
import {
  buildImportPreview,
  inferColumnMapping,
  parseCsvText,
  type CsvColumnMapping,
  type ImportPreviewRow,
} from '../../utils/csvImport';
import { formatMoney } from '../../utils/formatters';
import { OverlayModal } from '../ui/OverlayModal';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinancialAccount[];
  existingTransactions: Transaction[];
  currency: CurrencyCode;
  onImportRows: (accountId: string, rows: ImportPreviewRow[]) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  onClose,
  accounts,
  existingTransactions,
  currency,
  onImportRows,
}) => {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [preview, setPreview] = useState<ImportPreviewRow[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!open) return;
    setAccountId(accounts[0]?.id ?? '');
    setHeaders([]);
    setRawRows([]);
    setMapping(null);
    setPreview([]);
    setSelectedIndices(new Set());
  }, [open, accounts]);

  const loadCsvContent = async (text: string) => {
    const parsed = parseCsvText(text);
    if (parsed.headers.length === 0) return;
    const inferred = inferColumnMapping(parsed.headers);
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);
    setMapping(inferred);
    const rows = await buildImportPreview(parsed.rows, inferred, existingTransactions);
    setPreview(rows);
    setSelectedIndices(new Set(rows.filter((r) => !r.isDuplicate).map((r) => r.rowIndex)));
  };

  useEffect(() => {
    if (!mapping || rawRows.length === 0) return;
    void buildImportPreview(rawRows, mapping, existingTransactions).then((rows) => {
      setPreview(rows);
      setSelectedIndices(new Set(rows.filter((r) => !r.isDuplicate).map((r) => r.rowIndex)));
    });
  }, [mapping, rawRows, existingTransactions]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await loadCsvContent(text);
    e.target.value = '';
  };

  const handleImport = () => {
    const chosen = preview.filter((r) => selectedIndices.has(r.rowIndex));
    if (chosen.length === 0 || !accountId) return;
    onImportRows(accountId, chosen);
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Import bank statement (CSV)"
      subtitle="Maps columns, auto-categorizes merchants, and deduplicates repeat entries."
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="imp-account">
              Target account
            </label>
            <select
              id="imp-account"
              className="select"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} •{a.mask}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={15} aria-hidden="true" />
              Choose CSV file
              <input type="file" accept=".csv,text/csv" onChange={(e) => void handleFile(e)} style={{ display: 'none' }} />
            </label>
          </div>
        </div>

        {headers.length === 0 ? (
          <div
            style={{
              padding: '20px 16px',
              borderRadius: 14,
              background: 'var(--bg)',
              border: '1px dashed var(--hairline-strong)',
              textAlign: 'center',
            }}
          >
            <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
              Upload any bank CSV statement (DD/MM/YYYY or YYYY-MM-DD) to map columns, preview categories, and deduplicate entries.
            </p>
          </div>
        ) : (
          <>
            {mapping && (
              <div className="form-grid-3">
                <div className="field">
                  <label className="field-label" htmlFor="map-date">
                    Date column
                  </label>
                  <select
                    id="map-date"
                    className="select"
                    value={mapping.dateCol}
                    onChange={(e) => setMapping({ ...mapping, dateCol: Number(e.target.value) })}
                  >
                    {headers.map((h, i) => (
                      <option key={h + i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="map-title">
                    Description column
                  </label>
                  <select
                    id="map-title"
                    className="select"
                    value={mapping.titleCol}
                    onChange={(e) => setMapping({ ...mapping, titleCol: Number(e.target.value) })}
                  >
                    {headers.map((h, i) => (
                      <option key={h + i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="map-amt">
                    Debit / Amount col
                  </label>
                  <select
                    id="map-amt"
                    className="select"
                    value={mapping.debitCol >= 0 ? mapping.debitCol : mapping.amountCol}
                    onChange={(e) =>
                      setMapping({ ...mapping, debitCol: -1, creditCol: -1, amountCol: Number(e.target.value) })
                    }
                  >
                    {headers.map((h, i) => (
                      <option key={h + i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div
              style={{
                maxHeight: 210,
                overflowY: 'auto',
                borderRadius: 12,
                border: '1px solid var(--hairline)',
                background: 'var(--surface)',
              }}
            >
              {preview.map((row) => (
                <label
                  key={row.rowIndex}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '9px 12px',
                    borderBottom: '1px solid var(--hairline)',
                    fontSize: 12.5,
                    cursor: 'pointer',
                    opacity: row.isDuplicate ? 0.55 : 1,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={selectedIndices.has(row.rowIndex)}
                      onChange={(e) => {
                        const next = new Set(selectedIndices);
                        if (e.target.checked) next.add(row.rowIndex);
                        else next.delete(row.rowIndex);
                        setSelectedIndices(next);
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.title}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                        {row.date} · {row.category} {row.isDuplicate ? '· Duplicate skipped' : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontWeight: 600,
                      color: row.type === 'income' ? 'var(--positive)' : 'var(--text)',
                    }}
                  >
                    {row.type === 'income' ? '+' : '-'}
                    {formatMoney(row.amount, currency)}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={selectedIndices.size === 0}
            onClick={handleImport}
          >
            Import {selectedIndices.size} entries
          </button>
        </div>
      </div>
    </OverlayModal>
  );
};
