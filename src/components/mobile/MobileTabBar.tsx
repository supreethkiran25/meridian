import React from 'react';
import { Briefcase, Home, PieChart, Receipt, User } from 'lucide-react';
import type { AppRoute } from '../../types/finance';

interface MobileTabBarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const TABS: Array<{
  route: AppRoute;
  label: string;
  icon: React.FC<{ size?: number; strokeWidth?: number }>;
  featured?: boolean;
}> = [
  { route: '/app/overview', label: 'Home', icon: Home },
  { route: '/app/transactions', label: 'Transactions', icon: Receipt },
  { route: '/app/money-plan', label: 'Money Plan', icon: PieChart, featured: true },
  { route: '/app/investments', label: 'Wealth', icon: Briefcase },
  { route: '/app/settings', label: 'You', icon: User },
];

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  currentRoute,
  onNavigate,
}) => {
  return (
    <nav className="mobile-only-shell mobile-tabbar" aria-label="Mobile navigation">
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active =
          currentRoute === tab.route ||
          (tab.route === '/app/settings' &&
            ['/app/accounts', '/app/budgets', '/app/goals', '/app/planner', '/app/inbox', '/app/automations', '/app/reports'].includes(
              currentRoute
            ));

        return (
          <button
            key={tab.route}
            type="button"
            className={`mobile-tab-btn ${active ? 'active' : ''} ${tab.featured ? 'featured' : ''}`}
            onClick={() => onNavigate(tab.route)}
            aria-current={active ? 'page' : undefined}
          >
            <span className="mobile-tab-pill">
              <Icon size={20} strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
            </span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
