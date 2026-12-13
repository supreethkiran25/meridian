import React, { useState } from 'react';
import type {
  CurrencyCode,
  FinancialProfile,
  FinancialProfileType,
  IncomeStability,
} from '../../types/finance';
import { OverlayModal } from '../ui/OverlayModal';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  existingProfile?: FinancialProfile;
  currency: CurrencyCode;
  onSaveProfile: (profile: FinancialProfile) => void;
}

const PROFILES: Array<{ id: FinancialProfileType; label: string; defaultIncome: number }> = [
  { id: 'student', label: 'Student (Pocket money / stipend)', defaultIncome: 5000 },
  { id: 'salaried', label: 'Salaried Employee', defaultIncome: 50000 },
  { id: 'freelancer', label: 'Freelancer / Irregular Income', defaultIncome: 65000 },
  { id: 'business_owner', label: 'Entrepreneur / Business Owner', defaultIncome: 150000 },
  { id: 'custom', label: 'Custom Profile', defaultIncome: 30000 },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  existingProfile,
  currency,
  onSaveProfile,
}) => {
  const [profileType, setProfileType] = useState<FinancialProfileType>(
    existingProfile?.profileType ?? 'salaried'
  );
  const [incomeStr, setIncomeStr] = useState(
    String(existingProfile?.monthlyExpectedIncome ?? 50000)
  );
  const [essentialStr, setEssentialStr] = useState(
    String(existingProfile?.essentialMonthlyExpenses ?? 20000)
  );
  const [savingsStr, setSavingsStr] = useState(
    String(existingProfile?.existingSavings ?? 50000)
  );
  const [stability, setStability] = useState<IncomeStability>(
    existingProfile?.incomeStability ?? 'fixed'
  );

  const handleSelectProfile = (next: FinancialProfileType) => {
    setProfileType(next);
    const meta = PROFILES.find((p) => p.id === next);
    if (meta && !existingProfile) {
      setIncomeStr(String(meta.defaultIncome));
      setStability(next === 'freelancer' || next === 'business_owner' ? 'irregular' : 'fixed');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      id: existingProfile?.id ?? `prof-${Date.now()}`,
      profileType,
      onboardingCompleted: true,
      primaryIncomeType:
        profileType === 'student'
          ? 'pocket_money'
          : profileType === 'freelancer'
          ? 'freelance'
          : profileType === 'business_owner'
          ? 'business_revenue'
          : 'salary',
      monthlyExpectedIncome: Math.max(0, parseFloat(incomeStr) || 0),
      incomeFrequency: stability === 'irregular' ? 'irregular' : 'monthly',
      incomeStability: stability,
      existingSavings: Math.max(0, parseFloat(savingsStr) || 0),
      essentialMonthlyExpenses: Math.max(0, parseFloat(essentialStr) || 0),
      dependentsCount: existingProfile?.dependentsCount ?? 0,
      preferredCurrency: currency,
      preferredCategories: existingProfile?.preferredCategories ?? [
        'Housing & Rent',
        'Groceries',
        'Dining',
        'Transport',
        'Utilities',
      ],
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <OverlayModal
      open={open}
      onClose={onClose}
      title="Personalize your Meridian profile"
      subtitle="We’ll use your income and expenses to suggest a spending plan. You can change it later."
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div className="field">
          <label className="field-label" htmlFor="ob-profile-type">
            Financial profile
          </label>
          <select
            id="ob-profile-type"
            className="select"
            value={profileType}
            onChange={(e) => handleSelectProfile(e.target.value as FinancialProfileType)}
          >
            {PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="ob-income">
              Expected monthly income ({currency})
            </label>
            <input
              id="ob-income"
              type="number"
              min="0"
              className="input tabular"
              value={incomeStr}
              onChange={(e) => setIncomeStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="ob-stability">
              Income stability
            </label>
            <select
              id="ob-stability"
              className="select"
              value={stability}
              onChange={(e) => setStability(e.target.value as IncomeStability)}
            >
              <option value="fixed">Fixed / predictable</option>
              <option value="variable">Variable</option>
              <option value="irregular">Irregular</option>
            </select>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label className="field-label" htmlFor="ob-essential">
              Essential monthly expenses ({currency})
            </label>
            <input
              id="ob-essential"
              type="number"
              min="0"
              className="input tabular"
              value={essentialStr}
              onChange={(e) => setEssentialStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="ob-savings">
              Existing savings ({currency})
            </label>
            <input
              id="ob-savings"
              type="number"
              min="0"
              className="input tabular"
              value={savingsStr}
              onChange={(e) => setSavingsStr(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Skip for now
          </button>
          <button type="submit" className="btn btn-primary">
            Save &amp; personalize
          </button>
        </div>
      </form>
    </OverlayModal>
  );
};
