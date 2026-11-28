import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import LoginPage from '../pages/LoginPage';

describe('LoginPage', () => {
  it('renders sign in form and 1-click demo button', () => {
    const onLogin = vi.fn();
    render(<LoginPage onLoginSuccess={onLogin} />);
    expect(screen.getByText('IntelliForecast')).toBeInTheDocument();
    expect(screen.getByText(/1-Click Demo Login/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('toggles between Sign In and Sign Up modes', () => {
    render(<LoginPage onLoginSuccess={vi.fn()} />);
    fireEvent.click(screen.getByText(/Don't have an account\? Sign Up/i));
    expect(screen.getByText('Create your analyst account')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Alex Rivera')).toBeInTheDocument();
  });
});

