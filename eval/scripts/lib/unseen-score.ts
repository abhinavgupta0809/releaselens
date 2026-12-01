// Compares what the browser reported on the unseen releases with the locked labels. Never imported by the runner.
export type UnseenLabel = { id: string; summary: string; why: string; labels: Record<string, 'broken' | 'fine'> };
export type UnseenCellRow = { runId: string; release: string; app: string; repeat: number; status: string; at: string; cells: Record<string, { comparison: string | null; note: string | null; step: string | null; reason: string | null }> };
export type UnseenVerdict = 'right' | 'missed' | 'false_alarm' | 'unclear' | 'mixed';

/** Right, wrong or unclear, and "mixed" when repeats differ. An unclear answer is never counted as right. */
export function verdictOf(expected: boolean, comparisons: (string | null)[]): UnseenVerdict {
  const each = comparisons.map((c): UnseenVerdict => (c === 'observed_regression' ? (expected ? 'right' : 'false_alarm') : c === 'no_detected_regression' ? (expected ? 'missed' : 'right') : 'unclear'));
  return each.length === 0 ? 'unclear' : each.every((v) => v === each[0]) ? each[0]! : 'mixed';
}

export function unseenCells(label: UnseenLabel, second: Pick<UnseenLabel, 'labels'> | null, runs: UnseenCellRow[], profiles: string[]) {
  return profiles.map((profile) => {
    const expected = label.labels[profile] === 'broken';
    const other = second ? second.labels[profile] === 'broken' : null;
    const seen = [...runs].sort((a, b) => a.repeat - b.repeat).map((r) => r.cells[profile]!);
    return { profile, expected, second: other, agreed: other === null || other === expected, runs: seen, verdict: verdictOf(expected, seen.map((s) => s?.comparison ?? null)) };
  });
}
