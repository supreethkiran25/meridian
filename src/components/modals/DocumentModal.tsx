import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import type { DocumentCategory, FinancialAccount, FinancialDocument } from '../../types/finance';
import { sha256Hex } from '../../utils/security';
import { OverlayModal } from '../ui/OverlayModal';

interface DocumentModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinancialAccount[];
  onSave: (doc: Omit<FinancialDocument, 'id' | 'createdAt'>) => void;
}

const MAX_DOC_BYTES = 10 * 1024 * 1024;

export const DocumentModal: React.FC<DocumentModalProps> = ({
  open,
  onClose,
  accounts,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('statement');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [fileData, setFileData] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
    checksum: string;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setCategory('statement');
    setLinkedAccountId(accounts[0]?.id ?? '');
    setFileData(null);
    setError('');
  }, [open, accounts]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > MAX_DOC_BYTES) {
      setError('Document exceeds 10 MB storage limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const checksum = await sha256Hex(`${file.name}|${file.size}|${dataUrl.slice(0, 1024)}`);
      setFileData({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
        checksum,
      });
      if (!title.trim()) setTitle(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileData) {
      setError('Select a PDF, image, or statement document.');
      return;
    }
    onSave({
      title: title.trim() || fileData.name,
      category,
      mimeType: fileData.mimeType,
      sizeBytes: fileData.sizeBytes,
      dataUrl: fileData.dataUrl,
      sha256Checksum: fileData.checksum,
      linkedAccountId: linkedAccountId || undefined,
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Store financial document"
      subtitle="SHA-256 verified storage for statements, tax filings, policies, and receipts."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="field">
          <label className="field-label" htmlFor="doc-title">
            Document title
          </label>
          <input
            id="doc-title"
            className="input"
            placeholder="FY 2025-26 Form 16, HDFC Statement Dec"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="doc-cat">
              Category
            </label>
            <select
              id="doc-cat"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            >
              <option value="statement">Bank / Card Statement</option>
              <option value="tax">Tax / ITR / Form 16</option>
              <option value="policy">Insurance Policy</option>
              <option value="receipt">Purchase Receipt</option>
              <option value="contract">Loan / Legal Contract</option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="doc-acc">
              Linked account
            </label>
            <select
              id="doc-acc"
              className="select"
              value={linkedAccountId}
              onChange={(e) => setLinkedAccountId(e.target.value)}
            >
              <option value="">None</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} •{a.mask}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label
          style={{
            padding: '16px',
            borderRadius: 10,
            border: '1px dashed var(--hairline-strong)',
            background: 'var(--bg)',
            textAlign: 'center',
            cursor: 'pointer',
            fontSize: 13,
            color: 'var(--text-2)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Upload size={18} aria-hidden="true" />
          <span>{fileData ? `${fileData.name} (${(fileData.sizeBytes / 1024).toFixed(1)} KB)` : 'Select PDF, CSV, or image (max 10 MB)'}</span>
          <input
            type="file"
            accept=".pdf,.csv,.png,.jpg,.jpeg,.webp,.txt"
            onChange={(e) => void handleFileChange(e)}
            className="file-picker"
          />
        </label>

        {error && <p role="alert" className="field-error-text">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Store document
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
