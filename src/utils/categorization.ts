import type { CategorizationRule, TransactionType } from '../types/finance.ts';

export interface CategorizationResult {
  category: string;
  subcategory?: string;
  confidence: number; // 0..1
  needsReview: boolean;
  matchedRuleId?: string;
  reason: string;
}

interface DeterministicPattern {
  keywords: string[];
  category: string;
  subcategory?: string;
  direction?: TransactionType;
  confidence: number;
}

const DETERMINISTIC_PATTERNS: DeterministicPattern[] = [
  { keywords: ['swiggy', 'zomato', 'eatsure', 'dominos', 'starbucks', 'cafe'], category: 'Dining', subcategory: 'Food Delivery & Dining', direction: 'expense', confidence: 0.94 },
  { keywords: ['bigbasket', 'blinkit', 'zepto', 'instamart', 'dmart', 'supermarket', 'grocery'], category: 'Groceries', subcategory: 'Supermarket & Essentials', direction: 'expense', confidence: 0.93 },
  { keywords: ['uber', 'ola', 'rapido', 'metro', 'irctc', 'indigo', 'petrol', 'fuel'], category: 'Transport', subcategory: 'Commute & Travel', direction: 'expense', confidence: 0.92 },
  { keywords: ['netflix', 'spotify', 'prime', 'hotstar', 'youtube', 'icloud', 'apple'], category: 'Subscriptions', subcategory: 'Digital Subscriptions', direction: 'expense', confidence: 0.93 },
  { keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'nykaa', 'mall'], category: 'Shopping', subcategory: 'Retail & Online', direction: 'expense', confidence: 0.89 },
  { keywords: ['jiofiber', 'airtel', 'act fibernet', 'bescom', 'electricity', 'water', 'gas', 'broadband'], category: 'Utilities', subcategory: 'Bills & Telecom', direction: 'expense', confidence: 0.94 },
  { keywords: ['rent', 'landlord', 'nobroker', 'maintenance', 'society'], category: 'Housing & Rent', subcategory: 'Rent & Maintenance', direction: 'expense', confidence: 0.95 },
  { keywords: ['apollo', 'pharmeasy', '1mg', 'hospital', 'clinic', 'pharmacy'], category: 'Health', subcategory: 'Medical & Pharmacy', direction: 'expense', confidence: 0.91 },
  { keywords: ['salary', 'payroll', 'stipend', 'wages'], category: 'Salary', subcategory: 'Employment Income', direction: 'income', confidence: 0.96 },
  { keywords: ['freelance', 'consulting', 'retainer', 'invoice', 'upwork', 'fiverr'], category: 'Consulting', subcategory: 'Freelance Income', direction: 'income', confidence: 0.91 },
  { keywords: ['dividend', 'interest', 'coupon'], category: 'Dividends', subcategory: 'Investment Income', direction: 'income', confidence: 0.92 },
  { keywords: ['zerodha', 'groww', 'kuvera', 'sip', 'mutual fund', 'ppf', 'nps'], category: 'Investments', subcategory: 'Investment Transfer', confidence: 0.9 },
  { keywords: ['card payment', 'credit card', 'emi', 'loan repayment'], category: 'Card Repayment', subcategory: 'Debt Repayment', direction: 'transfer', confidence: 0.93 },
];

export function categorizeTransaction(params: {
  title: string;
  merchant?: string;
  notes?: string;
  type: TransactionType;
  rules?: CategorizationRule[];
}): CategorizationResult {
  const titleLower = params.title.toLowerCase();
  const merchantLower = (params.merchant ?? '').toLowerCase();
  const notesLower = (params.notes ?? '').toLowerCase();
  const combined = `${titleLower} ${merchantLower} ${notesLower}`.trim();

  // 1. User-defined rules take highest priority
  const sortedRules = [...(params.rules ?? [])]
    .filter((r) => r.enabled)
    .sort((a, b) => b.priority - a.priority);

  for (const rule of sortedRules) {
    const target =
      rule.matchField === 'merchant'
        ? merchantLower
        : rule.matchField === 'notes'
        ? notesLower
        : titleLower;
    if (rule.pattern && target.includes(rule.pattern.toLowerCase())) {
      return {
        category: rule.category,
        subcategory: rule.subcategory,
        confidence: 0.98,
        needsReview: false,
        matchedRuleId: rule.id,
        reason: `Matched custom rule "${rule.name}"`,
      };
    }
  }

  // 2. Deterministic merchant & keyword patterns
  for (const pat of DETERMINISTIC_PATTERNS) {
    if (pat.direction && pat.direction !== params.type) continue;
    const hit = pat.keywords.find((kw) => combined.includes(kw));
    if (hit) {
      return {
        category: pat.category,
        subcategory: pat.subcategory,
        confidence: pat.confidence,
        needsReview: pat.confidence < 0.72,
        reason: `Matched keyword "${hit}"`,
      };
    }
  }

  // 3. Low-confidence fallback -> enters review inbox
  const fallbackCategory =
    params.type === 'income'
      ? 'Other Income'
      : params.type === 'transfer'
      ? 'Account Transfer'
      : 'Other';

  return {
    category: fallbackCategory,
    confidence: 0.45,
    needsReview: true,
    reason: 'No deterministic merchant rule matched — flagged for review',
  };
}

export function createRuleFromCorrection(params: {
  title: string;
  category: string;
  subcategory?: string;
  workspaceId?: string;
}): CategorizationRule {
  const cleanPattern = params.title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(' ')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim();

  return {
    id: `rule-${Date.now()}`,
    name: `${cleanPattern || params.category} -> ${params.category}`,
    pattern: cleanPattern || params.title.trim(),
    matchField: 'title',
    category: params.category,
    subcategory: params.subcategory,
    workspaceId: params.workspaceId,
    priority: 100,
    enabled: true,
    createdAt: Date.now(),
  };
}
