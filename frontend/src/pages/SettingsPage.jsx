import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PERIOD_OPTIONS, useWorkspace } from '../context/WorkspaceContext';
import { splitUser } from '../components/layout/user';
import { fmtDate, fmtNumber } from '../lib/format';
import { Badge, Card, CardHeader, PageHeader, Select, useToast } from '../components/ui';

function Row({ label, description, children }) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm text-ink">{label}</p>
        {description && <p className="text-xs text-ink-secondary">{description}</p>}
      </div>
      <div className="shrink-0 sm:w-64">{children}</div>
    </div>
  );
}

export default function SettingsPage({ user }) {
  const { prefs, setPrefs, setPeriodDays, dataset } = useWorkspace();
  const { toast } = useToast();
  const { name, title, initials } = splitUser(user);
  const save = (patch, msg) => {
    setPrefs(patch);
    toast({ title: 'Preference saved', description: msg });
  };

  return (
    <>
      <PageHeader title="Settings" description="Your profile and workspace defaults." />
      <div className="max-w-3xl space-y-4">
        <Card>
          <CardHeader title="Profile" border />
          <div className="flex items-center gap-4 px-4 py-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E0E7FF] text-sm font-semibold text-[#3730A3]" aria-hidden="true">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{name}</p>
              <p className="text-xs text-ink-secondary">{user?.email}</p>
            </div>
          </div>
          <dl className="grid grid-cols-1 border-t border-line text-sm sm:grid-cols-3 sm:divide-x sm:divide-line">
            {[
              ['Title', title || '—'],
              ['Role', <Badge key="r" tone="neutral">{user?.role}</Badge>],
              ['User ID', <span key="i" className="num">{user?.id}</span>],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-3">
                <dt className="text-xs text-ink-secondary">{k}</dt>
                <dd className="mt-0.5 text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardHeader title="Preferences" description="Stored in this browser" border />
          <div className="divide-y divide-line">
            <Row label="Default date range" description="Used by Overview and Sales Analytics when you sign in">
              <Select
                aria-label="Default date range"
                value={prefs.defaultPeriod}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setPeriodDays(v);
                  save({ defaultPeriod: v }, `Default range: ${PERIOD_OPTIONS.find((o) => o.value === v)?.label}`);
                }}
                options={PERIOD_OPTIONS}
              />
            </Row>
            <Row label="Default forecast horizon" description="Pre-selected on the Demand Forecasting page">
              <Select
                aria-label="Default forecast horizon"
                value={prefs.defaultHorizon}
                onChange={(e) => save({ defaultHorizon: Number(e.target.value) }, `Default horizon: ${e.target.value} days`)}
                options={[7, 14, 30, 60, 90].map((d) => ({ value: d, label: `${d} days` }))}
              />
            </Row>
          </div>
        </Card>

        <Card>
          <CardHeader title="Workspace" border />
          <dl className="divide-y divide-line text-sm">
            {[
              ['Active dataset', dataset ? `${fmtNumber(dataset.row_count)} rows · ${dataset.unique_products} SKUs · ${dataset.unique_stores} stores` : '—'],
              ['Data window', dataset ? `${fmtDate(dataset.date_range.start)} – ${fmtDate(dataset.date_range.end)}` : '—'],
              ['API endpoint', import.meta.env.VITE_API_URL || 'Same origin (/api)'],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:justify-between">
                <dt className="text-ink-secondary">{k}</dt>
                <dd className="text-ink num">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-line px-4 py-2.5">
            <Link to="/data" className="link-arrow inline-flex items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent-hover">
              Manage data sources <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </Card>
      </div>
    </>
  );
}
