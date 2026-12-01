// The range a true rate could plausibly be in, given how few cases we have (exact binomial, 95%).
const choose = (n: number, k: number) => { let c = 1; for (let i = 1; i <= k; i += 1) c = (c * (n - k + i)) / i; return c; };
const atMost = (k: number, n: number, p: number) => { let s = 0; for (let i = 0; i <= k; i += 1) s += choose(n, i) * p ** i * (1 - p) ** (n - i); return s; };
const solve = (f: (p: number) => number) => { let [lo, hi] = [0, 1]; for (let i = 0; i < 60; i += 1) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; } return (lo + hi) / 2; };

export function exactInterval(k: number, n: number): { low: number; high: number } {
  if (n === 0) return { low: 0, high: 1 };
  return {
    low: k === 0 ? 0 : solve((p) => 0.025 - (1 - atMost(k - 1, n, p))),
    high: k === n ? 1 : solve((p) => atMost(k, n, p) - 0.025),
  };
}
export const percentRange = (k: number, n: number) => { const { low, high } = exactInterval(k, n); return `${Math.round(low * 100)}–${Math.round(high * 100)}%`; };
