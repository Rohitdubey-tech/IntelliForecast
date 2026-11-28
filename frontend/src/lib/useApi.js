import { useCallback, useEffect, useRef, useState } from 'react';

export function errorMessage(err, fallback = 'Something went wrong.') {
  if (!err) return fallback;
  if (!err.response) return 'Cannot reach the API server. Check that the backend is running.';
  const detail = err.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (detail?.errors) return detail.errors.join(' · ');
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(' · ');
  if (detail?.message) return detail.message;
  return fallback;
}

/**
 * Run an API call and track { data, loading, error }. Re-runs when `deps` change.
 * Late responses from superseded requests are ignored.
 */
export function useApi(request, deps = [], { immediate = true, initialData = null } = {}) {
  const [state, setState] = useState({ data: initialData, loading: immediate, error: null });
  const seq = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(request, deps);

  const execute = useCallback(
    async (...args) => {
      const id = ++seq.current;
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const res = await run(...args);
        const data = res?.data ?? res;
        if (id === seq.current) setState({ data, loading: false, error: null });
        return data;
      } catch (err) {
        if (id === seq.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
        throw err;
      }
    },
    [run]
  );

  useEffect(() => {
    if (immediate) execute().catch(() => {});
  }, [execute, immediate]);

  const setData = useCallback((data) => setState((s) => ({ ...s, data })), []);
  return { ...state, reload: execute, setData };
}

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }, [key, value]);
  return [value, setValue];
}

export function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

export function useClickOutside(ref, handler, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) handler(e);
    };
    const onKey = (e) => e.key === 'Escape' && handler(e);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, handler, active]);
}
