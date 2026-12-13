import type { Transaction } from '../types/finance.ts';

export type AutomationTrigger =
  | 'income_received'
  | 'expense_recorded'
  | 'transaction_imported';

export type AutomationConditionField = 'merchant' | 'amount_gt' | 'category';
export type AutomationActionType =
  | 'assign_category'
  | 'flag_review'
  | 'create_notification';

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  conditionField: AutomationConditionField;
  conditionValue: string;
  actionType: AutomationActionType;
  actionValue: string;
  executionCount: number;
  lastExecutedAt?: number;
}

export interface AutomationExecutionResult {
  updatedTransaction: Transaction;
  matchedRuleIds: string[];
  notifications: string[];
}

/**
 * Evaluates enabled WHEN -> IF -> THEN rules against a transaction
 * with idempotency tracking to prevent duplicate rule executions.
 */
export function evaluateAutomationRules(
  tx: Transaction,
  rules: AutomationRule[],
  executedKeys: Set<string>,
  trigger: AutomationTrigger
): AutomationExecutionResult {
  let updated = { ...tx };
  const matchedRuleIds: string[] = [];
  const notifications: string[] = [];

  for (const rule of rules) {
    if (!rule.enabled || rule.trigger !== trigger) continue;
    const execKey = `${rule.id}:${tx.id}`;
    if (executedKeys.has(execKey)) continue;

    let matches = false;
    const val = rule.conditionValue.trim().toLowerCase();
    if (rule.conditionField === 'merchant') {
      matches =
        updated.title.toLowerCase().includes(val) ||
        (updated.merchant ?? '').toLowerCase().includes(val);
    } else if (rule.conditionField === 'amount_gt') {
      const threshold = parseFloat(rule.conditionValue) || 0;
      matches = updated.amount > threshold;
    } else if (rule.conditionField === 'category') {
      matches = updated.category.toLowerCase() === val;
    }

    if (!matches) continue;

    executedKeys.add(execKey);
    matchedRuleIds.push(rule.id);

    if (rule.actionType === 'assign_category' && rule.actionValue.trim()) {
      updated = {
        ...updated,
        category: rule.actionValue.trim(),
        needsReview: false,
      };
    } else if (rule.actionType === 'flag_review') {
      updated = { ...updated, needsReview: true };
    } else if (rule.actionType === 'create_notification') {
      notifications.push(`${rule.name}: ${updated.title} (₹${updated.amount})`);
    }
  }

  return { updatedTransaction: updated, matchedRuleIds, notifications };
}
