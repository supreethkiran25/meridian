import type {
  AppNotification,
  PriceAlert,
  RecurringBill,
  StockQuote,
} from '../types/finance';
import { daysUntilDate, formatMoney } from '../utils/formatters';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function fireBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      tag: `${title}-${body}`.slice(0, 64),
    });
    return true;
  } catch {
    return false;
  }
}

export function evaluateBillAlerts(
  bills: RecurringBill[],
  currentMonthKey: string,
  existingNotifications: AppNotification[],
  reminderDays: number,
  pushEnabled: boolean
): AppNotification[] {
  const created: AppNotification[] = [];
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;

  for (const bill of bills) {
    if (bill.lastPaidMonth === currentMonthKey) continue;
    const days = daysUntilDate(bill.dueDate);
    const threshold = Math.max(1, bill.notifyDaysBefore || reminderDays);
    if (days > threshold) continue;

    const title =
      days < 0
        ? `Overdue bill: ${bill.title}`
        : days === 0
        ? `Bill due today: ${bill.title}`
        : `Upcoming bill in ${days} day${days === 1 ? '' : 's'}`;

    const duplicate = existingNotifications.some(
      (n) => n.kind === 'bill' && n.title === title && n.createdAt > oneDayAgo
    );
    if (duplicate) continue;

    const body = `${bill.title} (${formatMoney(bill.amount, 'INR')}) is due ${bill.dueDate}${
      bill.autopay ? ' (autopay enabled).' : ' (manual UPI/card payment required).'
    }`;

    if (pushEnabled) fireBrowserNotification(title, body);

    created.push({
      id: `notif-bill-${bill.id}-${Date.now()}`,
      title,
      body,
      kind: 'bill',
      createdAt: Date.now(),
      read: false,
    });
  }

  return created;
}

export function evaluatePriceAlerts(
  alerts: PriceAlert[],
  quotes: Record<string, StockQuote>,
  volatilityAlertPct: number,
  existingNotifications: AppNotification[],
  pushEnabled: boolean
): { triggeredAlerts: string[]; newNotifications: AppNotification[] } {
  const triggeredAlerts: string[] = [];
  const newNotifications: AppNotification[] = [];
  const cooldownMs = 5 * 60 * 1000;
  const now = Date.now();

  for (const alert of alerts) {
    if (!alert.active) continue;
    if (alert.lastTriggeredAt && now - alert.lastTriggeredAt < cooldownMs) continue;

    const quote = quotes[alert.symbol];
    if (!quote) continue;

    let hit = false;
    let title = '';
    let body = '';

    if (alert.condition === 'above' && quote.price >= alert.threshold) {
      hit = true;
      title = `${quote.symbol} crossed above ${formatMoney(alert.threshold, 'INR')}`;
      body = `${quote.symbol} is trading at ${formatMoney(quote.price, 'INR')} (${
        quote.changePercent >= 0 ? '+' : ''
      }${quote.changePercent.toFixed(2)}% today).`;
    } else if (alert.condition === 'below' && quote.price <= alert.threshold) {
      hit = true;
      title = `${quote.symbol} dropped below ${formatMoney(alert.threshold, 'INR')}`;
      body = `${quote.symbol} is trading at ${formatMoney(quote.price, 'INR')} (${
        quote.changePercent >= 0 ? '+' : ''
      }${quote.changePercent.toFixed(2)}% today).`;
    } else if (alert.condition === 'move_pct' && Math.abs(quote.changePercent) >= alert.threshold) {
      hit = true;
      title = `${quote.symbol} moved ${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}%`;
      body = `Exceeded your ±${alert.threshold.toFixed(1)}% daily move threshold at ${formatMoney(
        quote.price,
        'INR'
      )}.`;
    }

    if (hit) {
      triggeredAlerts.push(alert.id);
      if (pushEnabled) fireBrowserNotification(title, body);
      newNotifications.push({
        id: `notif-mkt-${alert.id}-${now}`,
        title,
        body,
        kind: 'market',
        createdAt: now,
        read: false,
      });
    }
  }

  if (volatilityAlertPct > 0) {
    const oneHourAgo = now - 60 * 60 * 1000;
    for (const quote of Object.values(quotes)) {
      if (Math.abs(quote.changePercent) < volatilityAlertPct) continue;
      const title = `Market swing: ${quote.symbol} (${quote.changePercent >= 0 ? '+' : ''}${quote.changePercent.toFixed(2)}%)`;
      const dup = existingNotifications.some(
        (n) => n.kind === 'market' && n.title.startsWith(`Market swing: ${quote.symbol}`) && n.createdAt > oneHourAgo
      );
      if (dup) continue;
      const body = `${quote.name} reached ${formatMoney(quote.price, 'INR')} today.`;
      if (pushEnabled) fireBrowserNotification(title, body);
      newNotifications.push({
        id: `notif-vol-${quote.symbol}-${now}`,
        title,
        body,
        kind: 'market',
        createdAt: now,
        read: false,
      });
    }
  }

  return { triggeredAlerts, newNotifications };
}
