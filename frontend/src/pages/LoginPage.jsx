import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { authAPI } from '../services/api';
import { errorMessage } from '../lib/useApi';
import { Button, InlineAlert, Input } from '../components/ui';
import { LogoMark } from '../components/layout/Logo';

const DEMO = { email: 'demo@intelliforecast.ai', password: 'Demo@1234' };

export default function LoginPage({ onLoginSuccess }) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState(DEMO.email);
  const [password, setPassword] = useState(DEMO.password);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(null);

  const finish = (res) => {
    localStorage.setItem('if_token', res.data.access_token);
    onLoginSuccess(res.data.user);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading('form');
    try {
      finish(isSignup ? await authAPI.signup({ email, full_name: fullName, password }) : await authAPI.login({ email, password }));
    } catch (err) {
      setError(errorMessage(err, 'Authentication failed. Check your email and password.'));
      setLoading(null);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading('demo');
    try {
      finish(await authAPI.login(DEMO));
    } catch (err) {
      setError(errorMessage(err, 'Demo sign-in failed. Is the backend running?'));
      setLoading(null);
    }
  };

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="flex flex-1 flex-col justify-between px-6 py-8 sm:px-10">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <h1 className="text-sm font-semibold tracking-[-0.01em] text-ink">IntelliForecast</h1>
        </div>

        <div className="mx-auto w-full max-w-[360px] py-10">
          <h2 className="text-2xl font-semibold tracking-[-0.01em] text-ink">{isSignup ? 'Create your analyst account' : 'Sign in'}</h2>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {isSignup ? 'Set up access to forecasting, inventory and scenario tools.' : 'Use your work email to access the planning workspace.'}
          </p>

          {error && (
            <InlineAlert tone="danger" className="mt-5">
              {error}
            </InlineAlert>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {isSignup && (
              <Input label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Alex Rivera" autoComplete="name" className="h-9" />
            )}
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-9" />
            <Input
              label="Password"
              type="password"
              required
              minLength={isSignup ? 6 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              className="h-9"
              hint={isSignup ? 'At least 6 characters.' : undefined}
            />
            <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={loading === 'form'} disabled={!!loading} iconRight={ArrowRight}>
              {isSignup ? 'Create account' : 'Sign In'}
            </Button>
          </form>

          {!isSignup && (
            <>
              <div className="my-5 flex items-center gap-3 text-2xs uppercase tracking-[0.06em] text-ink-muted">
                <span className="h-px flex-1 bg-line" />
                or
                <span className="h-px flex-1 bg-line" />
              </div>
              <Button size="lg" className="w-full justify-center" onClick={handleDemoLogin} loading={loading === 'demo'} disabled={!!loading}>
                1-Click Demo Login
              </Button>
              <p className="mt-2 text-center text-xs text-ink-secondary">Signs in as {DEMO.email}</p>
            </>
          )}

          <p className="mt-8 text-center text-sm text-ink-secondary">
            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setError('');
              }}
              className="font-medium text-accent hover:text-accent-hover"
            >
              {isSignup ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
            </button>
          </p>
        </div>

        <p className="text-xs text-ink-muted">Forecasts are generated from the active dataset and the latest trained model.</p>
      </div>

      <aside className="hidden w-[44%] max-w-[640px] flex-col justify-center border-l border-line bg-surface px-12 lg:flex" aria-hidden="true">
        <p className="text-2xs font-medium uppercase tracking-[0.08em] text-ink-secondary">What’s inside</p>
        <dl className="mt-6 space-y-6">
          {[
            ['Demand forecasting', 'Daily, weekly and monthly forecasts per SKU, store and category, with 95% prediction intervals.'],
            ['Inventory policy', 'Safety stock, reorder points and EOQ computed from demand variability and your service level.'],
            ['Model evaluation', 'Five model families benchmarked on a chronological hold-out with walk-forward validation.'],
            ['Scenario planning', 'Stress-test price, promotion, seasonality and supplier delays before committing to orders.'],
          ].map(([t, d]) => (
            <div key={t} className="border-l-2 border-line pl-4">
              <dt className="text-sm font-medium text-ink">{t}</dt>
              <dd className="mt-1 text-sm text-ink-secondary">{d}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
