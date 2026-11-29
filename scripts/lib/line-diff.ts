export type DiffLine = { kind: 'same' | 'added' | 'removed'; text: string };

/** Longest-common-subsequence line diff. Inputs here are small pages, so the quadratic table is fine. */
export function lineDiff(before: string[], after: string[]): DiffLine[] {
  const n = before.length;
  const m = after.length;
  const len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) len[i]![j] = before[i] === after[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) {
      out.push({ kind: 'same', text: before[i]! });
      i += 1;
      j += 1;
    } else if (i < n && (j >= m || len[i + 1]![j]! >= len[i]![j + 1]!)) {
      out.push({ kind: 'removed', text: before[i]! });
      i += 1;
    } else {
      out.push({ kind: 'added', text: after[j]! });
      j += 1;
    }
  }
  return out;
}
