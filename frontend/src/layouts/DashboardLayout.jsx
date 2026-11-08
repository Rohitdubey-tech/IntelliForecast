import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, CalendarRange, Check, ChevronDown, ChevronRight, LogOut, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, Settings, X } from 'lucide-react';
import { Menu, MenuItem, MenuSeparator } from '../components/ui';
import { Wordmark, LogoMark } from '../components/layout/Logo';
import { NAV_GROUPS, findNav } from '../components/layout/nav';
import { splitUser } from '../components/layout/user';
import { PERIOD_OPTIONS, useWorkspace } from '../context/WorkspaceContext';
import { useLocalStorage, useMediaQuery } from '../lib/useApi';
import { fmtDate, fmtRange } from '../lib/format';

function Avatar({ initials, size = 'h-7 w-7' }) {
  return (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-[#E0E7FF] text-2xs font-semibold text-[#3730A3]`} aria-hidden="true">
      {initials}
    </span>
  );
}

function SidebarNav({ collapsed, onNavigate }) {
  return (
    <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3" aria-label="Primary">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-4 last:mb-0">
          <p
            className={`mb-1 h-5 px-2 text-2xs font-medium uppercase tracking-[0.06em] text-ink-muted transition-opacity duration-150 ${collapsed ? 'opacity-0' : 'opacity-100'}`}
            aria-hidden={collapsed}
          >
            {group.label}
          </p>
          <ul className="space-y-px">
            {group.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-label={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    `group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors duration-150 ${
                      isActive ? 'bg-subtle font-medium text-ink' : 'text-ink-secondary hover:bg-subtle/70 hover:text-ink'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`absolute -left-2.5 top-1.5 h-5 w-[3px] rounded-r-full bg-accent transition-all duration-200 ${isActive ? 'opacity-100' : 'scale-y-0 opacity-0'}`}
                        aria-hidden="true"
                      />
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-[color,transform] duration-150 group-hover:scale-110 ${isActive ? 'text-ink' : 'text-ink-secondary group-hover:text-ink'}`}
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      <span className={`truncate transition-opacity duration-150 ${collapsed ? 'opacity-0' : 'opacity-100'}`}>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserMenu({ user, onLogout, compact = false, collapsed = false }) {
  const navigate = useNavigate();
  const { name, title, initials } = splitUser(user);
  return (
    <Menu
      label="Account"
      align={compact ? 'right' : 'left'}
      width="w-60"
      trigger={({ toggle, ...aria }) =>
        compact ? (
          <button type="button" onClick={toggle} {...aria} aria-label="Account menu" className="flex items-center rounded-full p-0.5 ring-accent/0 transition-shadow duration-150 hover:ring-2 hover:ring-line">
            <Avatar initials={initials} />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggle}
            {...aria}
            aria-label="Account menu"
            className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-subtle"
          >
            <Avatar initials={initials} />
            <span className={`min-w-0 flex-1 transition-opacity duration-150 ${collapsed ? 'opacity-0' : 'opacity-100'}`}>
              <span className="block truncate text-sm font-medium text-ink">{name}</span>
              <span className="block truncate text-2xs text-ink-secondary">{title}</span>
            </span>
          </button>
        )
      }
    >
      {({ close }) => (
        <div className={compact ? '' : 'bottom-full'}>
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium text-ink">{name}</p>
            <p className="truncate text-xs text-ink-secondary">{user?.email}</p>
          </div>
          <MenuSeparator />
          <MenuItem
            icon={Settings}
            onClick={() => {
              close();
              navigate('/settings');
            }}
          >
            Settings
          </MenuItem>
          <MenuItem
            icon={LogOut}
            onClick={() => {
              close();
              onLogout();
            }}
          >
            Sign out
          </MenuItem>
        </div>
      )}
    </Menu>
  );
}

function DateRangeMenu() {
  const { periodDays, setPeriodDays, periodLabel, dataset } = useWorkspace();
  const end = dataset?.date_range?.end;
  const start = (() => {
    if (!end) return null;
    const d = new Date(`${end}T00:00:00`);
    d.setDate(d.getDate() - periodDays + 1);
    return d.toISOString().slice(0, 10);
  })();
  return (
    <Menu
      label="Date range"
      width="w-64"
      trigger={({ toggle, ...aria }) => (
        <button
          type="button"
          onClick={toggle}
          {...aria}
          className="press flex h-8 items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink shadow-xs hover:border-ink-muted hover:bg-subtle"
        >
          <CalendarRange className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <span className="font-medium">{periodLabel}</span>
          {start && <span className="hidden text-xs text-ink-secondary num xl:inline">{fmtRange(start, end)}</span>}
          <ChevronDown className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
        </button>
      )}
    >
      {({ close }) => (
        <>
          {PERIOD_OPTIONS.map((o) => (
            <MenuItem
              key={o.value}
              active={o.value === periodDays}
              onClick={() => {
                setPeriodDays(o.value);
                close();
              }}
              trailing={o.value === periodDays ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
            >
              {o.label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <p className="px-2 py-1.5 text-2xs leading-4 text-ink-secondary">
            Ranges end on the last date in the active dataset{end ? ` (${fmtDate(end)})` : ''} and are compared with the preceding window of equal length.
          </p>
        </>
      )}
    </Menu>
  );
}

function NotificationsMenu() {
  const { alerts, alertsLoading, productName } = useWorkspace();
  const navigate = useNavigate();
  const count = alerts.length;
  return (
    <Menu
      label="Notifications"
      width="w-[340px]"
      trigger={({ toggle, ...aria }) => (
        <button
          type="button"
          onClick={toggle}
          {...aria}
          aria-label={`Notifications${count ? `, ${count} active` : ''}`}
          className="press group relative flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary hover:bg-subtle hover:text-ink"
        >
          <Bell className="h-4 w-4 origin-top transition-transform duration-200 group-hover:rotate-[8deg]" aria-hidden="true" />
          {count > 0 && (
            <span className="absolute right-1 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-danger px-1 text-[9px] font-semibold leading-none text-white num">
              {count}
            </span>
          )}
        </button>
      )}
    >
      {({ close }) => (
        <div>
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-sm font-medium text-ink">Inventory alerts</p>
            <span className="text-xs text-ink-secondary num">{count} active</span>
          </div>
          <MenuSeparator />
          {alertsLoading ? (
            <p className="px-2 py-6 text-center text-xs text-ink-secondary">Loading…</p>
          ) : count === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-ink-secondary">All SKUs are within their stock policy.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {alerts.map((a) => {
                const tone = a.type === 'OVERSTOCK_RISK' ? 'bg-accent' : a.severity === 'HIGH' ? 'bg-danger' : 'bg-warning';
                const kind = a.type === 'OVERSTOCK_RISK' ? 'Overstock' : a.severity === 'HIGH' ? 'Stock-out risk · high' : 'Stock-out risk';
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        navigate(`/inventory?sku=${encodeURIComponent(a.product_id)}`);
                      }}
                      className="row-hover flex w-full gap-2.5 rounded-md px-2 py-2 text-left hover:!bg-subtle"
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-xs">
                          <span className="font-medium text-ink">{productName(a.product_id)}</span>
                          <span className="text-ink-secondary">{a.product_id}</span>
                        </span>
                        <span className="block text-2xs font-medium text-ink-secondary">{kind}</span>
                        <span className="mt-0.5 block text-xs leading-4 text-ink-secondary">{a.message}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <MenuSeparator />
          <button
            type="button"
            onClick={() => {
              close();
              navigate('/inventory');
            }}
            className="link-arrow flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
          >
            Open inventory analytics <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      )}
    </Menu>
  );
}

export default function DashboardLayout({ user, onLogout }) {
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [collapsed, setCollapsed] = useLocalStorage('if_sidebar_collapsed', false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const current = findNav(location.pathname);

  useEffect(() => setDrawerOpen(false), [location.pathname]);
  useEffect(() => {
    document.title = `${current?.label || 'Not found'} · IntelliForecast`;
  }, [current]);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const isCollapsed = isDesktop && collapsed;

  return (
    <div className="min-h-screen bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>

      {/* Mobile drawer backdrop */}
      {!isDesktop && drawerOpen && <div className="fixed inset-0 z-40 animate-fade-in bg-[#0F172A]/30" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-surface transition-[width,transform] duration-200 ease-out lg:z-30 ${
          isCollapsed ? 'w-[60px]' : 'w-60'
        } ${isDesktop ? 'translate-x-0' : drawerOpen ? 'translate-x-0 shadow-dialog' : '-translate-x-full'}`}
        aria-label="Sidebar"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-3.5">
          <Link to="/" className="min-w-0 rounded-md" aria-label="IntelliForecast home">
            {isCollapsed ? <LogoMark /> : <Wordmark />}
          </Link>
          {!isDesktop && (
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="rounded-md p-1 text-ink-secondary hover:bg-subtle hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <SidebarNav collapsed={isCollapsed} onNavigate={() => setDrawerOpen(false)} />

        <div className="shrink-0 space-y-1 border-t border-line p-2.5">
          {isDesktop && (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
              <span className={`truncate transition-opacity duration-150 ${isCollapsed ? 'opacity-0' : ''}`}>Collapse</span>
            </button>
          )}
          <div className="[&_[role=menu]]:bottom-full [&_[role=menu]]:mb-1.5">
            <UserMenu user={user} onLogout={onLogout} collapsed={isCollapsed} />
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className={`flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ease-out ${isDesktop ? (isCollapsed ? 'pl-[60px]' : 'pl-60') : ''}`}>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/80 lg:px-6">
          {!isDesktop && (
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open navigation" className="-ml-1 rounded-md p-1.5 text-ink-secondary hover:bg-subtle hover:text-ink">
              <MenuIcon className="h-5 w-5" />
            </button>
          )}
          <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-1.5 text-sm">
              <li className="hidden text-ink-secondary sm:block">{current?.group || 'Workspace'}</li>
              <li className="hidden text-ink-muted sm:block" aria-hidden="true">
                /
              </li>
              <li className="truncate font-medium text-ink" aria-current="page">
                {current?.label || 'Not found'}
              </li>
            </ol>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {current?.usesPeriod && <DateRangeMenu />}
            <NotificationsMenu />
            <div className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
            <UserMenu user={user} onLogout={onLogout} compact />
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
