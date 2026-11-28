import {
  Boxes,
  ChartNoAxesCombined,
  Database,
  FileText,
  Gauge,
  LayoutGrid,
  Settings,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    label: 'Analytics',
    items: [
      { to: '/', label: 'Overview', icon: LayoutGrid, usesPeriod: true },
      { to: '/forecast', label: 'Demand Forecasting', icon: TrendingUp },
      { to: '/inventory', label: 'Inventory Analytics', icon: Boxes },
      { to: '/sales', label: 'Sales Analytics', icon: ChartNoAxesCombined, usesPeriod: true },
      { to: '/models', label: 'Model Performance', icon: Gauge },
      { to: '/scenarios', label: 'Scenario Planning', icon: SlidersHorizontal },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/reports', label: 'Reports', icon: FileText },
      { to: '/data', label: 'Data Sources', icon: Database },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

export function findNav(pathname) {
  return ALL_NAV.find((i) => (i.to === '/' ? pathname === '/' : pathname.startsWith(i.to)));
}
