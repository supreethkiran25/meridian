import React from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AppRoute } from '../types/finance';

const sections = {
  privacy: [
    ['What you enter', 'Meridian uses your name and email to identify your account. It uses the accounts, balances, transactions, budgets, bills, goals and investments you enter or import to calculate totals, show trends and prepare forecasts. When you attach a document, Meridian stores the file itself, its title, size and checksum in your workspace.'],
    ['Where records are stored', 'Meridian saves your workspace in this browser so you can work offline. Local records can remain after sign-out until you delete them or clear site data. Clearing site data can permanently remove changes that have not synced.'],
    ['Sign-in and sync', 'For signed-in accounts, Supabase handles authentication. When sync is available, Meridian sends profile details, financial account records and transactions to Supabase to save them online. Some records may exist only on your device.'],
    ['Prices and diagnostics', 'To display prices and charts, Meridian sends investment symbols or fund codes and requested time ranges to its server. Market data providers may receive these queries. Servers may log your IP address and request time. Meridian uses error reports to diagnose problems.'],
    ['Review, correct or export records', 'Review your records in the app and edit incorrect entries where available. In Settings, choose “Export complete financial archive (JSON)” to download your workspace. Keep this file private. Hiding amounts on screen does not hide them in the export.'],
    ['Delete workspace data', 'In Settings, type DELETE and confirm deletion. Meridian attempts to remove the current workspace from this browser and delete associated records from the connected database. Remote deletion can fail. This action does not close your sign-in account or remove downloaded files, copies on other devices or existing backups.'],
    ['Requests and complaints', 'For help accessing, correcting or deleting data, withdrawing consent or raising a complaint, contact the operator who provided access to Meridian. Include your account email and a description of the request. Never send passwords, one-time codes or full account numbers.'],
    ['Retention and updates', 'Account records, backups and logs may remain after workspace deletion. We will publish revisions here with an updated date.'],
  ],
  terms: [
    ['Who can use Meridian', 'These terms cover personal use of Meridian in India. Use the service only if you can legally enter into an agreement and have permission to use the records you add.'],
    ['What Meridian does', 'Meridian helps you track spending, plan budgets and review investments. Recording a payment or trade does not move money or place an order. This version does not automatically retrieve bank records through an Account Aggregator.'],
    ['Financial decisions', 'Meridian does not provide personalised investment, tax or legal advice. Prices may be delayed, incomplete or unavailable. Forecasts depend on your entries and assumptions. Check figures against bank and broker statements before relying on them.'],
    ['Your account', 'Keep your sign-in details private and sign out on shared devices. Report suspected misuse to the operator who provided access to Meridian. Do not access another person’s workspace without permission, bypass access controls or disrupt the service.'],
    ['Your records', 'You retain your rights in the records you add. You allow Meridian and its service providers to process them to operate the features you use, as described in the Privacy Policy.'],
    ['Availability and backups', 'Features may change or be interrupted during testing. Sync can fail and browser data can be lost. Keep original statements and export a copy of your workspace before clearing site data or changing devices.'],
    ['Ending use', 'You can stop using Meridian at any time. Settings lets you request workspace deletion. To close your sign-in account, contact the operator who provided access to Meridian. We may restrict access to address misuse or protect other users.'],
    ['Changes and disputes', 'We will post revised terms here with an updated date. Indian law governs these proposed terms. You retain any rights and remedies that applicable law protects. Send questions or complaints to the operator who provided access to Meridian.'],
  ],
};

interface LegalViewProps {
  doc: 'privacy' | 'terms';
  onNavigate: (route: AppRoute) => void;
}

export const LegalView: React.FC<LegalViewProps> = ({ doc, onNavigate }) => {
  const isPrivacy = doc === 'privacy';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', padding: '28px 20px 64px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('/')}>
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Meridian
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${isPrivacy ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onNavigate('/privacy')}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              className={`btn btn-sm ${!isPrivacy ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onNavigate('/terms')}
            >
              Terms of Service
            </button>
          </div>
        </div>

        <article className="panel" style={{ padding: 28 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 8 }}>
            {isPrivacy ? 'Meridian Privacy Policy' : 'Meridian Terms of Service'}
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-3)', marginBottom: 22 }}>
            India · Updated 14 December 2026 · [Operator name and address]
          </p>

          <div style={{ display: 'grid', gap: 20, fontSize: 14, lineHeight: 1.65, color: 'var(--text-body)' }}>
            {sections[doc].map(([title, body]) => (
              <section key={title}>
                <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>{title}</h2>
                <p>{body}</p>
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
};
