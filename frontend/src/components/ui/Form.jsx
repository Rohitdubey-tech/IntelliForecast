import React, { useId } from 'react';
import { Check } from 'lucide-react';

export function Field({ label, hint, htmlFor, className = '', children, trailing }) {
  return (
    <div className={className}>
      {label && (
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={htmlFor} className="label">
            {label}
          </label>
          {trailing && <span className="mb-1.5 text-xs text-ink-secondary num">{trailing}</span>}
        </div>
      )}
      {children}
      {hint && <p className="mt-1 text-2xs text-ink-secondary">{hint}</p>}
    </div>
  );
}

export function Select({ label, hint, options = [], className = '', fieldClassName = '', id, ...rest }) {
  const auto = useId();
  const sid = id || auto;
  return (
    <Field label={label} hint={hint} htmlFor={sid} className={fieldClassName}>
      <select id={sid} className={`control ${className}`} {...rest}>
        {options.map((o) =>
          o.group ? (
            <optgroup key={o.group} label={o.group}>
              {o.options.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          )
        )}
      </select>
    </Field>
  );
}

export function Input({ label, hint, className = '', fieldClassName = '', id, prefix, suffix, ...rest }) {
  const auto = useId();
  const iid = id || auto;
  return (
    <Field label={label} hint={hint} htmlFor={iid} className={fieldClassName}>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-ink-secondary">{prefix}</span>}
        <input id={iid} className={`control num ${prefix ? 'pl-6' : ''} ${suffix ? 'pr-12' : ''} ${className}`} {...rest} />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-secondary">{suffix}</span>}
      </div>
    </Field>
  );
}

export function Checkbox({ label, description, checked, onChange, id, disabled }) {
  const auto = useId();
  const cid = id || auto;
  return (
    <label htmlFor={cid} className={`group flex cursor-pointer items-start gap-2 ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
      <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
        <input
          id={cid}
          type="checkbox"
          className="peer absolute inset-0 cursor-pointer appearance-none rounded border border-line-strong bg-surface transition-colors checked:border-accent checked:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 group-hover:border-ink-muted"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
        />
        <Check className="pointer-events-none relative h-3 w-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-secondary">{description}</span>}
      </span>
    </label>
  );
}

export function Switch({ checked, onChange, label, description, id }) {
  const auto = useId();
  const sid = id || auto;
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={sid} className="min-w-0 cursor-pointer">
        <span className="block text-sm text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-secondary">{description}</span>}
      </label>
      <button
        id={sid}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange?.(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 ${checked ? 'bg-accent' : 'bg-line-strong'}`}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

/** Segmented control for small mutually-exclusive view switches. */
export function Segmented({ value, onChange, options, size = 'sm', ariaLabel }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex rounded-md border border-line bg-subtle p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`rounded-[5px] px-2.5 font-medium transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${
              size === 'sm' ? 'h-6 text-xs' : 'h-7 text-sm'
            } ${active ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Underlined page-level tabs. */
export function Tabs({ value, onChange, options }) {
  return (
    <div role="tablist" className="flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors ${
              active ? 'border-ink text-ink' : 'border-transparent text-ink-secondary hover:text-ink'
            }`}
          >
            {o.label}
            {o.count != null && <span className="ml-1.5 rounded bg-subtle px-1.5 py-px text-2xs text-ink-secondary num">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
