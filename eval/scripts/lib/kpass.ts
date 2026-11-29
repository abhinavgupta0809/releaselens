// pass@k and pass^k (decision 0012 §6) from n independent tries with c passes.
// pass@k: at least one of k tries passes. pass^k: all k pass.
// Both are the exact averages over every way of drawing k of the n tries.

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i += 1) r = (r * (n - k + i)) / i;
  return r;
}

function check(n: number, c: number, k: number) {
  if (![n, c, k].every(Number.isInteger) || k < 1 || c < 0 || c > n || k > n) throw new Error(`Invalid n=${n}, c=${c}, k=${k}`);
}

export function passAtK(n: number, c: number, k: number): number {
  check(n, c, k);
  return 1 - choose(n - c, k) / choose(n, k);
}

export function passHatK(n: number, c: number, k: number): number {
  check(n, c, k);
  return choose(c, k) / choose(n, k);
}

export type Interval = { mean: number; low: number; high: number };

/** Mean with a 95% percentile bootstrap interval over cases. Seeded, so a score file can be reproduced. */
export function bootstrapMean(values: number[], draws = 10_000, seed = 12): Interval {
  if (values.length === 0) throw new Error('bootstrapMean needs at least one value');
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  let state = seed >>> 0;
  const random = () => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const means = Array.from({ length: draws }, () => mean(values.map(() => values[Math.floor(random() * values.length)]!))).sort((a, b) => a - b);
  return { mean: mean(values), low: means[Math.floor(0.025 * draws)]!, high: means[Math.ceil(0.975 * draws) - 1]! };
}
