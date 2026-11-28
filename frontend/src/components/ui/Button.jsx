import React, { forwardRef } from 'react';
import Spinner from './Spinner';

const VARIANTS = {
  primary:
    'bg-accent text-white border border-accent hover:bg-accent-hover hover:border-accent-hover active:bg-[#1E40AF] shadow-xs',
  secondary:
    'bg-surface text-ink border border-line-strong hover:bg-subtle hover:border-ink-muted/60 active:bg-line shadow-xs',
  ghost: 'bg-transparent text-ink-secondary border border-transparent hover:bg-subtle hover:text-ink active:bg-line',
  danger: 'bg-danger text-white border border-danger hover:bg-danger-ink active:bg-[#991B1B] shadow-xs',
};

const SIZES = {
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-8 px-3 text-sm gap-1.5',
  lg: 'h-9 px-3.5 text-sm gap-2',
  icon: 'h-8 w-8 justify-center',
  'icon-sm': 'h-7 w-7 justify-center',
};

const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading = false, className = '', children, disabled, as: As = 'button', ...rest },
  ref
) {
  const iconSize = size === 'sm' || size === 'icon-sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const props = As === 'button' ? { type: rest.type || 'button', disabled: disabled || loading } : {};
  return (
    <As
      ref={ref}
      className={`inline-flex shrink-0 select-none items-center whitespace-nowrap rounded-md font-medium transition-colors duration-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      aria-busy={loading || undefined}
      {...props}
      {...rest}
    >
      {loading ? <Spinner className={iconSize} /> : Icon ? <Icon className={iconSize} aria-hidden="true" strokeWidth={2} /> : null}
      {children}
      {IconRight && !loading ? <IconRight className={iconSize} aria-hidden="true" /> : null}
    </As>
  );
});

export default Button;
