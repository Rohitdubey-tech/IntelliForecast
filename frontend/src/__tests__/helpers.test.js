import { describe, expect, it } from 'vitest';
import { niceTicks } from '../components/charts/ChartKit';
import { fmtCompact, fmtCurrency, fmtRange, fmtSigned, fmtVersion } from '../lib/format';

describe('niceTicks', () => {
  it('produces round steps from zero that cover the maximum', () => {
    expect(niceTicks(37305)).toEqual([0, 10000, 20000, 30000, 40000]);
    expect(niceTicks(14500)).toEqual([0, 5000, 10000, 15000]);
  });
  it('spans negative values symmetrically around zero when needed', () => {
    const t = niceTicks(923, 4, -416);
    expect(t[0]).toBeLessThanOrEqual(-416);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(923);
    expect(t).toContain(0);
  });
});

describe('formatters', () => {
  it('formats compact numbers and currency', () => {
    expect(fmtCompact(335703.5)).toBe('335.7K');
    expect(fmtCurrency(2626137.56, { compact: true })).toBe('$2.63M');
    expect(fmtCurrency(1234)).toBe('$1,234');
  });
  it('formats signed values and empty input', () => {
    expect(fmtSigned(10.5, 1, '%')).toBe('+10.5%');
    expect(fmtSigned(-3, 0)).toBe('−3');
    expect(fmtCompact(undefined)).toBe('—');
  });
  it('formats date ranges and model versions', () => {
    expect(fmtRange('2015-07-02', '2015-07-31')).toBe('Jul 2 – Jul 31, 2015');
    expect(fmtVersion('20261128_074044')).toBe('2026.11.28-0740');
  });
});
