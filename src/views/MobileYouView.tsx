import React from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Inbox,
  PieChart,
  Settings,
  Target,
  Wallet,
  Zap,
} from 'lucide-react';
import type { AppRoute, AuthSession } from '../types/finance';

interface MobileYouViewProps {
  session: AuthSession;
  activeWorkspaceId: string;
  onChangeWorkspace: (wsId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

const HUB_ITEMS: Array<{
  route: AppRoute;
  label: string;
  sub: string;
  icon: React.FC<{ size?: number }>;
}> = [
  { route: '/app/accounts', label: 'Accounts', sub: 'Banks, cards & loans', icon: Wallet },
  { route: '/app/budgets', label: 'Budgets', sub: 'Limits & subscriptions', icon: PieChart },
  { route: '/app/goals', label: 'Savings goals', sub: 'Targets & simulator', icon: Target },
  { route: '/app/planner', label: 'Calendar', sub: 'Bills & cash forecast', icon: CalendarDays },
  { route: '/app/inbox', label: 'Financial Inbox', sub: 'Reviews & reminders', icon: Inbox },
  { route: '/app/automations', label: 'Automations', sub: 'WHEN → IF → THEN rules', icon: Zap },
  { route: '/app/reports', label: 'Reports', sub: 'Trends & attribution', icon: BarChart3 },
  { route: '/app/settings', label: 'Settings & Security', sub: 'MFA, export & privacy', icon: Settings },
];

export const MobileYouView: React.FC<MobileYouViewProps> = ({
  session,
  activeWorkspaceId,
  onChangeWorkspace,
  onNavigate,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel" style={{ padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{session.fullName}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
              {session.accountMode === 'demo' ? 'Demo Sandbox' : session.email}
            </div>
          </div>
          <span className={`status-pill ${session.accountMode === 'demo' ? 'status-warning' : 'status-positive'}`}>
            {session.accountMode === 'demo' ? 'Sandbox' : 'Verified'}
          </span>
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="field-label" htmlFor="mobile-ws-select">
            Active workspace
          </label>
          <select
            id="mobile-ws-select"
            className="select"
            value={activeWorkspaceId}
            onChange={(e) => onChangeWorkspace(e.target.value)}
          >
            <option value="ws-personal">Personal Finances</option>
            <option value="ws-business">Business Finances</option>
            <option value="ws-freelance">Freelance Studio</option>
            <option value="ws-household">Household Shared</option>
          </select>
        </div>
      </div>

      <div className="panel">
        <div className="hairline-list">
          {HUB_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                className="hairline-row interactive"
                style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 0 }}
                onClick={() => onNavigate(item.route)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Icon size={18} />
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 600 }}>{item.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{item.sub}</div>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--text-3)" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
